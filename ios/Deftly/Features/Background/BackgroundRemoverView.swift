import CoreImage
import CoreImage.CIFilterBuiltins
import ImageIO
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
@preconcurrency import Vision

/// On-device subject lifting (Vision) + product-shot compositing. Data in, PNG data out.
nonisolated enum CutoutEngine {
    nonisolated enum Failure: LocalizedError {
        case noSubject, unreadable
        var errorDescription: String? {
            switch self {
            case .noSubject: String(localized: "Couldn't find a clear subject in this photo.")
            case .unreadable: String(localized: "Couldn't read this image.")
            }
        }
    }

    nonisolated enum Style: Sendable, Equatable {
        case transparent
        /// 1:1 product shot on a solid colour with a soft shadow.
        case product(red: Double, green: Double, blue: Double)
        /// Subject composited on a generated background image (PNG/JPEG data).
        case backdrop(Data)
    }

    /// Returns the cut-out subject as PNG (transparent background).
    @concurrent
    static func cutout(_ data: Data) async throws -> Data {
        guard let source = PDFProcessing.downsampledImage(data, maxPixel: 3000)?.cgImage else { throw Failure.unreadable }
        let request = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: source, options: [:])
        try handler.perform([request])
        guard let observation = request.results?.first, !observation.allInstances.isEmpty else { throw Failure.noSubject }
        let buffer = try observation.generateMaskedImage(ofInstances: observation.allInstances, from: handler,
                                                         croppedToInstancesExtent: true)
        let image = CIImage(cvPixelBuffer: buffer)
        let context = CIContext()
        guard let png = context.pngRepresentation(of: image, format: .RGBA8,
                                                  colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!) else { throw Failure.unreadable }
        return png
    }

    /// Composites a transparent cut-out into the chosen style. Output PNG (transparent) or JPEG.
    @concurrent
    static func compose(cutoutPNG: Data, style: Style, canvas: CGFloat = 1600) async throws -> Data {
        guard let subject = CIImage(data: cutoutPNG) else { throw Failure.unreadable }
        let context = CIContext()
        let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
        switch style {
        case .transparent:
            return cutoutPNG
        case let .product(red, green, blue):
            let size = CGSize(width: canvas, height: canvas)
            let scale = min(size.width * 0.78 / subject.extent.width, size.height * 0.78 / subject.extent.height)
            let scaled = subject.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
            let x = (size.width - scaled.extent.width) / 2 - scaled.extent.minX
            let y = (size.height - scaled.extent.height) / 2 - scaled.extent.minY + size.height * 0.03
            let placed = scaled.transformed(by: CGAffineTransform(translationX: x, y: y))
            // Soft shadow: subject alpha → black, blurred, offset down.
            let shadow = placed
                .applyingFilter("CIColorMatrix", parameters: [
                    "inputRVector": CIVector(x: 0, y: 0, z: 0, w: 0),
                    "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 0),
                    "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 0),
                    "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0.28),
                ])
                .applyingGaussianBlur(sigma: canvas * 0.018)
                .transformed(by: CGAffineTransform(translationX: 0, y: -canvas * 0.025))
            let background = CIImage(color: CIColor(red: red, green: green, blue: blue))
                .cropped(to: CGRect(origin: .zero, size: size))
            let composed = placed.composited(over: shadow.composited(over: background)).cropped(to: CGRect(origin: .zero, size: size))
            guard let jpeg = context.jpegRepresentation(of: composed, colorSpace: srgb,
                                                        options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92])
            else { throw Failure.unreadable }
            return jpeg
        case .backdrop(let backgroundData):
            guard let background = CIImage(data: backgroundData) else { throw Failure.unreadable }
            let size = background.extent.size
            let scale = min(size.width * 0.8 / subject.extent.width, size.height * 0.8 / subject.extent.height)
            let scaled = subject.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
            let x = background.extent.minX + (size.width - scaled.extent.width) / 2 - scaled.extent.minX
            let y = background.extent.minY + size.height * 0.06 - scaled.extent.minY
            let composed = scaled.transformed(by: CGAffineTransform(translationX: x, y: y))
                .composited(over: background).cropped(to: background.extent)
            guard let jpeg = context.jpegRepresentation(of: composed, colorSpace: srgb,
                                                        options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92])
            else { throw Failure.unreadable }
            return jpeg
        }
    }
}

struct BackgroundRemoverView: View {
    struct Job: Identifiable {
        let id = UUID()
        var source: Data
        var cutout: Data?
        var result: Data?
        var failed = false
    }

    enum StyleChoice: Hashable { case transparent, white, colour, ai }

    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @Environment(RemoteConfigService.self) private var remote
    @State private var items: [PhotosPickerItem] = []
    @State private var jobs: [Job] = []
    @State private var style: StyleChoice = .transparent
    @State private var colour: Color = Color(hex: 0xF4F1EC)
    @State private var aiPrompt = ""
    @State private var aiBackground: Data?
    @State private var working = false
    @State private var savedMessage: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                if jobs.isEmpty {
                    FluentEmoji(asset: DeftlyTool.background.emojiAsset, fallback: DeftlyTool.background.emoji, size: 110)
                        .floating(amplitude: 5, period: 4)
                    Text("Lift the subject from any photo").font(.title3.weight(.bold))
                    Text("Runs on your iPhone. Free, no limits, nothing uploaded 🔒")
                        .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                } else {
                    preview
                    stylePicker
                }
                PhotosPicker(selection: $items, maxSelectionCount: 20, matching: .images) {
                    Label(jobs.isEmpty ? "Choose photos" : "Choose other photos", systemImage: "photo.on.rectangle")
                }
                .buttonStyle(jobs.isEmpty ? AnyButtonStyle(PrimaryGradientButtonStyle()) : AnyButtonStyle(SecondaryButtonStyle()))
                if !jobs.isEmpty, jobs.contains(where: { $0.result != nil }) {
                    Button { Task { await saveAll() } } label: {
                        Label(jobs.count > 1 ? "Save all \(jobs.count)" : "Save", systemImage: "square.and.arrow.down")
                    }
                    .buttonStyle(.deftlyPrimary)
                }
                if let savedMessage { SavedLocationLabel(text: savedMessage) }
            }
            .padding(20)
        }
        .background(ScreenBackground())
        .navigationTitle("Background remover")
        .navigationBarTitleDisplayMode(.inline)
        .overlay { if working { LoadingOverlay(accent: theme.accentColor, message: "Lifting the subject…") } }
        .onChange(of: items) { _, newItems in
            guard !newItems.isEmpty else { return }
            Task { await load(newItems) }
        }
        .onChange(of: style) { _, _ in Task { await recompose() } }
        .onChange(of: colour) { _, _ in if style == .colour { Task { await recompose() } } }
    }

    private var preview: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 12) {
                ForEach(jobs) { job in
                    ZStack {
                        CheckerboardBackground()
                        if let data = job.result ?? job.cutout, let image = UIImage(data: data) {
                            Image(uiImage: image).resizable().scaledToFit()
                                .transition(.opacity.combined(with: .scale(scale: 0.96)))
                        } else if job.failed {
                            Text("😅 No subject found").font(.footnote)
                        } else {
                            ProgressView()
                        }
                    }
                    .frame(width: jobs.count == 1 ? 320 : 220, height: jobs.count == 1 ? 320 : 220)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
                }
            }
        }
        .scrollIndicators(.hidden)
    }

    private var stylePicker: some View {
        VStack(alignment: .leading, spacing: 12) {
            Picker("Style", selection: $style) {
                Text("Transparent").tag(StyleChoice.transparent)
                Text("White").tag(StyleChoice.white)
                Text("Colour").tag(StyleChoice.colour)
                Text("✨ AI").tag(StyleChoice.ai)
            }
            .pickerStyle(.segmented)
            if style == .colour {
                ColorPicker("Background colour", selection: $colour, supportsOpacity: false)
            }
            if style == .white || style == .colour {
                Text("Product shot: square, centred, with a soft shadow.").font(.footnote).foregroundStyle(Palette.ink2)
            }
            if style == .ai {
                AILabel(title: "AI background")
                TextField("Describe a scene, e.g. marble counter, soft daylight", text: $aiPrompt, axis: .vertical)
                    .textFieldStyle(.roundedBorder)
                Button {
                    Task { await generateBackground() }
                } label: {
                    Label("Generate background", systemImage: "sparkles")
                }
                .buttonStyle(.deftlySecondary)
                .disabled(aiPrompt.trimmingCharacters(in: .whitespaces).isEmpty || working)
                AICreditNote(credits: 1)
            }
        }
        .padding(16)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
    }

    private func load(_ newItems: [PhotosPickerItem]) async {
        working = true
        defer { working = false; items = [] }
        savedMessage = nil
        var newJobs: [Job] = []
        for item in newItems {
            if let data = try? await item.loadTransferable(type: Data.self) { newJobs.append(Job(source: data)) }
        }
        jobs = newJobs
        for index in jobs.indices {
            do {
                let png = try await CutoutEngine.cutout(jobs[index].source)
                withAnimation(.smooth) { jobs[index].cutout = png }
            } catch {
                jobs[index].failed = true
            }
        }
        if jobs.contains(where: { $0.cutout != nil }) { HapticBus.shared.succeeded() }
        await recompose()
    }

    private func currentStyle() -> CutoutEngine.Style? {
        switch style {
        case .transparent: return .transparent
        case .white: return .product(red: 1, green: 1, blue: 1)
        case .colour:
            var r: CGFloat = 1, g: CGFloat = 1, b: CGFloat = 1, a: CGFloat = 1
            UIColor(colour).getRed(&r, green: &g, blue: &b, alpha: &a)
            return .product(red: Double(r), green: Double(g), blue: Double(b))
        case .ai:
            return aiBackground.map { .backdrop($0) }
        }
    }

    private func recompose() async {
        guard let style = currentStyle() else {
            for index in jobs.indices { jobs[index].result = nil }
            return
        }
        for index in jobs.indices {
            guard let cutout = jobs[index].cutout else { continue }
            let result = try? await CutoutEngine.compose(cutoutPNG: cutout, style: style)
            if index < jobs.count { withAnimation(.smooth) { jobs[index].result = result } }
        }
    }

    private func generateBackground() async {
        guard appState.ensureAIAvailable(remote.config.features.aiBackgrounds) else { return }
        working = true
        defer { working = false }
        do {
            let response = try await APIClient.shared.post(GenerateBackgroundResponse.self, "api/v1/ai/generate-background",
                                                           body: GenerateBackgroundRequest(prompt: aiPrompt, style: "photo", size: "1024x1024"),
                                                           timeout: 120)
            aiBackground = Data(base64Encoded: response.image)
            await recompose()
            await AuthService.shared.reload()
        } catch {
            appState.showError(error)
        }
    }

    private func saveAll() async {
        working = true
        defer { working = false }
        var last: SavedFile?
        do {
            for job in jobs {
                guard let data = job.result ?? job.cutout else { continue }
                let isPNG = style == .transparent
                let name = FileNaming.timestamped("Cut-out", ext: isPNG ? "png" : "jpg")
                let file = try await StorageService.shared.save(data: data, tool: .background, fileName: name)
                _ = LibraryStore.shared.addFile(file, tool: .background)
                last = file
            }
            HapticBus.shared.succeeded()
            if let last {
                savedMessage = last.savedMessage
                appState.showToast("🎉 " + last.savedMessage)
            }
        } catch {
            appState.showError(error)
        }
    }
}

/// Type-erased button style so the primary/secondary styles can be chosen at runtime.
struct AnyButtonStyle: ButtonStyle {
    private let make: (Configuration) -> AnyView
    init<S: ButtonStyle>(_ style: S) { make = { AnyView(style.makeBody(configuration: $0)) } }
    func makeBody(configuration: Configuration) -> some View { make(configuration) }
}
