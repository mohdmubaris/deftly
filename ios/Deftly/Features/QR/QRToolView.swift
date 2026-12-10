@preconcurrency import AVFoundation
import Contacts
import ContactsUI
import CoreImage.CIFilterBuiltins
@preconcurrency import NetworkExtension
import PhotosUI
import SwiftData
import SwiftUI
@preconcurrency import Vision
import VisionKit

struct QRToolView: View {
    enum Mode: Hashable { case scan, create, history }
    @State private var mode: Mode = .scan

    var body: some View {
        VStack(spacing: 0) {
            Picker("Mode", selection: $mode) {
                Text("Scan").tag(Mode.scan)
                Text("Create").tag(Mode.create)
                Text("History").tag(Mode.history)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .selectionHaptic(trigger: mode)
            switch mode {
            case .scan: QRScanView()
            case .create: QRGeneratorView()
            case .history: QRHistoryView()
            }
        }
        .background(ScreenBackground())
        .navigationTitle("QR & Barcode")
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: Scan

struct ScanResult: Identifiable, Equatable {
    let id = UUID()
    var raw: String
    var symbology: String
}

struct QRScanView: View {
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var result: ScanResult?
    @State private var cameraAllowed: Bool?
    @State private var photoItem: PhotosPickerItem?
    @State private var scanning = true

    var body: some View {
        ZStack {
            if cameraAllowed == true, DataScannerViewController.isSupported {
                LiveCodeScanner(isScanning: scanning && result == nil) { raw, symbology in
                    guard result == nil else { return }
                    HapticBus.shared.captured()
                    found(raw, symbology)
                }
                .ignoresSafeArea(edges: .bottom)
                viewfinder
            } else if cameraAllowed == false {
                EmptyStateView(symbol: "camera.fill", title: "Camera is off 😅",
                               message: "Allow camera access in Settings to scan codes, or scan from a photo below.")
            } else if cameraAllowed == true {
                EmptyStateView(symbol: "qrcode.viewfinder", title: "Live scanning isn't available",
                               message: "This device can't scan live. Pick a photo with a code instead.")
            } else {
                VStack(spacing: 16) {
                    FluentEmoji(asset: DeftlyTool.qr.emojiAsset, fallback: DeftlyTool.qr.emoji, size: 96)
                    Text("Deftly uses the camera only while you scan. Nothing is uploaded 🔒")
                        .multilineTextAlignment(.center).foregroundStyle(Palette.ink2).padding(.horizontal, 32)
                    Button("Start scanning") { Task { cameraAllowed = await Permissions.requestCamera() } }
                        .buttonStyle(.deftlyPrimary).padding(.horizontal, 40)
                }
            }
            VStack {
                Spacer()
                PhotosPicker(selection: $photoItem, matching: .images) {
                    Label("Scan from photo", systemImage: "photo")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 6)
                }
                .buttonStyle(.glass)
                .padding(.bottom, 24)
            }
        }
        .task {
            let status = AVCaptureDevice.authorizationStatus(for: .video)
            if status == .authorized { cameraAllowed = true } else if status == .denied || status == .restricted { cameraAllowed = false }
        }
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await scanPhoto(item) }
        }
        .sheet(item: $result) { result in
            ScanResultSheet(result: result)
                .presentationDetents([.medium, .large])
        }
    }

    private var viewfinder: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height) * 0.66
            ZStack {
                RoundedRectangle(cornerRadius: 28, style: .continuous)
                    .stroke(.white.opacity(0.9), lineWidth: 3)
                    .frame(width: side, height: side)
                ScanBeam(accent: theme.accentColor)
                    .frame(width: side - 12, height: side - 12)
                    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .position(x: geo.size.width / 2, y: geo.size.height * 0.42)
        }
        .allowsHitTesting(false)
    }

    private func found(_ raw: String, _ symbology: String) {
        let item = LibraryItem(kind: .code, tool: .qr, title: Self.title(for: ScannedPayload.parse(raw)))
        item.payload = raw
        item.symbology = symbology
        _ = LibraryStore.shared.add(item)
        result = ScanResult(raw: raw, symbology: symbology)
    }

    private func scanPhoto(_ item: PhotosPickerItem) async {
        defer { photoItem = nil }
        guard let data = try? await item.loadTransferable(type: Data.self) else { return }
        if let (raw, symbology) = await BarcodeImageReader.read(data) {
            HapticBus.shared.captured()
            found(raw, symbology)
        } else {
            appState.showToast(String(localized: "😅 No code found in that photo."), symbol: "qrcode", isError: true)
        }
    }

    static func title(for payload: ScannedPayload) -> String {
        switch payload {
        case .url(let url): url.host() ?? url.absoluteString
        case .wifi(let wifi): String(localized: "Wi-Fi: \(wifi.ssid)")
        case .contact(_, let name): name
        case .email(let address, _, _): address
        case .phone(let number): number
        case .sms(let number, _): String(localized: "SMS: \(number)")
        case .product(let code): String(localized: "Barcode \(code)")
        case .text(let text): String(text.prefix(40))
        }
    }
}

nonisolated enum BarcodeImageReader {
    @concurrent
    static func read(_ data: Data) async -> (String, String)? {
        guard let image = PDFProcessing.downsampledImage(data, maxPixel: 2400)?.cgImage else { return nil }
        let request = VNDetectBarcodesRequest()
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try? handler.perform([request])
        guard let first = (request.results ?? []).first(where: { $0.payloadStringValue != nil }),
              let payload = first.payloadStringValue else { return nil }
        return (payload, first.symbology.rawValue)
    }
}

/// VisionKit live scanner for QR + common 1D barcodes.
struct LiveCodeScanner: UIViewControllerRepresentable {
    var isScanning: Bool
    var onFound: (String, String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let controller = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: [.qr, .ean13, .ean8, .upce, .code128, .code39, .pdf417, .aztec, .dataMatrix])],
            qualityLevel: .balanced,
            recognizesMultipleItems: false,
            isHighFrameRateTrackingEnabled: false,
            isHighlightingEnabled: true)
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: DataScannerViewController, context: Context) {
        context.coordinator.parent = self
        if isScanning, !controller.isScanning {
            try? controller.startScanning()
        } else if !isScanning, controller.isScanning {
            controller.stopScanning()
        }
    }

    static func dismantleUIViewController(_ controller: DataScannerViewController, coordinator: Coordinator) {
        controller.stopScanning()
    }

    func makeCoordinator() -> Coordinator { Coordinator(parent: self) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        var parent: LiveCodeScanner
        init(parent: LiveCodeScanner) { self.parent = parent }

        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            for item in addedItems {
                if case .barcode(let barcode) = item, let payload = barcode.payloadStringValue {
                    parent.onFound(payload, barcode.observation.symbology.rawValue)
                    return
                }
            }
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) {
            if case .barcode(let barcode) = item, let payload = barcode.payloadStringValue {
                parent.onFound(payload, barcode.observation.symbology.rawValue)
            }
        }
    }
}

// MARK: Result

struct ScanResultSheet: View {
    let result: ScanResult
    @Environment(AppState.self) private var appState
    @Environment(RemoteConfigService.self) private var remote
    @Environment(\.openURL) private var openURL
    @State private var contact: CNMutableContact?
    @State private var lookup: BarcodeLookupResponse?
    @State private var lookingUp = false

    private var payload: ScannedPayload { ScannedPayload.parse(result.raw) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text(result.raw).font(.callout.monospaced()).textSelection(.enabled).lineLimit(8)
                    Button {
                        UIPasteboard.general.string = result.raw
                        appState.showToast(String(localized: "Copied"))
                    } label: { Label("Copy", systemImage: "doc.on.doc") }
                }
                Section { actions }
                if let lookup { lookupSection(lookup) }
            }
            .navigationTitle(QRScanView.title(for: payload))
            .navigationBarTitleDisplayMode(.inline)
            .sheet(isPresented: Binding(get: { contact != nil }, set: { if !$0 { contact = nil } })) {
                if let contact { ContactEditor(contact: contact) }
            }
        }
    }

    @ViewBuilder
    private var actions: some View {
        switch payload {
        case .url(let url):
            Button { openURL(url) } label: { Label("Open link", systemImage: "safari") }
            ShareLink(item: url) { Label("Share link", systemImage: "square.and.arrow.up") }
        case .wifi(let wifi):
            LabeledContent("Network", value: wifi.ssid)
            if !wifi.password.isEmpty {
                Button { UIPasteboard.general.string = wifi.password; appState.showToast(String(localized: "Password copied")) } label: {
                    Label("Copy password", systemImage: "key")
                }
            }
            Button { Task { await join(wifi) } } label: { Label("Join network", systemImage: "wifi") }
        case .contact(let vcard, _):
            Button {
                if let data = vcard.data(using: .utf8),
                   let first = (try? CNContactVCardSerialization.contacts(with: data))?.first {
                    contact = first.mutableCopy() as? CNMutableContact
                }
            } label: { Label("Add to Contacts", systemImage: "person.crop.circle.badge.plus") }
        case .email(let address, let subject, let body):
            Button {
                var components = URLComponents()
                components.scheme = "mailto"
                components.path = address
                components.queryItems = [subject.map { URLQueryItem(name: "subject", value: $0) },
                                         body.map { URLQueryItem(name: "body", value: $0) }].compactMap { $0 }
                if let url = components.url { openURL(url) }
            } label: { Label("Write email", systemImage: "envelope") }
        case .phone(let number):
            Button { if let url = URL(string: "tel:\(number.filter { !$0.isWhitespace })") { openURL(url) } } label: {
                Label("Call \(number)", systemImage: "phone")
            }
        case .sms(let number, _):
            Button { if let url = URL(string: "sms:\(number)") { openURL(url) } } label: {
                Label("Send message", systemImage: "message")
            }
        case .product(let code):
            LabeledContent("Format", value: BarcodeValidator.format(of: code) ?? result.symbology)
            Button { Task { await priceCheck(code) } } label: {
                HStack { AILabel(title: "Price check"); Spacer(); if lookingUp { ProgressView() } }
            }
            .disabled(lookingUp)
        case .text:
            ShareLink(item: result.raw) { Label("Share text", systemImage: "square.and.arrow.up") }
        }
    }

    private func lookupSection(_ lookup: BarcodeLookupResponse) -> some View {
        Section {
            if let product = lookup.product, let name = product.name {
                VStack(alignment: .leading) {
                    Text(name).font(.headline)
                    if let brand = product.brand { Text(brand).font(.subheadline).foregroundStyle(Palette.ink2) }
                }
            }
            ForEach(lookup.offers ?? [], id: \.self) { offer in
                Button {
                    if let link = offer.url, let url = URL(string: link) { openURL(url) }
                } label: {
                    LabeledContent(offer.store, value: offer.price.map { String(format: "%.2f %@", $0, offer.currency ?? "") } ?? "—")
                }
            }
            ForEach(lookup.searchLinks ?? [], id: \.self) { link in
                if let url = URL(string: link.url) {
                    Link(destination: url) { Label("Search \(link.store)", systemImage: "magnifyingglass") }
                }
            }
        } header: {
            AILabel(title: "Prices")
        }
    }

    private func join(_ wifi: WiFiCredentials) async {
        let config: NEHotspotConfiguration = switch wifi.security {
        case WiFiSecurity.none: NEHotspotConfiguration(ssid: wifi.ssid)
        case .wep: NEHotspotConfiguration(ssid: wifi.ssid, passphrase: wifi.password, isWEP: true)
        case .wpa: NEHotspotConfiguration(ssid: wifi.ssid, passphrase: wifi.password, isWEP: false)
        }
        config.hidden = wifi.hidden
        do {
            try await NEHotspotConfigurationManager.shared.apply(config)
            appState.showToast(String(localized: "🎉 Joining \(wifi.ssid)"))
        } catch {
            let nsError = error as NSError
            if nsError.domain == NEHotspotConfigurationErrorDomain,
               nsError.code == NEHotspotConfigurationError.alreadyAssociated.rawValue {
                appState.showToast(String(localized: "You're already on \(wifi.ssid)"))
            } else if nsError.domain == NEHotspotConfigurationErrorDomain,
                      nsError.code == NEHotspotConfigurationError.userDenied.rawValue {
                return
            } else {
                appState.showError(error)
            }
        }
    }

    private func priceCheck(_ code: String) async {
        guard appState.ensureAIAvailable(remote.config.features.priceCheck) else { return }
        lookingUp = true
        defer { lookingUp = false }
        do {
            lookup = try await APIClient.shared.get(BarcodeLookupResponse.self, "api/v1/barcode/lookup",
                                                    query: [URLQueryItem(name: "code", value: code)], auth: true)
        } catch {
            appState.showError(error)
        }
    }
}

struct ContactEditor: UIViewControllerRepresentable {
    let contact: CNMutableContact
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UINavigationController {
        let controller = CNContactViewController(forNewContact: contact)
        controller.contactStore = CNContactStore()
        controller.delegate = context.coordinator
        return UINavigationController(rootViewController: controller)
    }

    func updateUIViewController(_ uiViewController: UINavigationController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(dismiss: { dismiss() }) }

    final class Coordinator: NSObject, CNContactViewControllerDelegate {
        let dismiss: () -> Void
        init(dismiss: @escaping () -> Void) { self.dismiss = dismiss }
        func contactViewController(_ viewController: CNContactViewController, didCompleteWith contact: CNContact?) {
            dismiss()
        }
    }
}

// MARK: Create

struct QRGeneratorView: View {
    enum Kind: String, CaseIterable, Identifiable {
        case url, text, wifi, contact, email, phone
        var id: String { rawValue }
        var title: LocalizedStringKey {
            switch self {
            case .url: "Link"
            case .text: "Text"
            case .wifi: "Wi-Fi"
            case .contact: "Contact"
            case .email: "Email"
            case .phone: "Phone"
            }
        }
    }

    @Environment(AppState.self) private var appState
    @State private var kind: Kind = .url
    @State private var text = ""
    @State private var ssid = ""
    @State private var password = ""
    @State private var security: WiFiSecurity = .wpa
    @State private var name = ""
    @State private var phone = ""
    @State private var email = ""
    @State private var subject = ""
    @State private var foreground: Color = .black
    @State private var background: Color = .white

    private var payload: String {
        switch kind {
        case .url: QRPayloadBuilder.url(text)
        case .text: text
        case .wifi: QRPayloadBuilder.wifi(WiFiCredentials(ssid: ssid, password: password, security: security))
        case .contact: QRPayloadBuilder.vCard(name: name, phone: phone, email: email)
        case .email: QRPayloadBuilder.email(to: email, subject: subject)
        case .phone: QRPayloadBuilder.phone(phone)
        }
    }

    private var isEmpty: Bool {
        switch kind {
        case .url, .text: text.isEmpty
        case .wifi: ssid.isEmpty
        case .contact: name.isEmpty
        case .email: email.isEmpty
        case .phone: phone.isEmpty
        }
    }

    var body: some View {
        Form {
            Section {
                Picker("Type", selection: $kind) {
                    ForEach(Kind.allCases) { Text($0.title).tag($0) }
                }
                switch kind {
                case .url:
                    TextField("https://", text: $text).keyboardType(.URL).textInputAutocapitalization(.never)
                case .text:
                    TextField("Your text", text: $text, axis: .vertical)
                case .wifi:
                    TextField("Network name", text: $ssid).textInputAutocapitalization(.never)
                    SecureField("Password", text: $password)
                    Picker("Security", selection: $security) {
                        Text("WPA/WPA2/WPA3").tag(WiFiSecurity.wpa)
                        Text("WEP").tag(WiFiSecurity.wep)
                        Text("None").tag(WiFiSecurity.none)
                    }
                case .contact:
                    TextField("Name", text: $name)
                    TextField("Phone", text: $phone).keyboardType(.phonePad)
                    TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                case .email:
                    TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                    TextField("Subject", text: $subject)
                case .phone:
                    TextField("Phone", text: $phone).keyboardType(.phonePad)
                }
            }
            Section("Colours") {
                ColorPicker("Code", selection: $foreground, supportsOpacity: false)
                ColorPicker("Background", selection: $background, supportsOpacity: false)
            }
            if !isEmpty, let image = QRRenderer.image(for: payload, foreground: foreground, background: background) {
                Section {
                    Image(uiImage: image)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: 260)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .accessibilityLabel(Text("QR code"))
                    ShareLink(item: Image(uiImage: image), preview: SharePreview("QR code", image: Image(uiImage: image))) {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                    Button { Task { await save(image) } } label: { Label("Save", systemImage: "square.and.arrow.down") }
                }
            }
        }
        .scrollContentBackground(.hidden)
    }

    private func save(_ image: UIImage) async {
        guard let png = image.pngData() else { return }
        do {
            let file = try await StorageService.shared.save(data: png, tool: .qr, fileName: FileNaming.timestamped("QR", ext: "png"))
            let item = LibraryStore.shared.addFile(file, tool: .qr)
            item.payload = payload
            LibraryStore.shared.save()
            HapticBus.shared.succeeded()
            appState.showToast("🎉 " + file.savedMessage)
        } catch {
            appState.showError(error)
        }
    }
}

enum QRRenderer {
    static func image(for string: String, foreground: Color, background: Color, scale: CGFloat = 12) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(string.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        let colored = output.applyingFilter("CIFalseColor", parameters: [
            "inputColor0": CIColor(color: UIColor(foreground)),
            "inputColor1": CIColor(color: UIColor(background)),
        ])
        let scaled = colored.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        let context = CIContext()
        guard let cg = context.createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

// MARK: History

struct QRHistoryView: View {
    @Query(filter: #Predicate<LibraryItem> { $0.kindRaw == "code" }, sort: \LibraryItem.createdAt, order: .reverse)
    private var codes: [LibraryItem]
    @State private var selected: ScanResult?

    var body: some View {
        List {
            if codes.isEmpty {
                EmptyStateView(symbol: "qrcode", title: "No codes yet", message: "Codes you scan show up here, with notes.")
                    .listRowBackground(Color.clear)
            }
            ForEach(codes) { item in
                NavigationLink { LibraryDetailView(item: item) } label: { LibraryRow(item: item) }
                    .swipeActions {
                        Button(role: .destructive) { LibraryStore.shared.delete(item, removeFile: false) } label: {
                            Label("Delete", systemImage: "trash")
                        }
                    }
            }
        }
        .scrollContentBackground(.hidden)
    }
}
