@preconcurrency import AVFoundation
import CoreText
import SwiftData
import SwiftUI
@preconcurrency import Speech

struct RecorderView: View {
    @Environment(RecorderEngine.self) private var recorder
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @Query(filter: #Predicate<LibraryItem> { $0.kindRaw == "audio" }, sort: \LibraryItem.createdAt, order: .reverse)
    private var recordings: [LibraryItem]

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                VStack(spacing: 14) {
                    Text(TimeFormat.clock(recorder.elapsed))
                        .font(.system(size: 54, weight: .semibold, design: .rounded).monospacedDigit())
                        .contentTransition(.numericText())
                        .foregroundStyle(Palette.ink)
                    WaveformBars(levels: recorder.isRecording ? Array(recorder.levels.suffix(48)) : Array(repeating: 0.06, count: 48),
                                 color: theme.accentColor)
                        .frame(height: 64)
                    if recorder.isRecording {
                        HStack(spacing: 6) {
                            RippleDot(color: Palette.danger, size: 8, active: !recorder.isPaused)
                            Text(recorder.isPaused ? "Paused" : "Recording").font(.subheadline.weight(.semibold))
                            if !recorder.bookmarks.isEmpty {
                                Text("· \(recorder.bookmarks.count) bookmarks").font(.subheadline).foregroundStyle(Palette.ink2)
                            }
                        }
                    } else {
                        Text("Records in the background and on the Lock Screen. Free, on your iPhone")
                            .font(.footnote).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))

                HStack(spacing: 28) {
                    if recorder.isRecording {
                        Button { recorder.addBookmark() } label: {
                            Image(systemName: "bookmark.fill").font(.title2).frame(width: 56, height: 56)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel(Text("Add bookmark"))
                    }
                    Button {
                        Task {
                            if recorder.isRecording { await recorder.stop() } else {
                                do { try await recorder.start() } catch { appState.showError(error) }
                            }
                        }
                    } label: {
                        ZStack {
                            Circle().fill(theme.gradient).frame(width: 88, height: 88)
                            Image(systemName: recorder.isRecording ? "stop.fill" : "mic.fill")
                                .font(.system(size: 32, weight: .semibold))
                                .foregroundStyle(.white)
                                .contentTransition(.symbolEffect(.replace))
                        }
                    }
                    .buttonStyle(.plain)
                    .breathing(color: theme.accentColor, active: !recorder.isRecording)
                    .accessibilityLabel(recorder.isRecording ? Text("Stop recording") : Text("Start recording"))
                    if recorder.isRecording {
                        Button { recorder.togglePause() } label: {
                            Image(systemName: recorder.isPaused ? "play.fill" : "pause.fill").font(.title2).frame(width: 56, height: 56)
                                .contentTransition(.symbolEffect(.replace))
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel(recorder.isPaused ? Text("Resume") : Text("Pause"))
                    }
                }

                if !recordings.isEmpty {
                    SectionHeader(title: "Recordings")
                    VStack(spacing: 0) {
                        ForEach(recordings) { item in
                            NavigationLink { RecordingDetailView(item: item) } label: {
                                HStack {
                                    LibraryRow(item: item)
                                    Text(TimeFormat.clock(item.durationSeconds)).font(.caption.monospacedDigit()).foregroundStyle(Palette.ink2)
                                    Image(systemName: "chevron.right").font(.caption).foregroundStyle(Palette.ink2)
                                }
                                .padding(.vertical, 8)
                            }
                            .buttonStyle(.plain)
                            Divider()
                        }
                    }
                    .padding(.horizontal, 16)
                    .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
                }
            }
            .padding(20)
        }
        .background(ScreenBackground())
        .navigationTitle("Voice recorder")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if appState.takePreset(for: .recorder) == "start", !recorder.isRecording {
                do { try await recorder.start() } catch { appState.showError(error) }
            }
        }
    }
}

/// Playback, on-device transcription (free), AI transcription with speakers, summary,
/// action items → Reminders, export .txt / .md / .pdf.
struct RecordingDetailView: View {
    @Bindable var item: LibraryItem
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @Environment(RemoteConfigService.self) private var remote
    @State private var player: AVAudioPlayer?
    @State private var playing = false
    @State private var working: LocalizedStringKey?
    @State private var summary: SummaryResponse?
    @State private var segments: [TranscriptSegment] = []
    @State private var exportURL: URL?

    private var fileURL: URL? { StorageService.shared.url(for: item) }

    var body: some View {
        List {
            Section {
                HStack(spacing: 16) {
                    Button { togglePlay() } label: {
                        Image(systemName: playing ? "pause.circle.fill" : "play.circle.fill")
                            .font(.system(size: 44)).foregroundStyle(theme.gradient)
                            .contentTransition(.symbolEffect(.replace))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(playing ? Text("Pause") : Text("Play"))
                    VStack(alignment: .leading) {
                        TextField("Title", text: $item.title).font(.headline)
                        Text("\(TimeFormat.clock(item.durationSeconds)) · \(ByteFormat.string(item.byteSize))")
                            .font(.caption).foregroundStyle(Palette.ink2)
                    }
                }
                if !item.bookmarks.isEmpty {
                    ScrollView(.horizontal) {
                        HStack {
                            ForEach(item.bookmarks, id: \.self) { time in
                                Button { seek(time) } label: { Label(TimeFormat.clock(time), systemImage: "bookmark.fill") }
                                    .buttonStyle(.glass)
                            }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
            }

            Section {
                Button { Task { await transcribeOnDevice() } } label: {
                    Label("Transcribe on iPhone (free)", systemImage: "text.bubble")
                }
                Button { Task { await transcribeAI() } } label: {
                    HStack { AILabel(title: "Transcribe with speaker names"); Spacer() }
                }
                Button { Task { await summarize() } } label: {
                    HStack { AILabel(title: "Summary & action items"); Spacer() }
                }
                .disabled((item.transcript ?? "").isEmpty)
            } header: {
                Text("Transcript")
            } footer: {
                AICreditNote(credits: max(1, Int((item.durationSeconds / 60).rounded(.up))) * 2)
            }

            if let summaryText = item.summary, !summaryText.isEmpty {
                Section {
                    Text(summaryText).textSelection(.enabled)
                    ForEach(summary?.keyPoints ?? [], id: \.self) { Label($0, systemImage: "circle.fill").font(.callout) }
                    if let actions = summary?.actionItems, !actions.isEmpty {
                        ForEach(actions, id: \.self) { action in
                            Label(action.owner.map { "\(action.task) — \($0)" } ?? action.task, systemImage: "checkmark.circle")
                        }
                        Button { Task { await addReminders(actions) } } label: {
                            Label("Add \(actions.count) to Reminders", systemImage: "list.bullet.rectangle")
                        }
                    }
                } header: { AILabel(title: "Summary") }
            }

            if let transcript = item.transcript, !transcript.isEmpty {
                Section {
                    if segments.isEmpty {
                        Text(transcript).font(.callout).textSelection(.enabled)
                    } else {
                        ForEach(segments, id: \.self) { segment in
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(segment.speaker ?? "") · \(TimeFormat.clock(segment.start))")
                                    .font(.caption.weight(.semibold)).foregroundStyle(theme.accentColor)
                                Text(segment.text).font(.callout).textSelection(.enabled)
                            }
                            .onTapGesture { seek(segment.start) }
                        }
                    }
                }
                Section("Export") {
                    Button { export("txt") } label: { Label("Text (.txt)", systemImage: "doc.plaintext") }
                    Button { export("md") } label: { Label("Markdown (.md)", systemImage: "number") }
                    Button { export("pdf") } label: { Label("PDF", systemImage: "doc.richtext") }
                }
            }
        }
        .navigationTitle(item.title)
        .navigationBarTitleDisplayMode(.inline)
        .overlay { if let working { LoadingOverlay(accent: theme.accentColor, message: working) } }
        .sheet(item: Binding(get: { exportURL.map(IdentifiedURL.init) }, set: { exportURL = $0?.url })) { wrapped in
            ShareSheet(items: [wrapped.url])
        }
        .onDisappear { player?.stop(); LibraryStore.shared.save() }
    }

    // MARK: Playback

    private func togglePlay() {
        if player == nil, let fileURL {
            try? AVAudioSession.sharedInstance().setCategory(.playback)
            try? AVAudioSession.sharedInstance().setActive(true)
            player = try? AVAudioPlayer(contentsOf: fileURL)
        }
        guard let player else { return }
        if player.isPlaying { player.pause(); playing = false } else { player.play(); playing = true }
    }

    private func seek(_ time: TimeInterval) {
        if player == nil { togglePlay() }
        player?.currentTime = time
        if player?.isPlaying == false { player?.play(); playing = true }
    }

    // MARK: Transcription

    private func transcribeOnDevice() async {
        guard let fileURL else { return }
        guard await SpeechAuthorization.request() else {
            appState.showToast(String(localized: "Allow Speech Recognition in Settings › Snapdeft."), isError: true)
            return
        }
        working = "Transcribing on your iPhone…"
        defer { working = nil }
        do {
            let text = try await OnDeviceTranscriber.transcribe(fileURL, locale: Locale.current)
            item.transcript = text
            segments = []
            LibraryStore.shared.save()
            HapticBus.shared.succeeded()
        } catch {
            appState.showError(error)
        }
    }

    private func transcribeAI() async {
        guard appState.ensureAIAvailable(remote.config.features.transcription), let fileURL else { return }
        working = "Transcribing…"
        defer { working = nil }
        do {
            var form = MultipartForm()
            form.addFile(name: "audio", filename: fileURL.lastPathComponent, mimeType: "audio/mp4", data: try Data(contentsOf: fileURL))
            form.addField(name: "durationSec", value: String(Int(item.durationSeconds.rounded(.up))))
            form.addField(name: "diarize", value: "true")
            let response = try await APIClient.shared.postMultipart(TranscriptionResponse.self, "api/v1/ai/transcribe", form: form)
            segments = response.segments ?? []
            item.transcript = segments.isEmpty ? response.text
                : segments.map { "\($0.speaker ?? "Speaker"): \($0.text)" }.joined(separator: "\n")
            LibraryStore.shared.save()
            HapticBus.shared.succeeded()
            await AuthService.shared.reload()
        } catch {
            appState.showError(error)
        }
    }

    private func summarize() async {
        guard appState.ensureAIAvailable(remote.config.features.summaries), let transcript = item.transcript else { return }
        working = "Summarising…"
        defer { working = nil }
        do {
            let response = try await APIClient.shared.post(SummaryResponse.self, "api/v1/ai/summarize",
                                                           body: SummarizeRequest(transcript: transcript, kind: "meeting",
                                                                                  segments: segments.isEmpty ? nil : segments))
            summary = response
            item.summary = response.summary
            if let title = response.title, !title.isEmpty { item.title = title }
            LibraryStore.shared.save()
            HapticBus.shared.succeeded()
            await AuthService.shared.reload()
        } catch {
            appState.showError(error)
        }
    }

    private func addReminders(_ actions: [ActionItem]) async {
        do {
            let count = try await RemindersService.add(actions.map(\.task))
            appState.showToast(String(localized: "Added \(count) to Reminders"))
        } catch {
            appState.showError(error)
        }
    }

    // MARK: Export

    private func export(_ ext: String) {
        let text = TranscriptExport.markdown(title: item.title, date: item.createdAt, summary: item.summary,
                                             actions: summary?.actionItems?.map(\.task) ?? [], transcript: item.transcript ?? "")
        let base = FileNaming.sanitize(item.title.isEmpty ? "Transcript" : item.title)
        let url = TempFiles.url(named: "\(base).\(ext)")
        do {
            switch ext {
            case "md": try text.write(to: url, atomically: true, encoding: .utf8)
            case "txt": try TranscriptExport.plain(fromMarkdown: text).write(to: url, atomically: true, encoding: .utf8)
            default: try TranscriptExport.pdf(text: TranscriptExport.plain(fromMarkdown: text), title: item.title).write(to: url)
            }
            exportURL = url
        } catch {
            appState.showError(error)
        }
    }
}

struct IdentifiedURL: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}

struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

/// On-device `SFSpeechRecognizer` file transcription (free, no AI credits).
nonisolated enum OnDeviceTranscriber {
    nonisolated enum Failure: LocalizedError {
        case unavailable
        var errorDescription: String? {
            String(localized: "On-device transcription isn't available for this language. Try AI transcription.")
        }
    }

    @concurrent
    static func transcribe(_ url: URL, locale: Locale) async throws -> String {
        guard let recognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(), recognizer.isAvailable else {
            throw Failure.unavailable
        }
        let request = SFSpeechURLRecognitionRequest(url: url)
        request.shouldReportPartialResults = false
        request.addsPunctuation = true
        if recognizer.supportsOnDeviceRecognition { request.requiresOnDeviceRecognition = true }
        return try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<String, Error>) in
            let resumed = ResumeOnce()
            recognizer.recognitionTask(with: request) { result, error in
                if let error {
                    if resumed.claim() { continuation.resume(throwing: error) }
                } else if let result, result.isFinal {
                    if resumed.claim() { continuation.resume(returning: result.bestTranscription.formattedString) }
                }
            }
        }
    }
}

nonisolated final class ResumeOnce: @unchecked Sendable {
    private let lock = NSLock()
    private var done = false
    func claim() -> Bool {
        lock.lock(); defer { lock.unlock() }
        if done { return false }
        done = true
        return true
    }
}

nonisolated enum TranscriptExport {
    static func markdown(title: String, date: Date, summary: String?, actions: [String], transcript: String) -> String {
        var out = "# \(title)\n\n_\(date.formatted(date: .long, time: .shortened))_\n\n"
        if let summary, !summary.isEmpty { out += "## Summary\n\n\(summary)\n\n" }
        if !actions.isEmpty { out += "## Action items\n\n" + actions.map { "- [ ] \($0)" }.joined(separator: "\n") + "\n\n" }
        out += "## Transcript\n\n\(transcript)\n"
        return out
    }

    static func plain(fromMarkdown md: String) -> String {
        md.split(separator: "\n", omittingEmptySubsequences: false).map { line -> String in
            var l = String(line)
            while l.hasPrefix("#") { l.removeFirst() }
            if l.hasPrefix("- [ ]") { l = "• " + l.dropFirst(6) }
            if l.hasPrefix("_"), l.hasSuffix("_"), l.count > 1 { l = String(l.dropFirst().dropLast()) }
            return l.trimmingCharacters(in: .whitespaces)
        }.joined(separator: "\n")
    }

    /// A4 PDF with proper pagination via CTFramesetter.
    static func pdf(text: String, title: String) -> Data {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842)
        let inset = page.insetBy(dx: 50, dy: 56)
        let attributed = NSAttributedString(string: text, attributes: [
            .font: CTFontCreateWithName("Helvetica" as CFString, 11, nil),
        ])
        let framesetter = CTFramesetterCreateWithAttributedString(attributed)
        let data = NSMutableData()
        guard let consumer = CGDataConsumer(data: data as CFMutableData) else { return Data() }
        var box = page
        let info = [kCGPDFContextTitle as String: title] as CFDictionary
        guard let context = CGContext(consumer: consumer, mediaBox: &box, info) else { return Data() }
        var start = 0
        let length = attributed.length
        repeat {
            context.beginPage(mediaBox: &box)
            let path = CGPath(rect: inset, transform: nil)
            let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: start, length: 0), path, nil)
            CTFrameDraw(frame, context)
            let visible = CTFrameGetVisibleStringRange(frame)
            context.endPage()
            if visible.length == 0 { break }
            start += visible.length
        } while start < length
        context.closePDF()
        return data as Data
    }
}
