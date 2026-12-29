@preconcurrency import Photos
import SwiftUI
import UniformTypeIdentifiers

/// A file Snapdeft saved.
nonisolated struct SavedFile: Sendable, Equatable {
    var url: URL
    var relativePath: String
    var location: StorageLocation
    var byteSize: Int64

    /// "iCloud Drive › Snapdeft › Scans"
    var displayFolder: String {
        let folder = (relativePath as NSString).deletingLastPathComponent
        return folder.isEmpty ? location.pathPrefix : "\(location.pathPrefix) › \(folder)"
    }

    var savedMessage: String {
        String(localized: "Saved to \(displayFolder)")
    }
}

/// Where files go: the app's Documents folder (Files › On My iPhone › Snapdeft) or the iCloud
/// ubiquity container (iCloud Drive › Snapdeft). Never anywhere else.
@Observable
final class StorageService {
    static let shared = StorageService()

    private(set) var iCloudRoot: URL?
    private(set) var isResolvingICloud = false

    private(set) var preferredLocation: StorageLocation

    func setPreferredLocation(_ location: StorageLocation) {
        preferredLocation = location
        UserDefaults.standard.set(location.rawValue, forKey: PrefKey.storageLocation)
        if location == .iCloud { Task { await prepare() } }
    }

    private init() {
        preferredLocation = StorageLocation(rawValue: UserDefaults.standard.string(forKey: PrefKey.storageLocation) ?? "") ?? .device
    }

    var iCloudAvailable: Bool { iCloudRoot != nil }

    /// Resolves the iCloud container off the main thread (must be called before saving to iCloud).
    func prepare() async {
        guard iCloudRoot == nil, !isResolvingICloud else { return }
        isResolvingICloud = true
        iCloudRoot = await FileOps.iCloudDocumentsURL()
        isResolvingICloud = false
    }

    func rootURL(for location: StorageLocation) -> URL? {
        switch location {
        case .device: URL.documentsDirectory
        case .iCloud: iCloudRoot
        }
    }

    func url(relativePath: String, location: StorageLocation) -> URL? {
        rootURL(for: location)?.appending(path: relativePath)
    }

    func url(for item: LibraryItem) -> URL? {
        guard let path = item.relativePath else { return nil }
        return url(relativePath: path, location: item.location)
    }

    /// Moves (or copies) a finished temp file into the preferred location, in the tool's folder.
    /// Falls back to the device when iCloud isn't available.
    func save(_ source: URL, tool: SnapdeftTool, fileName: String, move: Bool = true) async throws -> SavedFile {
        if preferredLocation == .iCloud { await prepare() }
        var location = preferredLocation
        if location == .iCloud && iCloudRoot == nil { location = .device }
        guard let root = rootURL(for: location) else { throw CocoaError(.fileNoSuchFile) }
        let folder = root.appending(path: tool.folderName, directoryHint: .isDirectory)
        let destination = try await FileOps.place(source, in: folder, preferredName: FileNaming.sanitize(fileName), move: move)
        let size = FileOps.size(of: destination)
        Analytics.shared.track(.toolUse, tool: tool)
        return SavedFile(url: destination, relativePath: "\(tool.folderName)/\(destination.lastPathComponent)",
                         location: location, byteSize: size)
    }

    /// Saves data to a temp file, then into storage.
    func save(data: Data, tool: SnapdeftTool, fileName: String) async throws -> SavedFile {
        let temp = TempFiles.url(named: fileName)
        try data.write(to: temp, options: .atomic)
        return try await save(temp, tool: tool, fileName: fileName, move: true)
    }

    func deleteFile(relativePath: String, location: StorageLocation) {
        guard let url = url(relativePath: relativePath, location: location) else { return }
        try? FileManager.default.removeItem(at: url)
    }

    /// "Delete data on this device": removes Snapdeft's folders in Documents and temp files.
    func deleteAllLocalFiles() {
        for tool in SnapdeftTool.allCases {
            try? FileManager.default.removeItem(at: URL.documentsDirectory.appending(path: tool.folderName))
        }
        TempFiles.clear()
    }
}

/// Temporary working files (cleared on demand; iOS also purges tmp).
nonisolated enum TempFiles {
    static var directory: URL {
        let dir = URL.temporaryDirectory.appending(path: "Snapdeft", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// A fresh, unique temp URL keeping the given file name.
    static func url(named name: String) -> URL {
        let dir = directory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appending(path: FileNaming.sanitize(name))
    }

    static func url(ext: String) -> URL {
        url(named: "file.\(ext)")
    }

    static func clear() {
        try? FileManager.default.removeItem(at: URL.temporaryDirectory.appending(path: "Snapdeft"))
    }

    /// Copies a security-scoped or picker-provided file into temp.
    static func importCopy(of source: URL) throws -> URL {
        let scoped = source.startAccessingSecurityScopedResource()
        defer { if scoped { source.stopAccessingSecurityScopedResource() } }
        let dest = url(named: source.lastPathComponent)
        try FileManager.default.copyItem(at: source, to: dest)
        return dest
    }
}

/// File operations that may be slow (large videos, iCloud) run off the main actor.
nonisolated enum FileOps {
    @concurrent
    static func iCloudDocumentsURL() async -> URL? {
        let fm = FileManager.default
        guard fm.ubiquityIdentityToken != nil,
              let container = fm.url(forUbiquityContainerIdentifier: SnapdeftShared.iCloudContainerID) else { return nil }
        let docs = container.appending(path: "Documents", directoryHint: .isDirectory)
        try? fm.createDirectory(at: docs, withIntermediateDirectories: true)
        return docs
    }

    @concurrent
    static func place(_ source: URL, in folder: URL, preferredName: String, move: Bool) async throws -> URL {
        let fm = FileManager.default
        try fm.createDirectory(at: folder, withIntermediateDirectories: true)
        let existing = Set((try? fm.contentsOfDirectory(atPath: folder.path(percentEncoded: false))) ?? [])
        let name = FileNaming.unique(preferredName, existing: existing)
        let destination = folder.appending(path: name)
        if move {
            do {
                try fm.moveItem(at: source, to: destination)
            } catch {
                try fm.copyItem(at: source, to: destination)
            }
        } else {
            try fm.copyItem(at: source, to: destination)
        }
        return destination
    }

    static func size(of url: URL) -> Int64 {
        let values = try? url.resourceValues(forKeys: [.fileSizeKey])
        return Int64(values?.fileSize ?? 0)
    }
}

/// Saves images / videos to Photos (add-only permission, asked in context).
nonisolated enum PhotoLibrarySaver {
    static func requestAddAccess() async -> Bool {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        return status == .authorized || status == .limited
    }

    @concurrent
    static func saveImage(at url: URL) async throws {
        guard await requestAddAccess() else { throw PhotoSaveError.denied }
        try await perform {
            PHAssetCreationRequest.forAsset().addResource(with: .photo, fileURL: url, options: nil)
        }
    }

    @concurrent
    static func saveVideo(at url: URL) async throws {
        guard await requestAddAccess() else { throw PhotoSaveError.denied }
        try await perform {
            _ = PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
        }
    }

    @concurrent
    private static func perform(_ changes: @escaping @Sendable () -> Void) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            PHPhotoLibrary.shared().performChanges(changes) { success, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if success {
                    continuation.resume()
                } else {
                    continuation.resume(throwing: PhotoSaveError.failed)
                }
            }
        }
    }

    nonisolated enum PhotoSaveError: LocalizedError {
        case denied, failed
        var errorDescription: String? {
            switch self {
            case .denied: String(localized: "Snapdeft can't add to Photos. Allow it in Settings › Snapdeft › Photos.")
            case .failed: String(localized: "Couldn't save to Photos.")
            }
        }
    }
}

/// Wraps a file URL for `.fileExporter` ("Save to Files…").
nonisolated struct ExportFile: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    static var writableContentTypes: [UTType] { [.data, .pdf, .png, .jpeg, .heic, .mpeg4Movie, .quickTimeMovie, .mpeg4Audio, .plainText] }

    var url: URL

    init(url: URL) { self.url = url }

    init(configuration: ReadConfiguration) throws {
        throw CocoaError(.fileReadUnsupportedScheme)
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        try FileWrapper(url: url, options: .immediate)
    }

    var contentType: UTType {
        UTType(filenameExtension: url.pathExtension) ?? .data
    }
}

extension View {
    /// "Save to Files…" for a URL.
    func saveToFiles(url: Binding<URL?>, onDone: @escaping (Bool) -> Void = { _ in }) -> some View {
        fileExporter(isPresented: Binding(get: { url.wrappedValue != nil }, set: { if !$0 { url.wrappedValue = nil } }),
                     document: url.wrappedValue.map { ExportFile(url: $0) },
                     contentType: url.wrappedValue.flatMap { UTType(filenameExtension: $0.pathExtension) } ?? .data,
                     defaultFilename: url.wrappedValue?.lastPathComponent) { result in
            switch result {
            case .success: onDone(true)
            case .failure: onDone(false)
            }
        }
    }
}
