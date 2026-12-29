import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Batch compression queue (videos, images, PDFs) with a Live Activity.
@Observable
final class CompressionQueue {
    static let shared = CompressionQueue()

    enum Kind: Sendable { case video, image, pdf }

    struct Item: Identifiable {
        let id = UUID()
        var url: URL
        var name: String
        var kind: Kind
        var originalBytes: Int64
        var progress: Double = 0
        var resultBytes: Int64?
        var saved: SavedFile?
        var error: String?
        var alreadySmall = false
    }

    var items: [Item] = []
    var preset: CompressionPreset = .whatsapp
    var customMegabytes: Double = 10
    private(set) var isRunning = false
    private(set) var currentIndex = 0
    @ObservationIgnored private var task: Task<Void, Never>?

    private init() {}

    var overallProgress: Double {
        guard !items.isEmpty else { return 0 }
        return items.map { $0.resultBytes != nil || $0.error != nil ? 1 : $0.progress }.reduce(0, +) / Double(items.count)
    }

    var totalSaved: Int64 {
        items.reduce(0) { sum, item in sum + max(0, item.originalBytes - (item.resultBytes ?? item.originalBytes)) }
    }

    func add(url: URL, kind: Kind) {
        let name = url.lastPathComponent
        items.append(Item(url: url, name: name, kind: kind, originalBytes: FileOps.size(of: url)))
    }

    func clear() {
        guard !isRunning else { return }
        items.removeAll()
    }

    func cancel() {
        task?.cancel()
    }

    func start() {
        guard !isRunning, items.contains(where: { $0.resultBytes == nil && $0.error == nil }) else { return }
        isRunning = true
        task = Task {
            var startedActivity = false
            for index in items.indices where items[index].resultBytes == nil && items[index].error == nil {
                if Task.isCancelled { break }
                currentIndex = index
                let item = items[index]
                let state = CompressionActivityAttributes.ContentState(
                    fileName: item.name, progress: 0, originalBytes: item.originalBytes, resultBytes: item.originalBytes,
                    itemIndex: index, itemCount: items.count, isFinished: false)
                if !startedActivity {
                    LiveActivityManager.shared.startCompression(title: String(localized: "Compressing"), state: state)
                    startedActivity = true
                } else {
                    LiveActivityManager.shared.updateCompression(state, force: true)
                }
                do {
                    try await process(index: index)
                } catch is CancellationError {
                    break
                } catch {
                    items[index].error = error.localizedDescription
                }
            }
            let finished = items.filter { $0.resultBytes != nil }
            let final = finished.last.map {
                CompressionActivityAttributes.ContentState(fileName: $0.name, progress: 1, originalBytes: $0.originalBytes,
                                                           resultBytes: $0.resultBytes ?? $0.originalBytes,
                                                           itemIndex: items.count - 1, itemCount: items.count, isFinished: true)
            }
            LiveActivityManager.shared.endCompression(final: final)
            isRunning = false
            if !finished.isEmpty {
                HapticBus.shared.succeeded()
                let body = String(localized: "\(finished.count) file(s) done — saved \(ByteFormat.string(totalSaved)).")
                await LocalNotifier.taskFinished(title: String(localized: "Compression finished"), body: body,
                                                 deeplink: SnapdeftTool.compressor.deepLinkURL)
            }
        }
    }

    private func process(index: Int) async throws {
        let item = items[index]
        let target = preset.targetBytes(originalBytes: item.originalBytes, customMegabytes: customMegabytes)
        let output: URL
        switch item.kind {
        case .video:
            let info = try await VideoCompressor.info(of: item.url)
            let plan = VideoBitratePlanner.plan(durationSeconds: info.duration, targetBytes: target,
                                                sourceBytes: item.originalBytes, sourceWidth: info.width,
                                                sourceHeight: info.height, hasAudio: info.hasAudio)
            if plan.alreadyFits {
                items[index].alreadySmall = true
                items[index].resultBytes = item.originalBytes
                return
            }
            output = TempFiles.url(named: Self.outputName(item.name, ext: "mp4"))
            let id = item.id
            let original = item.originalBytes
            try await VideoCompressor.compress(item.url, to: output, plan: plan) { fraction in
                Task { @MainActor in
                    CompressionQueue.shared.report(id: id, fraction: fraction, original: original, estimate: plan.estimatedBytes(duration: info.duration))
                }
            }
        case .image:
            let data = try Data(contentsOf: item.url)
            if Int64(data.count) <= target {
                items[index].alreadySmall = true
                items[index].resultBytes = item.originalBytes
                return
            }
            let out = try await ImageEngine.compress(data, targetBytes: target)
            output = TempFiles.url(named: Self.outputName(item.name, ext: "jpg"))
            try out.write(to: output)
        case .pdf:
            let data = try Data(contentsOf: item.url)
            let out = try await PDFProcessing.compress(pdf: data, targetBytes: target)
            output = TempFiles.url(named: Self.outputName(item.name, ext: "pdf"))
            try out.write(to: output)
        }
        let file = try await StorageService.shared.save(output, tool: .compressor, fileName: output.lastPathComponent)
        _ = LibraryStore.shared.addFile(file, tool: .compressor)
        items[index].progress = 1
        items[index].resultBytes = file.byteSize
        items[index].saved = file
    }

    static func outputName(_ name: String, ext: String) -> String {
        let base = (name as NSString).deletingPathExtension
        return "\(base.isEmpty ? "Untitled" : base) (compressed).\(ext)"
    }

    func report(id: UUID, fraction: Double, original: Int64, estimate: Int64) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        items[index].progress = fraction
        let state = CompressionActivityAttributes.ContentState(
            fileName: items[index].name, progress: fraction, originalBytes: original, resultBytes: estimate,
            itemIndex: index, itemCount: items.count, isFinished: false)
        LiveActivityManager.shared.updateCompression(state)
    }
}

extension VideoPlan {
    func estimatedBytes(duration: Double) -> Int64 {
        Int64(Double(videoBitrate + audioBitrate) * duration / 8) + VideoBitratePlanner.containerOverheadBytes
    }
}

struct CompressorView: View {
    @Environment(CompressionQueue.self) private var queue
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var showFiles = false
    @State private var loading = false

    var body: some View {
        @Bindable var queue = queue
        ScrollView {
            VStack(spacing: 18) {
                if queue.items.isEmpty {
                    FluentEmoji(asset: SnapdeftTool.compressor.emojiAsset, fallback: SnapdeftTool.compressor.emoji, size: 110)
                        .floating(amplitude: 5, period: 4)
                    Text("Make videos, photos and PDFs smaller").font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                    Text("Compressed on your iPhone. Free, no limits").font(.subheadline).foregroundStyle(Palette.ink2)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text("Target").font(.headline)
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(CompressionPreset.allCases) { preset in
                                ChipButton(title: LocalizedStringKey(String(localized: preset.shortTitle)), symbol: nil,
                                           selected: queue.preset == preset) { queue.preset = preset }
                            }
                        }
                    }
                    .scrollIndicators(.hidden)
                    Text(queue.preset.title).font(.footnote).foregroundStyle(Palette.ink2)
                    if queue.preset == .custom {
                        Stepper("\(Int(queue.customMegabytes)) MB", value: $queue.customMegabytes, in: 1...500, step: 1)
                    }
                }
                .padding(16)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
                .disabled(queue.isRunning)

                HStack(spacing: 12) {
                    PhotosPicker(selection: $pickerItems, maxSelectionCount: 20, matching: .any(of: [.videos, .images])) {
                        Label("Photos & videos", systemImage: "photo.on.rectangle")
                    }
                    .buttonStyle(.snapdeftSecondary)
                    Button { showFiles = true } label: { Label("Files", systemImage: "folder") }
                        .buttonStyle(.snapdeftSecondary)
                }
                .disabled(queue.isRunning)

                ForEach(queue.items) { item in row(item) }

                if !queue.items.isEmpty {
                    if queue.isRunning {
                        Button(role: .destructive) { queue.cancel() } label: { Label("Stop", systemImage: "stop.fill") }
                            .buttonStyle(.snapdeftSecondary)
                    } else if queue.items.contains(where: { $0.resultBytes == nil && $0.error == nil }) {
                        Button { queue.start() } label: {
                            Label(queue.items.count > 1 ? "Compress \(queue.items.count) files" : "Compress",
                                  systemImage: "arrow.down.right.and.arrow.up.left")
                        }
                        .buttonStyle(.snapdeftPrimary)
                    } else {
                        if queue.totalSaved > 0 {
                            Text("You saved \(ByteFormat.string(queue.totalSaved))").font(.headline)
                        }
                        Button("Start over") { queue.clear() }.buttonStyle(.snapdeftSecondary)
                    }
                }
            }
            .padding(20)
        }
        .background(ScreenBackground())
        .navigationTitle("Compressor")
        .navigationBarTitleDisplayMode(.inline)
        .overlay { if loading { LoadingOverlay(accent: theme.accentColor, message: "Getting your files…") } }
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.movie, .image, .pdf], allowsMultipleSelection: true) { result in
            guard case .success(let urls) = result else { return }
            for url in urls {
                if let copy = try? TempFiles.importCopy(of: url) { queue.add(url: copy, kind: Self.kind(for: copy)) }
            }
        }
        .onChange(of: pickerItems) { _, items in
            guard !items.isEmpty else { return }
            Task { await importPhotos(items) }
        }
        .task {
            if let preset = CompressionPreset.from(deepLinkValue: appState.takePreset(for: .compressor)) {
                queue.preset = preset
            }
        }
    }

    private func row(_ item: CompressionQueue.Item) -> some View {
        HStack(spacing: 12) {
            ProgressRing(progress: item.resultBytes != nil ? 1 : item.progress, lineWidth: 4)
                .frame(width: 36, height: 36)
                .overlay {
                    if item.resultBytes != nil {
                        Image(systemName: "checkmark").font(.caption.weight(.semibold)).foregroundStyle(Palette.success)
                    }
                }
            VStack(alignment: .leading, spacing: 3) {
                Text(item.name).font(.subheadline.weight(.semibold)).lineLimit(1)
                Group {
                    if let error = item.error {
                        Text("\(error)").foregroundStyle(Palette.danger)
                    } else if item.alreadySmall {
                        Text("Already under the target — left as is")
                    } else if let result = item.resultBytes {
                        Text("\(ByteFormat.string(item.originalBytes)) → \(ByteFormat.string(result)) (−\(ByteFormat.savedPercent(original: item.originalBytes, result: result))%)")
                    } else {
                        Text(ByteFormat.string(item.originalBytes))
                    }
                }
                .font(.caption).foregroundStyle(Palette.ink2)
                if let saved = item.saved { SavedLocationLabel(text: saved.savedMessage) }
            }
            Spacer(minLength: 0)
            if let saved = item.saved {
                ShareLink(item: saved.url) { Image(systemName: "square.and.arrow.up") }
                    .accessibilityLabel(Text("Share"))
            }
        }
        .padding(14)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.control, style: .continuous))
    }

    private func importPhotos(_ items: [PhotosPickerItem]) async {
        loading = true
        defer { loading = false; pickerItems = [] }
        for item in items {
            let isVideo = item.supportedContentTypes.contains { $0.conforms(to: .movie) }
            if isVideo {
                if let movie = try? await item.loadTransferable(type: MovieFile.self) {
                    queue.add(url: movie.url, kind: .video)
                }
            } else if let data = try? await item.loadTransferable(type: Data.self) {
                let ext = item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg"
                let url = TempFiles.url(named: FileNaming.timestamped("Photo", ext: ext))
                if (try? data.write(to: url)) != nil { queue.add(url: url, kind: .image) }
            }
        }
    }

    static func kind(for url: URL) -> CompressionQueue.Kind {
        let type = UTType(filenameExtension: url.pathExtension) ?? .data
        if type.conforms(to: .movie) || type.conforms(to: .video) { return .video }
        if type.conforms(to: .pdf) { return .pdf }
        return .image
    }
}

/// Copies a picked video out of Photos into our temp folder.
struct MovieFile: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { movie in
            SentTransferredFile(movie.url)
        } importing: { received in
            let destination = TempFiles.url(named: received.file.lastPathComponent)
            try? FileManager.default.removeItem(at: destination)
            try FileManager.default.copyItem(at: received.file, to: destination)
            return MovieFile(url: destination)
        }
    }
}
