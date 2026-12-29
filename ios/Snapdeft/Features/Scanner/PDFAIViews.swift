@preconcurrency import PDFKit
import SwiftUI

/// Chat with PDF: text with "[Page N]" markers goes to `/api/v1/ai/pdf-chat`; the answer streams in.
struct PDFChatView: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var messages: [ChatMessage] = []
    @State private var input = ""
    @State private var streaming = false
    @State private var documentText: String?
    @State private var preparing = true
    @State private var streamTask: Task<Void, Never>?

    private let suggestions: [LocalizedStringResource] = ["Summarise this document", "What are the key dates?", "List any amounts or fees"]

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 12) {
                            if preparing {
                                HStack { LensLoader(accent: theme.accentColor, size: 32); Text("Reading your PDF…") }
                            } else if messages.isEmpty {
                                VStack(alignment: .leading, spacing: 10) {
                                    AILabel(title: "Ask anything about this PDF")
                                    Text("Answers cite pages like [Page 2]. Each question uses 1 AI credit, or more for long PDFs.")
                                        .font(.footnote).foregroundStyle(Palette.ink2)
                                    ForEach(Array(suggestions.enumerated()), id: \.offset) { _, s in
                                        Button { ask(String(localized: s)) } label: {
                                            Text(s).font(.subheadline)
                                        }
                                        .buttonStyle(.glass)
                                    }
                                }
                            }
                            ForEach(messages) { message in
                                bubble(message).id(message.id)
                            }
                        }
                        .padding(16)
                    }
                    .onChange(of: messages.last?.content) { _, _ in
                        if let id = messages.last?.id { proxy.scrollTo(id, anchor: .bottom) }
                    }
                }
                HStack(spacing: 10) {
                    TextField("Ask about this PDF", text: $input, axis: .vertical)
                        .lineLimit(1...4)
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 20))
                    Button {
                        if streaming { streamTask?.cancel() } else { ask(input) }
                    } label: {
                        Image(systemName: streaming ? "stop.fill" : "arrow.up")
                            .font(.headline)
                            .frame(width: 40, height: 40)
                            .contentTransition(.symbolEffect(.replace))
                    }
                    .buttonStyle(.glassProminent)
                    .disabled(!streaming && (input.trimmingCharacters(in: .whitespaces).isEmpty || preparing))
                    .accessibilityLabel(streaming ? Text("Stop") : Text("Send"))
                }
                .padding(12)
            }
            .navigationTitle("Chat with PDF")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { streamTask?.cancel(); dismiss() } }
            }
            .task { await prepare() }
        }
    }

    private func bubble(_ message: ChatMessage) -> some View {
        let mine = message.role == "user"
        return HStack {
            if mine { Spacer(minLength: 40) }
            Text(message.content.isEmpty ? "…" : message.content)
                .textSelection(.enabled)
                .padding(12)
                .foregroundStyle(mine ? theme.onAccentColor : Palette.ink)
                .background {
                    if mine {
                        RoundedRectangle(cornerRadius: 18, style: .continuous).fill(theme.gradient)
                    } else {
                        RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Palette.surface)
                    }
                }
            if !mine { Spacer(minLength: 40) }
        }
    }

    private func prepare() async {
        if let cached = workspace.pageTexts {
            documentText = PDFTextAssembler.assemble(pages: cached, maxChars: 180_000)
        } else {
            let pages = (try? await PDFProcessing.pageTexts(pdf: workspace.data, ocrIfNeeded: true,
                                                              languages: ["en-US", "ar-SA"])) ?? []
            workspace.pageTexts = pages
            documentText = PDFTextAssembler.assemble(pages: pages, maxChars: 180_000)
        }
        preparing = false
    }

    private func ask(_ question: String) {
        let trimmed = question.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let documentText, !streaming else { return }
        input = ""
        messages.append(ChatMessage(role: "user", content: trimmed))
        let history = Array(messages.suffix(12))
        messages.append(ChatMessage(role: "assistant", content: ""))
        let index = messages.count - 1
        streaming = true
        streamTask = Task {
            do {
                let body = try JSONEncoder().encode(PDFChatRequest(documentName: workspace.name, documentText: documentText,
                                                                   messages: history))
                let request = try await APIClient.shared.makeRequest("POST", "api/v1/ai/pdf-chat", auth: true, body: body, timeout: 120)
                for try await chunk in APIClient.streamText(request) {
                    if index < messages.count { messages[index].content += chunk }
                }
                await AuthService.shared.reload()
            } catch {
                if index < messages.count, messages[index].content.isEmpty { messages.remove(at: index) }
                appState.showError(error)
            }
            streaming = false
        }
    }
}

/// Auto-fill: reads the PDF's AcroForm widgets, sends field names + local "My details" to
/// `/api/v1/ai/form-fill`, writes values back into the widgets.
struct FormFillView: View {
    let workspace: PDFWorkspace
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @Environment(ProfileStore.self) private var profile
    @State private var fields: [FormFieldDTO] = []
    @State private var values: [String: String] = [:]
    @State private var working = false
    @State private var filled = false

    var body: some View {
        NavigationStack {
            Form {
                if fields.isEmpty {
                    Section {
                        Text("This PDF has no fillable form fields").foregroundStyle(Palette.ink2)
                    }
                } else {
                    Section {
                        if profile.details.asDictionary.isEmpty {
                            NavigationLink { MyDetailsView() } label: {
                                Label("Add My details first", systemImage: "person.text.rectangle")
                            }
                        }
                        Button {
                            Task { await fill() }
                        } label: {
                            HStack { AILabel(title: "Auto-fill these fields"); Spacer(); if working { ProgressView() } }
                        }
                        .disabled(working || profile.details.asDictionary.isEmpty)
                    } footer: {
                        AICreditNote(credits: 1)
                    }
                    Section("Fields") {
                        ForEach(fields, id: \.name) { field in
                            TextField(field.label ?? field.name, text: Binding(get: { values[field.name] ?? "" },
                                                                               set: { values[field.name] = $0 }))
                        }
                    }
                }
            }
            .navigationTitle("Fill form")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Apply") { apply() }.disabled(fields.isEmpty)
                }
            }
            .onAppear(perform: load)
        }
    }

    private func load() {
        guard let document = workspace.document else { return }
        var seen = Set<String>()
        var result: [FormFieldDTO] = []
        var current: [String: String] = [:]
        for index in 0..<document.pageCount {
            guard let page = document.page(at: index) else { continue }
            for annotation in page.annotations where annotation.type == "Widget" {
                guard let name = annotation.fieldName, !seen.contains(name) else { continue }
                seen.insert(name)
                let type: String
                switch annotation.widgetFieldType {
                case .button: type = "checkbox"
                case .choice: type = "choice"
                default: type = "text"
                }
                result.append(FormFieldDTO(name: name, label: (annotation.value(forAnnotationKey: PDFAnnotationKey(rawValue: "/TU")) as? String) ?? name, type: type,
                                           options: annotation.choices))
                current[name] = annotation.widgetStringValue ?? ""
            }
        }
        fields = result
        values = current
    }

    private func fill() async {
        working = true
        defer { working = false }
        do {
            let response = try await APIClient.shared.post(FormFillResponse.self, "api/v1/ai/form-fill",
                                                           body: FormFillRequest(fields: fields, profile: profile.details.asDictionary))
            for (key, value) in response.values {
                if let string = value.stringValue { values[key] = string }
            }
            filled = true
            HapticBus.shared.succeeded()
            await AuthService.shared.reload()
        } catch {
            appState.showError(error)
        }
    }

    private func apply() {
        guard let document = workspace.document else { return }
        for index in 0..<document.pageCount {
            guard let page = document.page(at: index) else { continue }
            for annotation in page.annotations where annotation.type == "Widget" {
                guard let name = annotation.fieldName, let value = values[name] else { continue }
                if annotation.widgetFieldType == .button {
                    let on = ["true", "yes", "1", "on", "x"].contains(value.lowercased())
                    annotation.buttonWidgetState = on ? .onState : .offState
                } else {
                    annotation.widgetStringValue = value
                }
            }
        }
        if let data = document.dataRepresentation() {
            workspace.replace(data)
            appState.showToast(String(localized: "Form filled — check it, then Save"))
        }
        dismiss()
    }
}
