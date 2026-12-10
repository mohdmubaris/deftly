@preconcurrency import PDFKit
import PencilKit
import SwiftUI
import UniformTypeIdentifiers

struct PDFEditorView: View {
    @Bindable var workspace: PDFWorkspace
    var onClose: () -> Void
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @Environment(RemoteConfigService.self) private var remote
    @State private var working: LocalizedStringKey?
    @State private var sheet: Sheet?
    @State private var showMergeImporter = false
    @State private var saved: SavedFile?

    enum Sheet: Identifiable {
        case pages, text, sign, password, chat, formFill
        var id: Self { self }
    }

    var body: some View {
        VStack(spacing: 0) {
            PDFKitView(data: workspace.data, version: workspace.version)
                .background(Palette.surface2)
            toolbar
        }
        .navigationTitle(workspace.name)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Close") { onClose() }
            }
            ToolbarItem(placement: .primaryAction) {
                Button("Save") { Task { await save() } }
                    .buttonStyle(.glassProminent)
            }
        }
        .overlay { if let working { LoadingOverlay(accent: theme.accentColor, message: working) } }
        .overlay(alignment: .top) {
            if let saved {
                SavedLocationLabel(text: saved.savedMessage).padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .pages: PageOrganizerView(workspace: workspace)
            case .text: PDFTextView(workspace: workspace)
            case .sign: SignatureSheet(workspace: workspace)
            case .password: PasswordSheet(workspace: workspace)
            case .chat: PDFChatView(workspace: workspace)
            case .formFill: FormFillView(workspace: workspace)
            }
        }
        .fileImporter(isPresented: $showMergeImporter, allowedContentTypes: [.pdf]) { result in
            guard case .success(let url) = result else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            let other = try? Data(contentsOf: url)
            if scoped { url.stopAccessingSecurityScopedResource() }
            guard let other else { return }
            run("Merging…") { workspace.replace(try await PDFProcessing.merge(workspace.data, with: other)) }
        }
    }

    private var toolbar: some View {
        ScrollView(.horizontal) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    action("Pages", "square.grid.2x2") { sheet = .pages }
                    action("Text (OCR)", "text.viewfinder") { sheet = .text }
                    action("Sign", "signature") { sheet = .sign }
                    action("Merge", "plus.rectangle.on.rectangle") { showMergeImporter = true }
                    Menu {
                        Button("Fit under 1 MB") { compress(1_000_000) }
                        Button("Fit under 5 MB") { compress(5_000_000) }
                        Button("Smaller (balanced)") {
                            run("Compressing…") {
                                workspace.replace(try await PDFProcessing.compress(pdf: workspace.data, maxPixel: 1400, quality: 0.55))
                            }
                        }
                    } label: {
                        Label("Compress", systemImage: "arrow.down.right.and.arrow.up.left")
                    }
                    .buttonStyle(.glass)
                    action("Password", "lock.fill") { sheet = .password }
                    aiAction("Chat", "bubble.left.and.text.bubble.right") {
                        if appState.ensureAIAvailable(remote.config.features.aiChat) { sheet = .chat }
                    }
                    aiAction("Auto-fill", "list.bullet.rectangle") {
                        if appState.ensureAIAvailable(remote.config.features.aiFormFill) { sheet = .formFill }
                    }
                    ShareLink(item: shareFile(), preview: SharePreview(workspace.name)) {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                    .buttonStyle(.glass)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
            }
        }
        .scrollIndicators(.hidden)
        .font(.subheadline.weight(.semibold))
    }

    private func action(_ title: LocalizedStringKey, _ symbol: String, _ perform: @escaping () -> Void) -> some View {
        Button(action: perform) { Label(title, systemImage: symbol) }.buttonStyle(.glass)
    }

    private func aiAction(_ title: LocalizedStringKey, _ symbol: String, _ perform: @escaping () -> Void) -> some View {
        Button(action: perform) {
            HStack(spacing: 6) {
                Image(systemName: symbol)
                Text(title)
                AIBadge(compact: true)
            }
        }
        .buttonStyle(.glass)
    }

    private func compress(_ target: Int64) {
        let before = workspace.data.count
        run("Compressing…") {
            let out = try await PDFProcessing.compress(pdf: workspace.data, targetBytes: target)
            workspace.replace(out)
            appState.showToast(String(localized: "🎉 \(ByteFormat.string(Int64(before))) → \(ByteFormat.string(Int64(out.count)))"))
        }
    }

    private func shareFile() -> URL {
        let url = TempFiles.url(named: FileNaming.sanitize(workspace.name).hasSuffix(".pdf")
                                ? FileNaming.sanitize(workspace.name) : FileNaming.sanitize(workspace.name) + ".pdf")
        try? workspace.data.write(to: url)
        return url
    }

    private func save() async {
        working = "Saving…"
        defer { working = nil }
        do {
            let name = workspace.name.lowercased().hasSuffix(".pdf") ? workspace.name : workspace.name + ".pdf"
            let file = try await StorageService.shared.save(data: workspace.data, tool: .scanner, fileName: name)
            _ = LibraryStore.shared.addFile(file, tool: .scanner)
            HapticBus.shared.succeeded()
            withAnimation(.bouncy) { saved = file }
            appState.showToast("🎉 " + file.savedMessage)
            await LocalNotifier.taskFinished(title: String(localized: "PDF saved"), body: file.savedMessage, deeplink: URL(string: "deftly://library"))
        } catch {
            appState.showError(error)
        }
    }

    private func run(_ message: LocalizedStringKey, _ work: @escaping () async throws -> Void) {
        working = message
        Task {
            do { try await work() } catch { appState.showError(error) }
            working = nil
        }
    }
}

// MARK: Pages

struct PageOrganizerView: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @State private var order: [Int] = []
    @State private var thumbs: [UIImage] = []

    var body: some View {
        NavigationStack {
            List {
                ForEach(order, id: \.self) { index in
                    HStack(spacing: 14) {
                        if index < thumbs.count {
                            Image(uiImage: thumbs[index]).resizable().scaledToFit()
                                .frame(width: 60, height: 80)
                                .clipShape(RoundedRectangle(cornerRadius: 6))
                                .shadow(radius: 2)
                        }
                        Text("Page \(index + 1)")
                    }
                }
                .onMove { order.move(fromOffsets: $0, toOffset: $1) }
                .onDelete { offsets in
                    if order.count - offsets.count >= 1 { order.remove(atOffsets: offsets) }
                }
            }
            .environment(\.editMode, .constant(.active))
            .navigationTitle("Reorder pages")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        if order != Array(0..<workspace.pageCount) { workspace.apply(order: order) }
                        dismiss()
                    }
                }
            }
        }
        .onAppear {
            thumbs = workspace.thumbnails(size: CGSize(width: 120, height: 160))
            order = Array(0..<workspace.pageCount)
        }
    }
}

// MARK: OCR

struct PDFTextView: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @Environment(RemoteConfigService.self) private var remote
    @State private var text = ""
    @State private var loading = true
    @State private var enhancing = false
    @State private var arabicOnDevice = PDFProcessing.supportsArabicOCR()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if loading {
                        ForEach(0..<6, id: \.self) { _ in SkeletonRow() }
                    } else {
                        if !arabicOnDevice {
                            Callout(symbol: "character.book.closed",
                                    text: "On-device Arabic text recognition isn't available on this iOS version. Use ✨ Enhanced OCR for Arabic.")
                        }
                        Button {
                            Task { await enhance() }
                        } label: {
                            HStack { AILabel(title: "Enhanced OCR (Arabic & English)"); Spacer(); if enhancing { ProgressView() } }
                        }
                        .buttonStyle(.deftlySecondary)
                        .disabled(enhancing)
                        AICreditNote(credits: max(1, workspace.pageCount))
                        Text(text.isEmpty ? String(localized: "No text found.") : text)
                            .font(.callout)
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(14)
                            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.control))
                    }
                }
                .padding(20)
            }
            .navigationTitle("Text")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    HStack {
                        Button { UIPasteboard.general.string = text; appState.showToast(String(localized: "Copied")) } label: {
                            Image(systemName: "doc.on.doc")
                        }
                        .accessibilityLabel(Text("Copy"))
                        ShareLink(item: text) { Image(systemName: "square.and.arrow.up") }
                    }
                }
            }
            .task { await load() }
        }
    }

    private func load() async {
        if let cached = workspace.pageTexts {
            text = PDFTextAssembler.assemble(pages: cached)
            loading = false
            return
        }
        let languages = arabicOnDevice ? ["en-US", "ar-SA"] : ["en-US"]
        do {
            let pages = try await PDFProcessing.pageTexts(pdf: workspace.data, ocrIfNeeded: true, languages: languages)
            workspace.pageTexts = pages
            text = PDFTextAssembler.assemble(pages: pages)
        } catch {
            appState.showError(error)
        }
        loading = false
    }

    private func enhance() async {
        guard appState.ensureAIAvailable(remote.config.features.aiOcr) else { return }
        enhancing = true
        defer { enhancing = false }
        var pages: [String] = []
        do {
            for index in 0..<workspace.pageCount {
                guard let jpeg = await PDFProcessing.pageJPEG(pdf: workspace.data, index: index) else { pages.append(""); continue }
                let body = OCRRequest(image: jpeg.base64EncodedString(), mediaType: "image/jpeg", languages: ["ar", "en"])
                let response = try await APIClient.shared.post(OCRResponse.self, "api/v1/ai/ocr", body: body)
                pages.append(response.text)
            }
            workspace.pageTexts = pages
            text = PDFTextAssembler.assemble(pages: pages)
            HapticBus.shared.succeeded()
            await AuthService.shared.reload()
        } catch {
            appState.showError(error)
        }
    }
}

// MARK: Sign

struct SignatureSheet: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @State private var canvas = PKCanvasView()
    @State private var page = 0
    @State private var position: Position = .bottomRight
    @State private var working = false

    enum Position: String, CaseIterable, Identifiable {
        case bottomLeft, bottomCenter, bottomRight
        var id: String { rawValue }
        var title: LocalizedStringKey {
            switch self {
            case .bottomLeft: "Bottom left"
            case .bottomCenter: "Bottom centre"
            case .bottomRight: "Bottom right"
            }
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Draw your signature") {
                    SignatureCanvas(canvas: canvas)
                        .frame(height: 180)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: Radius.control))
                    Button("Clear") { canvas.drawing = PKDrawing() }
                }
                Section {
                    Stepper("Page \(page + 1) of \(workspace.pageCount)", value: $page, in: 0...max(0, workspace.pageCount - 1))
                    Picker("Position", selection: $position) {
                        ForEach(Position.allCases) { Text($0.title).tag($0) }
                    }
                } footer: {
                    Text("The signature is flattened into the page so it shows in every PDF viewer.")
                }
            }
            .navigationTitle("Sign")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") { Task { await apply() } }.disabled(working)
                }
            }
        }
    }

    private func apply() async {
        let drawing = canvas.drawing
        guard !drawing.bounds.isEmpty else { return }
        let image = drawing.image(from: drawing.bounds.insetBy(dx: -8, dy: -8), scale: 3)
        guard let png = image.pngData(), let pdfPage = workspace.document?.page(at: page) else { return }
        let bounds = pdfPage.bounds(for: .mediaBox)
        let width = min(180, bounds.width * 0.35)
        let height = width * image.size.height / max(image.size.width, 1)
        let margin: CGFloat = 36
        let x: CGFloat = switch position {
        case .bottomLeft: margin
        case .bottomCenter: (bounds.width - width) / 2
        case .bottomRight: bounds.width - width - margin
        }
        let rect = CGRect(x: x, y: bounds.height - height - margin, width: width, height: height)
        working = true
        do {
            workspace.replace(try await PDFProcessing.stamp(pdf: workspace.data, pageIndex: page, imagePNG: png, rect: rect))
            HapticBus.shared.succeeded()
            dismiss()
        } catch {
            appState.showError(error)
        }
        working = false
    }
}

struct SignatureCanvas: UIViewRepresentable {
    let canvas: PKCanvasView

    func makeUIView(context: Context) -> PKCanvasView {
        canvas.drawingPolicy = .anyInput
        canvas.tool = PKInkingTool(.pen, color: .black, width: 4)
        canvas.backgroundColor = .clear
        canvas.isOpaque = false
        return canvas
    }

    func updateUIView(_ uiView: PKCanvasView, context: Context) {}
}

// MARK: Password

struct PasswordSheet: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @State private var password = ""
    @State private var confirm = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    SecureField("Password", text: $password).textContentType(.newPassword)
                    SecureField("Confirm password", text: $confirm).textContentType(.newPassword)
                } footer: {
                    Text("🔒 Saves a protected copy. Deftly can't recover a forgotten password.")
                }
            }
            .navigationTitle("Password-protect")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { Task { await protect() } }
                        .disabled(password.count < 4 || password != confirm)
                }
            }
        }
    }

    private func protect() async {
        let base = (workspace.name as NSString).deletingPathExtension
        let temp = TempFiles.url(named: "\(FileNaming.sanitize(base)) (protected).pdf")
        do {
            try await PDFProcessing.protect(pdf: workspace.data, password: password, to: temp)
            let file = try await StorageService.shared.save(temp, tool: .scanner, fileName: temp.lastPathComponent)
            _ = LibraryStore.shared.addFile(file, tool: .scanner)
            HapticBus.shared.succeeded()
            appState.showToast("🎉 " + file.savedMessage)
            dismiss()
        } catch {
            appState.showError(error)
        }
    }
}
