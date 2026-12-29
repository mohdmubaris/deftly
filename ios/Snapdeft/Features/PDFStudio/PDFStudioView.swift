@preconcurrency import PDFKit
import PencilKit
import Security
import SwiftUI
import UniformTypeIdentifiers

/// PDF Studio: view, draw (PencilKit), sign (signatures kept in the Keychain on this device),
/// text boxes, reorder/rotate/delete/merge pages, fill forms, share. All on-device.
struct PDFStudioView: View {
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var workspace: PDFWorkspace?
    @State private var showImporter = false

    var body: some View {
        Group {
            if let workspace {
                PDFStudioEditor(workspace: workspace) { self.workspace = nil }
            } else {
                ScrollView {
                    VStack(spacing: 18) {
                        FluentEmoji(asset: SnapdeftTool.pdfEditor.emojiAsset, fallback: SnapdeftTool.pdfEditor.emoji, size: 110)
                            .floating(amplitude: 5, period: 4)
                            .padding(.top, 12)
                        Text("Edit any PDF").font(.title3.weight(.semibold))
                        Text("Draw, sign, add text, fill forms and arrange pages — on your iPhone. Free")
                            .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                        Button { showImporter = true } label: { Label("Open PDF", systemImage: "doc") }
                            .buttonStyle(.snapdeftPrimary)
                        Text("Tip: in Files or Mail, tap Share › Open in Snapdeft.")
                            .font(.footnote).foregroundStyle(Palette.ink2)
                    }
                    .padding(20)
                }
                .background(ScreenBackground())
            }
        }
        .navigationTitle("PDF Studio")
        .navigationBarTitleDisplayMode(.inline)
        .fileImporter(isPresented: $showImporter, allowedContentTypes: [.pdf]) { result in
            if case .success(let url) = result { open(url) }
        }
        .task {
            if let url = appState.takeDocument(for: .pdfEditor) { open(url) }
        }
        .onChange(of: appState.pendingDocuments[.pdfEditor]) { _, _ in
            if let url = appState.takeDocument(for: .pdfEditor) { open(url) }
        }
    }

    private func open(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url), let document = PDFDocument(data: data) else {
            appState.showToast(String(localized: "Couldn't open that PDF."), isError: true)
            return
        }
        if document.isLocked {
            appState.showToast(String(localized: "That PDF is password-protected."), isError: true)
            return
        }
        workspace = PDFWorkspace(data: data, name: url.lastPathComponent)
    }
}

struct PDFStudioEditor: View {
    @Bindable var workspace: PDFWorkspace
    var onClose: () -> Void
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var page = 0
    @State private var sheet: Sheet?
    @State private var showMerge = false
    @State private var working = false

    enum Sheet: Identifiable {
        case draw, sign, text, pages, form
        var id: Self { self }
    }

    var body: some View {
        VStack(spacing: 0) {
            PDFPagingView(data: workspace.data, version: workspace.version, page: $page)
                .background(Palette.surface2)
            HStack {
                Text("Page \(page + 1) of \(workspace.pageCount)").font(.caption.monospacedDigit()).foregroundStyle(Palette.ink2)
                Spacer()
            }
            .padding(.horizontal, 16).padding(.top, 6)
            ScrollView(.horizontal) {
                GlassEffectContainer(spacing: 8) {
                    HStack(spacing: 8) {
                        tool("Draw", "pencil.tip.crop.circle") { sheet = .draw }
                        tool("Sign", "signature") { sheet = .sign }
                        tool("Text", "textformat") { sheet = .text }
                        tool("Rotate", "rotate.right") { rotate() }
                        tool("Pages", "square.grid.2x2") { sheet = .pages }
                        tool("Merge", "plus.rectangle.on.rectangle") { showMerge = true }
                        tool("Fill form", "list.bullet.rectangle") { sheet = .form }
                        ShareLink(item: shareURL()) { Label("Share", systemImage: "square.and.arrow.up") }
                            .buttonStyle(.glass)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 10)
                }
            }
            .scrollIndicators(.hidden)
            .font(.subheadline.weight(.semibold))
        }
        .navigationTitle(workspace.name)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Close") { onClose() } }
            ToolbarItem(placement: .primaryAction) {
                Button("Save") { Task { await save() } }.buttonStyle(.glassProminent)
            }
        }
        .overlay { if working { LoadingOverlay(accent: theme.accentColor, message: "Saving…") } }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .draw: DrawOnPageSheet(workspace: workspace, page: page)
            case .sign: SavedSignatureSheet(workspace: workspace, page: page)
            case .text: TextBoxSheet(workspace: workspace, page: page)
            case .pages: PageOrganizerView(workspace: workspace)
            case .form: FormFillView(workspace: workspace)
            }
        }
        .fileImporter(isPresented: $showMerge, allowedContentTypes: [.pdf]) { result in
            guard case .success(let url) = result else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            let other = try? Data(contentsOf: url)
            if scoped { url.stopAccessingSecurityScopedResource() }
            guard let other else { return }
            Task {
                do { workspace.replace(try await PDFProcessing.merge(workspace.data, with: other)) } catch { appState.showError(error) }
            }
        }
    }

    private func tool(_ title: LocalizedStringKey, _ symbol: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Label(title, systemImage: symbol) }.buttonStyle(.glass)
    }

    private func rotate() {
        guard let document = workspace.document, let p = document.page(at: page) else { return }
        p.rotation = (p.rotation + 90) % 360
        if let data = document.dataRepresentation() { workspace.replace(data) }
        HapticBus.shared.selectionChanged()
    }

    private func shareURL() -> URL {
        let name = workspace.name.lowercased().hasSuffix(".pdf") ? workspace.name : workspace.name + ".pdf"
        let url = TempFiles.url(named: name)
        try? workspace.data.write(to: url)
        return url
    }

    private func save() async {
        working = true
        defer { working = false }
        do {
            let name = workspace.name.lowercased().hasSuffix(".pdf") ? workspace.name : workspace.name + ".pdf"
            let file = try await StorageService.shared.save(data: workspace.data, tool: .pdfEditor, fileName: name)
            _ = LibraryStore.shared.addFile(file, tool: .pdfEditor)
            HapticBus.shared.succeeded()
            appState.showToast(file.savedMessage)
        } catch {
            appState.showError(error)
        }
    }
}

/// PDFView that reports the visible page.
struct PDFPagingView: UIViewRepresentable {
    let data: Data
    var version: Int
    @Binding var page: Int

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.backgroundColor = .clear
        view.document = PDFDocument(data: data)
        context.coordinator.observe(view)
        return view
    }

    func updateUIView(_ view: PDFView, context: Context) {
        context.coordinator.parent = self
        if context.coordinator.version != version {
            context.coordinator.version = version
            let current = page
            view.document = PDFDocument(data: data)
            if let target = view.document?.page(at: min(current, max(0, (view.document?.pageCount ?? 1) - 1))) {
                view.go(to: target)
            }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(parent: self) }

    final class Coordinator: NSObject {
        var parent: PDFPagingView
        var version: Int
        private var token: NSObjectProtocol?

        init(parent: PDFPagingView) {
            self.parent = parent
            self.version = parent.version
        }

        func observe(_ view: PDFView) {
            token = NotificationCenter.default.addObserver(forName: .PDFViewPageChanged, object: view, queue: .main) { [weak view] _ in
                MainActor.assumeIsolated {
                    guard let view, let current = view.currentPage, let document = view.document else { return }
                    let index = document.index(for: current)
                    if self.parent.page != index { self.parent.page = index }
                }
            }
        }

        deinit {
            if let token { NotificationCenter.default.removeObserver(token) }
        }
    }
}

// MARK: Draw

struct DrawOnPageSheet: View {
    let workspace: PDFWorkspace
    let page: Int
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @State private var canvas = PKCanvasView()
    @State private var pageImage: UIImage?
    @State private var color: Color = .red

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                if let pageImage {
                    let size = fit(pageImage.size, in: geo.size)
                    ZStack {
                        Image(uiImage: pageImage).resizable().frame(width: size.width, height: size.height)
                        DrawingCanvas(canvas: canvas, color: UIColor(color))
                            .frame(width: size.width, height: size.height)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .background(Palette.surface2)
            .navigationTitle("Draw")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .principal) {
                    HStack {
                        ColorPicker("Ink", selection: $color, supportsOpacity: false).labelsHidden()
                        Button { canvas.undoManager?.undo() } label: { Image(systemName: "arrow.uturn.backward") }
                        Button { canvas.drawing = PKDrawing() } label: { Image(systemName: "trash") }
                    }
                }
                ToolbarItem(placement: .confirmationAction) { Button("Apply") { Task { await apply() } } }
            }
            .onAppear {
                if let p = workspace.document?.page(at: page) {
                    pageImage = p.thumbnail(of: p.bounds(for: .mediaBox).size.applying(.init(scaleX: 2, y: 2)), for: .mediaBox)
                }
            }
        }
    }

    private func fit(_ size: CGSize, in container: CGSize) -> CGSize {
        let scale = min(container.width / max(size.width, 1), container.height / max(size.height, 1))
        return CGSize(width: size.width * scale, height: size.height * scale)
    }

    private func apply() async {
        guard let p = workspace.document?.page(at: page), !canvas.drawing.bounds.isEmpty else { dismiss(); return }
        let bounds = p.bounds(for: .mediaBox)
        // Scale the drawing from canvas points to PDF points.
        let scale = bounds.width / max(canvas.bounds.width, 1)
        let image = canvas.drawing.transformed(using: CGAffineTransform(scaleX: scale, y: scale))
            .image(from: CGRect(origin: .zero, size: bounds.size), scale: 2)
        guard let png = image.pngData() else { return }
        do {
            workspace.replace(try await PDFProcessing.stamp(pdf: workspace.data, pageIndex: page, imagePNG: png,
                                                            rect: CGRect(origin: .zero, size: bounds.size)))
            HapticBus.shared.succeeded()
            dismiss()
        } catch {
            appState.showError(error)
        }
    }
}

struct DrawingCanvas: UIViewRepresentable {
    let canvas: PKCanvasView
    var color: UIColor

    func makeUIView(context: Context) -> PKCanvasView {
        canvas.drawingPolicy = .anyInput
        canvas.backgroundColor = .clear
        canvas.isOpaque = false
        canvas.tool = PKInkingTool(.pen, color: color, width: 3)
        return canvas
    }

    func updateUIView(_ uiView: PKCanvasView, context: Context) {
        uiView.tool = PKInkingTool(.pen, color: color, width: 3)
    }
}

// MARK: Signatures (Keychain)

/// Saved signatures as PNGs in the Keychain (this device only, not synced).
enum SignatureVault {
    private static let service = "com.snapdeft.signatures"
    private static let account = "signatures"

    static func load() -> [Data] {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                    kSecAttrAccount as String: account, kSecReturnData as String: true]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data,
              let list = try? PropertyListDecoder().decode([Data].self, from: data) else { return [] }
        return list
    }

    static func save(_ signatures: [Data]) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                   kSecAttrAccount as String: account]
        SecItemDelete(base as CFDictionary)
        guard !signatures.isEmpty, let data = try? PropertyListEncoder().encode(signatures) else { return }
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
    }
}

struct SavedSignatureSheet: View {
    let workspace: PDFWorkspace
    let page: Int
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @State private var saved: [Data] = SignatureVault.load()
    @State private var canvas = PKCanvasView()
    @State private var keep = true
    @State private var position: SignatureSheet.Position = .bottomRight

    var body: some View {
        NavigationStack {
            Form {
                if !saved.isEmpty {
                    Section("Your signatures") {
                        ForEach(Array(saved.enumerated()), id: \.offset) { index, png in
                            HStack {
                                if let image = UIImage(data: png) {
                                    Image(uiImage: image).resizable().scaledToFit().frame(height: 50)
                                }
                                Spacer()
                                Button("Use") { Task { await place(png) } }.buttonStyle(.glassProminent)
                            }
                            .swipeActions {
                                Button(role: .destructive) {
                                    saved.remove(at: index)
                                    SignatureVault.save(saved)
                                } label: { Label("Delete", systemImage: "trash") }
                            }
                        }
                    }
                }
                Section("Draw a new signature") {
                    SignatureCanvas(canvas: canvas)
                        .frame(height: 170)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: Radius.control))
                    Toggle("Save for next time (on this iPhone)", isOn: $keep)
                    Button("Clear") { canvas.drawing = PKDrawing() }
                }
                Section {
                    Picker("Position", selection: $position) {
                        ForEach(SignatureSheet.Position.allCases) { Text($0.title).tag($0) }
                    }
                } footer: {
                    Text("Signatures are stored in this iPhone's Keychain and never uploaded.")
                }
            }
            .navigationTitle("Sign page \(page + 1)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        let drawing = canvas.drawing
                        guard !drawing.bounds.isEmpty,
                              let png = drawing.image(from: drawing.bounds.insetBy(dx: -8, dy: -8), scale: 3).pngData() else { return }
                        if keep { saved.append(png); SignatureVault.save(saved) }
                        Task { await place(png) }
                    }
                }
            }
        }
    }

    private func place(_ png: Data) async {
        guard let image = UIImage(data: png), let p = workspace.document?.page(at: page) else { return }
        let bounds = p.bounds(for: .mediaBox)
        let width = min(180, bounds.width * 0.35)
        let height = width * image.size.height / max(image.size.width, 1)
        let margin: CGFloat = 36
        let x: CGFloat = switch position {
        case .bottomLeft: margin
        case .bottomCenter: (bounds.width - width) / 2
        case .bottomRight: bounds.width - width - margin
        }
        do {
            workspace.replace(try await PDFProcessing.stamp(pdf: workspace.data, pageIndex: page, imagePNG: png,
                                                            rect: CGRect(x: x, y: bounds.height - height - margin, width: width, height: height)))
            HapticBus.shared.succeeded()
            dismiss()
        } catch {
            appState.showError(error)
        }
    }
}

// MARK: Text box

struct TextBoxSheet: View {
    let workspace: PDFWorkspace
    let page: Int
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var size: Double = 14
    @State private var color: Color = .black
    @State private var x: Double = 0.1
    @State private var y: Double = 0.1

    var body: some View {
        NavigationStack {
            Form {
                TextField("Text", text: $text, axis: .vertical).lineLimit(1...6)
                Stepper("Size \(Int(size)) pt", value: $size, in: 8...48)
                ColorPicker("Colour", selection: $color, supportsOpacity: false)
                Section("Position on page") {
                    LabeledContent("From left") { Slider(value: $x, in: 0...0.9) }
                    LabeledContent("From top") { Slider(value: $y, in: 0...0.95) }
                }
            }
            .navigationTitle("Text box")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") { add(); dismiss() }.disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func add() {
        guard let document = workspace.document, let p = document.page(at: page) else { return }
        let bounds = p.bounds(for: .mediaBox)
        let font = UIFont.systemFont(ofSize: size)
        let measured = (text as NSString).boundingRect(with: CGSize(width: bounds.width * 0.8, height: .greatestFiniteMagnitude),
                                                       options: [.usesLineFragmentOrigin], attributes: [.font: font], context: nil)
        let width = ceil(measured.width) + 8
        let height = ceil(measured.height) + 6
        let rect = CGRect(x: bounds.minX + bounds.width * x, y: bounds.maxY - bounds.height * y - height, width: width, height: height)
        let annotation = PDFAnnotation(bounds: rect, forType: .freeText, withProperties: nil)
        annotation.contents = text
        annotation.font = font
        annotation.fontColor = UIColor(color)
        annotation.color = .clear
        let border = PDFBorder()
        border.lineWidth = 0
        annotation.border = border
        p.addAnnotation(annotation)
        if let data = document.dataRepresentation() { workspace.replace(data) }
        HapticBus.shared.succeeded()
    }
}

extension PDFWorkspace {
    func rotatePage(_ index: Int) {
        guard let document, let page = document.page(at: index) else { return }
        page.rotation = (page.rotation + 90) % 360
        if let data = document.dataRepresentation() { replace(data) }
    }
}
