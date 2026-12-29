import ImageIO
@preconcurrency import PDFKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// Output formats. WebP / AVIF / ICO are offered only when this iOS version's ImageIO can write them.
nonisolated enum ConvertFormat: String, CaseIterable, Identifiable, Sendable {
    case jpeg, png, heic, webp, avif, tiff, ico, pdf

    var id: String { rawValue }
    var title: String { self == .jpeg ? "JPEG" : rawValue.uppercased() }

    var utType: UTType {
        switch self {
        case .jpeg: .jpeg
        case .png: .png
        case .heic: .heic
        case .webp: UTType("org.webmproject.webp") ?? .webP
        case .avif: UTType("public.avif") ?? .image
        case .tiff: .tiff
        case .ico: .ico
        case .pdf: .pdf
        }
    }

    var ext: String {
        switch self {
        case .jpeg: "jpg"
        case .ico: "ico"
        default: rawValue
        }
    }

    var isLossy: Bool { [.jpeg, .heic, .webp, .avif].contains(self) }

    /// Formats ImageIO can encode on this device (PDF is written with CoreGraphics).
    static var available: [ConvertFormat] {
        let writable = Set((CGImageDestinationCopyTypeIdentifiers() as? [String]) ?? [])
        return allCases.filter { $0 == .pdf || writable.contains($0.utType.identifier) }
    }
}

nonisolated enum CropAspect: String, CaseIterable, Identifiable, Sendable {
    case original, square, portrait, story, landscape
    var id: String { rawValue }
    var title: String {
        switch self {
        case .original: String(localized: "Original")
        case .square: "1:1"
        case .portrait: "4:5"
        case .story: "9:16"
        case .landscape: "16:9"
        }
    }
    var ratio: (Double, Double)? {
        switch self {
        case .original: nil
        case .square: (1, 1)
        case .portrait: (4, 5)
        case .story: (9, 16)
        case .landscape: (16, 9)
        }
    }
}

nonisolated struct ConvertOptions: Sendable {
    var format: ConvertFormat = .jpeg
    var quality: Double = 0.85
    var preset: ResizePreset = .original
    var crop: CropAspect = .original
    /// Quarter turns clockwise.
    var rotation: Int = 0
    var stripMetadata = true
}

nonisolated enum ConvertEngine {
    nonisolated enum Failure: LocalizedError {
        case unreadable, cannotEncode(String)
        var errorDescription: String? {
            switch self {
            case .unreadable: String(localized: "Couldn't read this file.")
            case .cannotEncode(let f): String(localized: "Couldn't write \(f) on this iPhone.")
            }
        }
    }

    /// Converts one decoded image (CGImage) with the options. Returns encoded data.
    @concurrent
    static func convert(_ sourceData: Data, options: ConvertOptions) async throws -> Data {
        guard var image = ImageEngine.decode(sourceData, maxPixel: 8000) else { throw Failure.unreadable }
        image = try transform(image, options: options)
        return try encode([image], options: options, metadataFrom: options.stripMetadata ? nil : sourceData)
    }

    static func transform(_ input: CGImage, options: ConvertOptions) throws -> CGImage {
        var image = input
        if options.rotation % 4 != 0, let rotated = rotate(image, quarterTurns: options.rotation) { image = rotated }
        if let ratio = options.crop.ratio {
            let rect = ImageMath.aspectFillCrop(sourceWidth: Double(image.width), sourceHeight: Double(image.height),
                                                targetWidth: ratio.0, targetHeight: ratio.1)
            if let cropped = image.cropping(to: rect) { image = cropped }
        }
        if let size = options.preset.pixelSize {
            let rect = ImageMath.aspectFillCrop(sourceWidth: Double(image.width), sourceHeight: Double(image.height),
                                                targetWidth: Double(size.width), targetHeight: Double(size.height))
            if let cropped = image.cropping(to: rect) { image = cropped }
            if let resized = ImageEngine.resize(image, width: size.width, height: size.height) { image = resized }
        }
        return image
    }

    static func encode(_ images: [CGImage], options: ConvertOptions, metadataFrom original: Data?) throws -> Data {
        if options.format == .pdf { return pdf(from: images) }
        let output = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(output as CFMutableData, options.format.utType.identifier as CFString,
                                                                 images.count, nil) else {
            throw Failure.cannotEncode(options.format.title)
        }
        for image in images {
            var properties: [CFString: Any] = [:]
            if let original, let source = CGImageSourceCreateWithData(original as CFData, nil),
               let meta = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] {
                properties = meta
                properties[kCGImagePropertyOrientation] = 1
                properties.removeValue(forKey: kCGImagePropertyPixelWidth)
                properties.removeValue(forKey: kCGImagePropertyPixelHeight)
            }
            if options.format.isLossy { properties[kCGImageDestinationLossyCompressionQuality] = options.quality }
            if let dpi = options.preset.dpi {
                properties[kCGImagePropertyDPIWidth] = dpi
                properties[kCGImagePropertyDPIHeight] = dpi
            }
            var toWrite = image
            if options.format == .ico, max(image.width, image.height) > 256 {
                let fit = ImageMath.fitWithin(width: image.width, height: image.height, maxLongEdge: 256)
                toWrite = ImageEngine.resize(image, width: fit.width, height: fit.height) ?? image
            }
            CGImageDestinationAddImage(destination, toWrite, properties as CFDictionary)
        }
        guard CGImageDestinationFinalize(destination) else { throw Failure.cannotEncode(options.format.title) }
        return output as Data
    }

    static func pdf(from images: [CGImage]) -> Data {
        let output = NSMutableData()
        guard let consumer = CGDataConsumer(data: output as CFMutableData) else { return Data() }
        var box = CGRect(x: 0, y: 0, width: 612, height: 792)
        guard let context = CGContext(consumer: consumer, mediaBox: &box, nil) else { return Data() }
        for image in images {
            // 144 dpi page size.
            var page = CGRect(x: 0, y: 0, width: CGFloat(image.width) / 2, height: CGFloat(image.height) / 2)
            context.beginPage(mediaBox: &page)
            context.draw(image, in: page)
            context.endPage()
        }
        context.closePDF()
        return output as Data
    }

    static func rotate(_ image: CGImage, quarterTurns: Int) -> CGImage? {
        let turns = ((quarterTurns % 4) + 4) % 4
        let swap = turns % 2 == 1
        let width = swap ? image.height : image.width
        let height = swap ? image.width : image.height
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                      space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        context.translateBy(x: CGFloat(width) / 2, y: CGFloat(height) / 2)
        context.rotate(by: -CGFloat(turns) * .pi / 2)
        context.draw(image, in: CGRect(x: -CGFloat(image.width) / 2, y: -CGFloat(image.height) / 2,
                                       width: CGFloat(image.width), height: CGFloat(image.height)))
        return context.makeImage()
    }

    /// Renders every page of a PDF to PNG data (each becomes an input item).
    @concurrent
    static func pdfPages(_ data: Data) async -> [Data] {
        guard let document = PDFDocument(data: data) else { return [] }
        return (0..<min(document.pageCount, 30)).compactMap { index in
            guard let page = document.page(at: index), let cg = PDFProcessing.render(page: page, maxPixel: 2400) else { return nil }
            return ImageEngine.encode(cg, as: .png, quality: 1)
        }
    }
}

/// Renders SVG via an off-screen WKWebView snapshot (ImageIO can't decode SVG).
enum SVGRenderer {
    static func render(_ svg: Data, maxPixel: CGFloat = 2048) async -> Data? {
        let webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 1024, height: 1024))
        webView.isOpaque = false
        webView.backgroundColor = .clear
        let html = """
        <html><head><meta name="viewport" content="width=1024"><style>html,body{margin:0;background:transparent}
        img{width:1024px;height:1024px;object-fit:contain}</style></head>
        <body><img src="data:image/svg+xml;base64,\(svg.base64EncodedString())"></body></html>
        """
        webView.loadHTMLString(html, baseURL: nil)
        for _ in 0..<50 where webView.isLoading { try? await Task.sleep(for: .milliseconds(60)) }
        try? await Task.sleep(for: .milliseconds(150))
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = NSNumber(value: Double(maxPixel) / Double(UIScreen.main.scale))
        guard let image = try? await webView.takeSnapshot(configuration: config) else { return nil }
        return image.pngData()
    }
}

struct ConverterView: View {
    struct Item: Identifiable {
        let id = UUID()
        var name: String
        var data: Data
        var result: URL?
        var resultBytes: Int64?
        var error: String?
    }

    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var items: [Item] = []
    @State private var options = ConvertOptions()
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var showFiles = false
    @State private var working = false
    @State private var zipURL: URL?
    @State private var savedMessage: String?

    private let formats = ConvertFormat.available

    var body: some View {
        Form {
            Section {
                PhotosPicker(selection: $pickerItems, maxSelectionCount: 30, matching: .images) {
                    Label("Choose photos (up to 30)", systemImage: "photo.on.rectangle")
                }
                Button { showFiles = true } label: { Label("Choose files (HEIC, WebP, AVIF, TIFF, GIF, BMP, PDF, SVG…)", systemImage: "folder") }
                if !items.isEmpty {
                    ForEach(items) { item in row(item) }
                        .onDelete { items.remove(atOffsets: $0) }
                }
            } header: {
                Text("Files")
            } footer: {
                Text("Converted on your iPhone. Free, no limits.")
            }

            Section("Convert to") {
                Picker("Format", selection: $options.format) {
                    ForEach(formats) { Text($0.title).tag($0) }
                }
                if options.format.isLossy {
                    LabeledContent("Quality \(Int(options.quality * 100))%") {
                        Slider(value: $options.quality, in: 0.3...1)
                    }
                }
                Toggle("Remove location & camera info", isOn: $options.stripMetadata)
            }

            Section("Edit") {
                Picker("Size", selection: $options.preset) {
                    ForEach(ResizePreset.allCases) { Text($0.title).tag($0) }
                }
                Picker("Crop", selection: $options.crop) {
                    ForEach(CropAspect.allCases) { Text($0.title).tag($0) }
                }
                Stepper("Rotate \(options.rotation * 90)°", value: $options.rotation, in: 0...3)
            }

            Section {
                Button {
                    Task { await convertAll() }
                } label: {
                    Label(items.count > 1 ? "Convert \(items.count) files" : "Convert", systemImage: "arrow.triangle.2.circlepath")
                }
                .buttonStyle(.snapdeftPrimary)
                .disabled(items.isEmpty || working)
                .listRowBackground(Color.clear)
                let done = items.compactMap(\.result)
                if !done.isEmpty {
                    ShareLink(items: done) { Label("Share all", systemImage: "square.and.arrow.up") }
                    Button { zipURL = Self.zip(done) } label: { Label("Share as ZIP", systemImage: "doc.zipper") }
                    if let savedMessage { SavedLocationLabel(text: savedMessage) }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(ScreenBackground())
        .navigationTitle("Image Converter")
        .navigationBarTitleDisplayMode(.inline)
        .overlay { if working { LoadingOverlay(accent: theme.accentColor, message: "Converting…") } }
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.image, .pdf, .svg], allowsMultipleSelection: true) { result in
            guard case .success(let urls) = result else { return }
            Task { await importFiles(urls) }
        }
        .onChange(of: pickerItems) { _, picked in
            guard !picked.isEmpty else { return }
            Task { await importPhotos(picked) }
        }
        .sheet(item: Binding(get: { zipURL.map(IdentifiedURL.init) }, set: { zipURL = $0?.url })) { ShareSheet(items: [$0.url]) }
        .task {
            if let url = appState.takeDocument(for: .converter) { await importFiles([url]) }
            if let preset = appState.takePreset(for: .converter), let p = ResizePreset(rawValue: preset) { options.preset = p }
        }
    }

    private func row(_ item: Item) -> some View {
        HStack(spacing: 12) {
            if let image = UIImage(data: item.data) {
                Image(uiImage: image).resizable().scaledToFill().frame(width: 40, height: 40)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).font(.subheadline).lineLimit(1)
                Group {
                    if let error = item.error { Text("\(error)").foregroundStyle(Palette.danger) }
                    else if let bytes = item.resultBytes { Text("\(ByteFormat.string(Int64(item.data.count))) → \(ByteFormat.string(bytes))") }
                    else { Text(ByteFormat.string(Int64(item.data.count))) }
                }
                .font(.caption).foregroundStyle(Palette.ink2)
            }
            Spacer()
            if let url = item.result { ShareLink(item: url) { Image(systemName: "square.and.arrow.up") } }
        }
    }

    private func importPhotos(_ picked: [PhotosPickerItem]) async {
        working = true
        defer { working = false; pickerItems = [] }
        for (index, item) in picked.enumerated() where items.count < 30 {
            if let data = try? await item.loadTransferable(type: Data.self) {
                let ext = item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg"
                items.append(Item(name: "Photo \(index + 1).\(ext)", data: data))
            }
        }
    }

    private func importFiles(_ urls: [URL]) async {
        working = true
        defer { working = false }
        for url in urls where items.count < 30 {
            let scoped = url.startAccessingSecurityScopedResource()
            let data = try? Data(contentsOf: url)
            if scoped { url.stopAccessingSecurityScopedResource() }
            guard let data else { continue }
            let type = UTType(filenameExtension: url.pathExtension) ?? .data
            if type.conforms(to: .pdf) {
                for (i, page) in await ConvertEngine.pdfPages(data).enumerated() where items.count < 30 {
                    items.append(Item(name: "\(url.deletingPathExtension().lastPathComponent) p\(i + 1).png", data: page))
                }
            } else if type.conforms(to: .svg) {
                if let png = await SVGRenderer.render(data) {
                    items.append(Item(name: url.deletingPathExtension().lastPathComponent + ".png", data: png))
                }
            } else {
                items.append(Item(name: url.lastPathComponent, data: data))
            }
        }
    }

    private func convertAll() async {
        working = true
        defer { working = false }
        let opts = options
        var last: SavedFile?
        if opts.format == .pdf {
            // All images → one PDF.
            var images: [CGImage] = []
            for item in items {
                if let decoded = ImageEngine.decode(item.data, maxPixel: 4000), let transformed = try? ConvertEngine.transform(decoded, options: opts) {
                    images.append(transformed)
                }
            }
            let data = ConvertEngine.pdf(from: images)
            do {
                let file = try await StorageService.shared.save(data: data, tool: .converter, fileName: FileNaming.timestamped("Images", ext: "pdf"))
                _ = LibraryStore.shared.addFile(file, tool: .converter)
                for index in items.indices { items[index].result = file.url; items[index].resultBytes = file.byteSize }
                last = file
            } catch { appState.showError(error) }
        } else {
            for index in items.indices {
                do {
                    let out = try await ConvertEngine.convert(items[index].data, options: opts)
                    let name = FileNaming.replacingExtension(items[index].name, with: opts.format.ext)
                    let file = try await StorageService.shared.save(data: out, tool: .converter, fileName: name)
                    _ = LibraryStore.shared.addFile(file, tool: .converter)
                    items[index].result = file.url
                    items[index].resultBytes = file.byteSize
                    items[index].error = nil
                    last = file
                } catch {
                    items[index].error = error.localizedDescription
                }
            }
        }
        if let last {
            HapticBus.shared.succeeded()
            savedMessage = last.savedMessage
            appState.showToast(last.savedMessage)
        }
    }

    /// Zips files using the system's NSFileCoordinator `.forUploading` (no third-party code).
    static func zip(_ urls: [URL]) -> URL? {
        let folder = TempFiles.directory.appending(path: "Snapdeft images \(Int(Date().timeIntervalSince1970))", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        for url in urls { try? FileManager.default.copyItem(at: url, to: folder.appending(path: url.lastPathComponent)) }
        var result: URL?
        var error: NSError?
        NSFileCoordinator().coordinate(readingItemAt: folder, options: .forUploading, error: &error) { zipped in
            let destination = TempFiles.url(named: "Snapdeft images.zip")
            try? FileManager.default.copyItem(at: zipped, to: destination)
            result = destination
        }
        return result
    }
}
