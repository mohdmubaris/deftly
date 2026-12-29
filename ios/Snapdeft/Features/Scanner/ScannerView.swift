@preconcurrency import PDFKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import VisionKit

/// The PDF being edited. Held on the main actor; heavy work goes through `PDFProcessing` as Data.
@Observable
final class PDFWorkspace {
    var data: Data
    var name: String
    /// Cached per-page text (text layer or OCR).
    var pageTexts: [String]?
    private(set) var version = 0

    init(data: Data, name: String) {
        self.data = data
        self.name = name
    }

    var document: PDFDocument? { PDFDocument(data: data) }
    var pageCount: Int { document?.pageCount ?? 0 }

    func replace(_ newData: Data) {
        data = newData
        pageTexts = nil
        version += 1
    }

    func thumbnails(size: CGSize) -> [UIImage] {
        guard let document else { return [] }
        return (0..<document.pageCount).compactMap { document.page(at: $0)?.thumbnail(of: size, for: .mediaBox) }
    }

    /// Reorders / deletes pages via PDFKit.
    func apply(order: [Int]) {
        guard let source = document else { return }
        let output = PDFDocument()
        for index in order {
            if let page = source.page(at: index)?.copy() as? PDFPage {
                output.insert(page, at: output.pageCount)
            }
        }
        if output.pageCount > 0, let newData = output.dataRepresentation() { replace(newData) }
    }
}

struct ScannerView: View {
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var workspace: PDFWorkspace?
    @State private var showCamera = false
    @State private var showImporter = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var working = false
    @State private var cameraUnavailable = false

    var body: some View {
        Group {
            if let workspace {
                PDFEditorView(workspace: workspace) { self.workspace = nil }
            } else {
                start
            }
        }
        .navigationTitle("Scan & PDF")
        .navigationBarTitleDisplayMode(.inline)
        .fullScreenCover(isPresented: $showCamera) {
            DocumentCameraView { images in
                showCamera = false
                guard !images.isEmpty else { return }
                build(from: images, name: FileNaming.timestamped("Scan", ext: "pdf"))
            } onCancel: {
                showCamera = false
            }
            .ignoresSafeArea()
        }
        .fileImporter(isPresented: $showImporter, allowedContentTypes: [.pdf]) { result in
            if case .success(let url) = result { open(url) }
        }
        .onChange(of: photoItems) { _, items in
            guard !items.isEmpty else { return }
            Task { await importPhotos(items) }
        }
        .task {
            if appState.takePreset(for: .scanner) == "camera" { await openCamera() }
        }
        .overlay { if working { LoadingOverlay(accent: theme.accentColor, message: "Making your PDF…") } }
    }

    private var start: some View {
        ScrollView {
            VStack(spacing: 18) {
                FluentEmoji(asset: SnapdeftTool.scanner.emojiAsset, fallback: SnapdeftTool.scanner.emoji, size: 110)
                    .floating(amplitude: 5, period: 4)
                    .padding(.top, 12)
                Text("Scan documents into a clean PDF").font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                Text("Edge detection and auto-crop happen on your iPhone. Free, no limits")
                    .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                Button {
                    Task { await openCamera() }
                } label: {
                    Label("Scan", systemImage: "doc.viewfinder")
                }
                .buttonStyle(.snapdeftPrimary)
                .breathing(color: theme.accentColor)
                if cameraUnavailable {
                    Text("Document scanning isn't available on this device. Import a PDF or photos instead.")
                        .font(.footnote).foregroundStyle(Palette.warning).multilineTextAlignment(.center)
                }
                HStack(spacing: 12) {
                    Button { showImporter = true } label: { Label("Open PDF", systemImage: "doc") }
                        .buttonStyle(.snapdeftSecondary)
                    PhotosPicker(selection: $photoItems, maxSelectionCount: 30, matching: .images) {
                        Label("Photos → PDF", systemImage: "photo.on.rectangle")
                    }
                    .buttonStyle(.snapdeftSecondary)
                }
                VStack(alignment: .leading, spacing: 10) {
                    featureRow("text.viewfinder", "OCR (English, and Arabic where iOS supports it)", ai: false)
                    featureRow("signature", "Sign, merge, reorder, compress, password-protect", ai: false)
                    featureRow("bubble.left.and.text.bubble.right", "Chat with this PDF", ai: true)
                    featureRow("character.textbox", "Enhanced Arabic/English OCR", ai: true)
                    featureRow("list.bullet.rectangle", "Auto-fill PDF forms from My details", ai: true)
                }
                .padding(16)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            }
            .padding(20)
        }
        .background(ScreenBackground())
    }

    private func featureRow(_ symbol: String, _ text: LocalizedStringKey, ai: Bool) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).foregroundStyle(theme.accentColor).frame(width: 24)
            Text(text).font(.subheadline)
            Spacer(minLength: 0)
            if ai { AIBadge(compact: true) }
        }
    }

    private func openCamera() async {
        guard VNDocumentCameraViewController.isSupported else {
            cameraUnavailable = true
            return
        }
        guard await Permissions.requestCamera() else {
            appState.showToast(String(localized: "Allow camera access in Settings › Snapdeft to scan."), symbol: "camera", isError: true)
            return
        }
        showCamera = true
    }

    private func build(from images: [UIImage], name: String) {
        let datas = images.compactMap { $0.jpegData(compressionQuality: 0.85) }
        working = true
        Task {
            defer { working = false }
            do {
                let pdf = try await PDFProcessing.makePDF(fromImages: datas)
                HapticBus.shared.captured()
                workspace = PDFWorkspace(data: pdf, name: name)
            } catch {
                appState.showError(error)
            }
        }
    }

    private func importPhotos(_ items: [PhotosPickerItem]) async {
        working = true
        defer { working = false; photoItems = [] }
        var datas: [Data] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self) { datas.append(data) }
        }
        do {
            let pdf = try await PDFProcessing.makePDF(fromImages: datas)
            workspace = PDFWorkspace(data: pdf, name: FileNaming.timestamped("Photos", ext: "pdf"))
        } catch {
            appState.showError(error)
        }
    }

    private func open(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else {
            appState.showToast(String(localized: "Couldn't open that PDF."), isError: true)
            return
        }
        if let document = PDFDocument(data: data), document.isLocked {
            appState.showToast(String(localized: "That PDF is password-protected. Unlock it first."), isError: true)
            return
        }
        workspace = PDFWorkspace(data: data, name: url.lastPathComponent)
    }
}

/// VisionKit document camera (edge detection + auto-crop).
struct DocumentCameraView: UIViewControllerRepresentable {
    var onScan: ([UIImage]) -> Void
    var onCancel: () -> Void

    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let controller = VNDocumentCameraViewController()
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ uiViewController: VNDocumentCameraViewController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        let parent: DocumentCameraView
        init(_ parent: DocumentCameraView) { self.parent = parent }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            let images = (0..<scan.pageCount).map { scan.imageOfPage(at: $0) }
            parent.onScan(images)
        }

        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
            parent.onCancel()
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
            parent.onCancel()
        }
    }
}

/// PDFKit viewer.
struct PDFKitView: UIViewRepresentable {
    let data: Data
    var version: Int

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.backgroundColor = .clear
        view.document = PDFDocument(data: data)
        return view
    }

    func updateUIView(_ view: PDFView, context: Context) {
        if context.coordinator.version != version {
            context.coordinator.version = version
            view.document = PDFDocument(data: data)
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(version: version) }

    final class Coordinator {
        var version: Int
        init(version: Int) { self.version = version }
    }
}
