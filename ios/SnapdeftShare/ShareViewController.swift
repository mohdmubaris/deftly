import UIKit
import UniformTypeIdentifiers

/// "Open in Snapdeft" share extension: copies the shared files into the App Group inbox.
/// The app imports them the next time it becomes active (PDF → PDF Studio, images → Converter,
/// videos → Compressor, others → Quick Look). Nothing leaves the device.
@MainActor
final class ShareViewController: UIViewController {
    private let label = UILabel()
    private let spinner = UIActivityIndicatorView(style: .large)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        label.text = String(localized: "Adding to Snapdeft…")
        label.font = .preferredFont(forTextStyle: .headline)
        label.numberOfLines = 0
        label.textAlignment = .center
        let stack = UIStackView(arrangedSubviews: [spinner, label])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 24),
        ])
        spinner.startAnimating()
        Task { await importItems() }
    }

    private func importItems() async {
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
            .flatMap { $0.attachments ?? [] }
        var count = 0
        if let inbox = SnapdeftShared.shareInboxURL {
            for provider in providers.prefix(30) {
                if await Self.copy(provider, to: inbox) { count += 1 }
            }
        }
        spinner.stopAnimating()
        label.text = count > 0
            ? String(localized: "Added to Snapdeft \nOpen Snapdeft to continue.")
            : String(localized: "Snapdeft couldn't read that item.")
        try? await Task.sleep(for: .seconds(1.4))
        extensionContext?.completeRequest(returningItems: nil)
    }

    private static func copy(_ provider: NSItemProvider, to inbox: URL) async -> Bool {
        let types: [UTType] = [.pdf, .image, .movie, .data]
        guard let type = types.first(where: { provider.hasItemConformingToTypeIdentifier($0.identifier) }) else { return false }
        return await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            _ = provider.loadFileRepresentation(for: type, openInPlace: false) { url, _, _ in
                guard let url else { continuation.resume(returning: false); return }
                let name = "\(Int(Date().timeIntervalSince1970 * 1000))-\(url.lastPathComponent)"
                let destination = inbox.appending(path: name)
                let ok = (try? FileManager.default.copyItem(at: url, to: destination)) != nil
                continuation.resume(returning: ok)
            }
        }
    }
}
