import SwiftUI

struct ToolsView: View {
    @Environment(RemoteConfigService.self) private var remote
    private let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Callout(symbol: "lock.fill",
                        text: "Every tool is free and unlimited on your iPhone. Only features marked AI use AI credits.")
                LazyVGrid(columns: columns, spacing: 24) {
                    ForEach(SnapdeftTool.allCases) { tool in
                        NavigationLink(value: Route.tool(tool)) {
                            ToolCard(tool: tool, badge: remote.config.badge(for: tool), showsSubtitle: true,
                                     disabled: !remote.config.isEnabled(tool), hasAI: tool.hasAIFeatures)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.top, 14)
            }
            .padding(20)
        }
        .background(ScreenBackground())
        .navigationTitle("Tools")
    }
}

/// Routes a tool id to its screen; shows a friendly message when the admin switched it off.
struct ToolScreen: View {
    let tool: SnapdeftTool
    @Environment(RemoteConfigService.self) private var remote

    var body: some View {
        Group {
            if remote.config.isEnabled(tool) {
                switch tool {
                case .scanner: ScannerView()
                case .qr: QRToolView()
                case .background: BackgroundRemoverView()
                case .compressor: CompressorView()
                case .recorder: RecorderView()
                case .converter: ConverterView()
                case .notes: NotesView()
                case .pdfEditor: PDFStudioView()
                }
            } else {
                EmptyStateView(symbol: "pause.circle", title: "Unavailable right now",
                               message: "This tool is switched off for a moment. Please try again later.")
                    .navigationTitle(Text(tool.title))
            }
        }
        .onAppear {
            UserDefaults.standard.set(tool.rawValue, forKey: PrefKey.recentTool)
            Analytics.shared.track(.toolOpen, tool: tool)
        }
    }
}

/// Reusable "what next" bar after a tool produced a file: Share · Save to Files… · Photos.
struct ResultActions: View {
    let url: URL
    var allowPhotos = false
    var isVideo = false
    @Environment(AppState.self) private var appState
    @State private var exportURL: URL?

    var body: some View {
        GlassEffectContainer(spacing: 10) {
            HStack(spacing: 10) {
                ShareLink(item: url) {
                    Label("Share", systemImage: "square.and.arrow.up")
                }
                .buttonStyle(.glass)
                Button {
                    exportURL = url
                } label: {
                    Label("Save to Files…", systemImage: "folder")
                }
                .buttonStyle(.glass)
                if allowPhotos {
                    Button {
                        Task {
                            do {
                                if isVideo { try await PhotoLibrarySaver.saveVideo(at: url) }
                                else { try await PhotoLibrarySaver.saveImage(at: url) }
                                HapticBus.shared.succeeded()
                                appState.showToast(String(localized: "Saved to Photos"))
                            } catch {
                                appState.showError(error)
                            }
                        }
                    } label: {
                        Label("Photos", systemImage: "photo.badge.plus")
                    }
                    .buttonStyle(.glass)
                }
            }
            .labelStyle(.titleAndIcon)
            .font(.subheadline.weight(.semibold))
        }
        .saveToFiles(url: $exportURL) { ok in
            if ok { appState.showToast(String(localized: "Saved to Files")) }
        }
    }
}
