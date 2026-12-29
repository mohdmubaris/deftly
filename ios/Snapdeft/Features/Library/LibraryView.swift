import QuickLook
import SwiftData
import SwiftUI

struct LibraryView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \LibraryItem.createdAt, order: .reverse) private var items: [LibraryItem]
    @State private var filter: LibraryFilter = .all
    @State private var search = ""
    @State private var previewURL: URL?

    private var filtered: [LibraryItem] {
        items.filter { item in
            guard filter.matches(item.kind) else { return false }
            guard !search.isEmpty else { return true }
            return item.title.localizedCaseInsensitiveContains(search)
                || item.note.localizedCaseInsensitiveContains(search)
                || (item.payload ?? "").localizedCaseInsensitiveContains(search)
                || (item.transcript ?? "").localizedCaseInsensitiveContains(search)
        }
    }

    var body: some View {
        List {
            Section {
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        ForEach(LibraryFilter.allCases) { f in
                            ChipButton(title: LocalizedStringKey(String(localized: f.title)), symbol: nil, selected: filter == f) {
                                filter = f
                                HapticBus.shared.selectionChanged()
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }
                .scrollIndicators(.hidden)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))
            }

            if filtered.isEmpty {
                EmptyStateView(symbol: "tray", title: items.isEmpty ? "Nothing here yet" : "No matches",
                               message: "Files you create and codes you scan show up here. They stay on your iPhone")
                    .listRowBackground(Color.clear)
            } else {
                ForEach(filtered) { item in
                    NavigationLink {
                        LibraryDetailView(item: item)
                    } label: {
                        LibraryRow(item: item)
                    }
                    .swipeActions(edge: .trailing) {
                        Button(role: .destructive) {
                            LibraryStore.shared.delete(item, removeFile: true)
                        } label: {
                            Label("Delete", systemImage: "trash")
                        }
                    }
                    .contextMenu {
                        if let url = StorageService.shared.url(for: item) {
                            Button { previewURL = url } label: { Label("Quick Look", systemImage: "eye") }
                            ShareLink(item: url) { Label("Share", systemImage: "square.and.arrow.up") }
                        }
                        Button(role: .destructive) {
                            LibraryStore.shared.delete(item, removeFile: true)
                        } label: { Label("Delete", systemImage: "trash") }
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(ScreenBackground())
        .searchable(text: $search, prompt: Text("Search files, codes and notes"))
        .quickLookPreview($previewURL)
        .navigationTitle("Library")
    }
}

struct LibraryRow: View {
    let item: LibraryItem

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Color.dynamic(light: item.tool.pastelHex.light, dark: item.tool.pastelHex.dark))
                Image(systemName: item.kind.symbol).font(.title3).foregroundStyle(Palette.ink)
            }
            .frame(width: 44, height: 44)
            VStack(alignment: .leading, spacing: 3) {
                Text(item.title).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                HStack(spacing: 6) {
                    Text(item.createdAt, format: .relative(presentation: .named))
                    if item.byteSize > 0 { Text("·"); Text(ByteFormat.string(item.byteSize)) }
                    if !item.note.isEmpty { Image(systemName: "note.text") }
                }
                .font(.caption)
                .foregroundStyle(Palette.ink2)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

struct LibraryDetailView: View {
    @Bindable var item: LibraryItem
    @Environment(\.dismiss) private var dismiss
    @State private var previewURL: URL?
    @State private var confirmDelete = false

    var body: some View {
        Form {
            Section {
                TextField("Title", text: $item.title)
                LabeledContent("Created", value: item.createdAt.formatted(date: .abbreviated, time: .shortened))
                if item.byteSize > 0 { LabeledContent("Size", value: ByteFormat.string(item.byteSize)) }
                if item.relativePath != nil {
                    LabeledContent("Saved in", value: "\(item.location.pathPrefix) › \(item.tool.folderName)")
                }
            }
            if let payload = item.payload {
                Section("Content") {
                    Text(payload).textSelection(.enabled)
                    Button { UIPasteboard.general.string = payload } label: { Label("Copy", systemImage: "doc.on.doc") }
                }
            }
            Section("Note") {
                TextField("Add a note", text: $item.note, axis: .vertical)
                    .lineLimit(2...8)
            }
            if let summary = item.summary, !summary.isEmpty {
                Section { Text(summary).textSelection(.enabled) } header: { AILabel(title: "Summary") }
            }
            if let transcript = item.transcript, !transcript.isEmpty {
                Section("Transcript") { Text(transcript).font(.callout).textSelection(.enabled) }
            }
            if let url = StorageService.shared.url(for: item) {
                Section {
                    Button { previewURL = url } label: { Label("Open", systemImage: "eye") }
                    ShareLink(item: url) { Label("Share", systemImage: "square.and.arrow.up") }
                    if item.kind == .audio {
                        NavigationLink { RecordingDetailView(item: item) } label: {
                            Label("Transcribe & summarise", systemImage: "text.bubble")
                        }
                    }
                }
            }
            Section {
                Button("Delete", role: .destructive) { confirmDelete = true }
            }
        }
        .scrollContentBackground(.hidden)
        .background(ScreenBackground())
        .navigationTitle(item.title)
        .navigationBarTitleDisplayMode(.inline)
        .quickLookPreview($previewURL)
        .onDisappear { LibraryStore.shared.save() }
        .confirmationDialog("Delete this item?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                LibraryStore.shared.delete(item, removeFile: true)
                dismiss()
            }
        } message: {
            Text("The file is removed from this iPhone or iCloud Drive. This can't be undone.")
        }
    }
}

struct SearchView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \LibraryItem.createdAt, order: .reverse) private var items: [LibraryItem]
    @State private var query = ""

    private var tools: [SnapdeftTool] {
        guard !query.isEmpty else { return SnapdeftTool.allCases }
        return SnapdeftTool.allCases.filter {
            String(localized: $0.title).localizedCaseInsensitiveContains(query)
                || String(localized: $0.subtitle).localizedCaseInsensitiveContains(query)
        }
    }

    private var matches: [LibraryItem] {
        guard !query.isEmpty else { return [] }
        return items.filter {
            $0.title.localizedCaseInsensitiveContains(query) || $0.note.localizedCaseInsensitiveContains(query)
                || ($0.payload ?? "").localizedCaseInsensitiveContains(query)
        }
    }

    var body: some View {
        List {
            Section("Tools") {
                ForEach(tools) { tool in
                    NavigationLink(value: Route.tool(tool)) {
                        HStack(spacing: 12) {
                            FluentEmoji(asset: tool.emojiAsset, fallback: tool.emoji, size: 32)
                            Text(tool.title)
                            if tool.hasAIFeatures { AIBadge(compact: true) }
                        }
                    }
                }
            }
            if !matches.isEmpty {
                Section("Library") {
                    ForEach(matches) { item in
                        NavigationLink { LibraryDetailView(item: item) } label: { LibraryRow(item: item) }
                    }
                }
            }
        }
        .searchable(text: $query, prompt: Text("Tools, files, codes"))
        .navigationTitle("Search")
    }
}
