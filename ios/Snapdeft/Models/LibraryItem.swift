import Foundation
import SwiftData
import WidgetKit

nonisolated enum StorageLocation: String, CaseIterable, Identifiable, Sendable {
    case device
    case iCloud

    var id: String { rawValue }

    var title: LocalizedStringResource {
        switch self {
        case .device: "On this iPhone"
        case .iCloud: "iCloud Drive"
        }
    }

    /// Prefix used in "Saved to …" messages.
    var pathPrefix: String {
        switch self {
        case .device: String(localized: "On My iPhone › Snapdeft")
        case .iCloud: String(localized: "iCloud Drive › Snapdeft")
        }
    }
}

nonisolated enum LibraryKind: String, CaseIterable, Identifiable, Sendable {
    case pdf, image, video, audio, code, document

    var id: String { rawValue }

    var symbol: String {
        switch self {
        case .pdf: "doc.richtext"
        case .image: "photo"
        case .video: "film"
        case .audio: "waveform"
        case .code: "qrcode"
        case .document: "doc"
        }
    }

    static func forExtension(_ ext: String) -> LibraryKind {
        switch ext.lowercased() {
        case "pdf": .pdf
        case "jpg", "jpeg", "png", "heic", "heif", "webp", "gif", "tif", "tiff": .image
        case "mov", "mp4", "m4v": .video
        case "m4a", "mp3", "wav", "aac", "caf": .audio
        default: .document
        }
    }
}

nonisolated enum LibraryFilter: String, CaseIterable, Identifiable, Sendable {
    case all, pdfs, images, videos, audio, codes

    var id: String { rawValue }

    var title: LocalizedStringResource {
        switch self {
        case .all: "All"
        case .pdfs: "PDFs"
        case .images: "Images"
        case .videos: "Videos"
        case .audio: "Audio"
        case .codes: "Codes"
        }
    }

    func matches(_ kind: LibraryKind) -> Bool {
        switch self {
        case .all: true
        case .pdfs: kind == .pdf
        case .images: kind == .image
        case .videos: kind == .video
        case .audio: kind == .audio
        case .codes: kind == .code
        }
    }
}

/// Local history: files Snapdeft saved, scanned/generated codes (with notes) and recordings.
/// All attributes have defaults so the store can optionally sync through the user's own
/// iCloud (CloudKit private database).
@Model
final class LibraryItem {
    var id: UUID = UUID()
    var kindRaw: String = "document"
    var toolRaw: String = "scanner"
    var title: String = ""
    var note: String = ""
    var createdAt: Date = Date()
    /// Path relative to the storage root, e.g. "Scans/Scan 2026-12-09 at 21.30.15.pdf".
    var relativePath: String?
    var locationRaw: String = "device"
    var byteSize: Int64 = 0
    /// Code payload (QR / barcode) or other short text.
    var payload: String?
    var symbology: String?
    var transcript: String?
    var summary: String?
    var durationSeconds: Double = 0
    /// Comma-separated bookmark times (seconds) for recordings.
    var bookmarksRaw: String = ""

    init(kind: LibraryKind, tool: SnapdeftTool, title: String,
         relativePath: String? = nil, location: StorageLocation = .device, byteSize: Int64 = 0) {
        self.id = UUID()
        self.kindRaw = kind.rawValue
        self.toolRaw = tool.rawValue
        self.title = title
        self.relativePath = relativePath
        self.locationRaw = location.rawValue
        self.byteSize = byteSize
        self.createdAt = Date()
    }

    var kind: LibraryKind { LibraryKind(rawValue: kindRaw) ?? .document }
    var tool: SnapdeftTool { SnapdeftTool(rawValue: toolRaw) ?? .scanner }
    var location: StorageLocation { StorageLocation(rawValue: locationRaw) ?? .device }

    var bookmarks: [Double] {
        get { bookmarksRaw.split(separator: ",").compactMap { Double($0) } }
        set { bookmarksRaw = newValue.map { String(format: "%.1f", $0) }.joined(separator: ",") }
    }
}

/// Owns the SwiftData container and small helpers for recording history.
final class LibraryStore {
    static let shared = LibraryStore()

    let container: ModelContainer

    private init() {
        let schema = Schema([LibraryItem.self])
        if AppPreferences.historySyncEnabled, FileManager.default.ubiquityIdentityToken != nil {
            let cloud = ModelConfiguration(schema: schema, cloudKitDatabase: .private(SnapdeftShared.iCloudContainerID))
            if let c = try? ModelContainer(for: schema, configurations: [cloud]) {
                container = c
                return
            }
        }
        let local = ModelConfiguration(schema: schema, cloudKitDatabase: .none)
        if let c = try? ModelContainer(for: schema, configurations: [local]) {
            container = c
        } else {
            let memory = ModelConfiguration(schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .none)
            container = try! ModelContainer(for: schema, configurations: [memory])
        }
    }

    var context: ModelContext { container.mainContext }

    @discardableResult
    func add(_ item: LibraryItem) -> LibraryItem {
        context.insert(item)
        save()
        return item
    }

    /// Records a saved file.
    @discardableResult
    func addFile(_ saved: SavedFile, tool: SnapdeftTool, title: String? = nil) -> LibraryItem {
        let ext = (saved.relativePath as NSString).pathExtension
        let item = LibraryItem(kind: LibraryKind.forExtension(ext), tool: tool,
                               title: title ?? (saved.relativePath as NSString).lastPathComponent,
                               relativePath: saved.relativePath, location: saved.location, byteSize: saved.byteSize)
        return add(item)
    }

    func delete(_ item: LibraryItem, removeFile: Bool) {
        if removeFile, let path = item.relativePath {
            StorageService.shared.deleteFile(relativePath: path, location: item.location)
        }
        context.delete(item)
        save()
    }

    func deleteAll() {
        try? context.delete(model: LibraryItem.self)
        save()
    }

    func save() {
        try? context.save()
        updateWidgetSnapshot()
    }

    func recentItems(limit: Int = 5) -> [LibraryItem] {
        var descriptor = FetchDescriptor<LibraryItem>(sortBy: [SortDescriptor(\.createdAt, order: .reverse)])
        descriptor.fetchLimit = limit
        return (try? context.fetch(descriptor)) ?? []
    }

    func updateWidgetSnapshot() {
        let count = (try? context.fetchCount(FetchDescriptor<LibraryItem>())) ?? 0
        let titles = recentItems(limit: 3).map(\.title)
        WidgetSnapshot(recentsCount: count, recentTitles: titles, updatedAt: Date()).save()
        WidgetCenter.shared.reloadAllTimelines()
    }
}
