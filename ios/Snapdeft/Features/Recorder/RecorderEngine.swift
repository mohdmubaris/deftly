@preconcurrency import AVFoundation
import Combine
import SwiftUI

/// Voice recorder: AAC .m4a via AVAudioRecorder, metering for the waveform, pause/resume,
/// bookmarks, background recording and a Live Activity (with a Stop button intent).
@Observable
final class RecorderEngine {
    static let shared = RecorderEngine()

    private(set) var isRecording = false
    private(set) var isPaused = false
    private(set) var elapsed: TimeInterval = 0
    private(set) var levels: [Double] = []
    private(set) var bookmarks: [TimeInterval] = []
    private(set) var lastSaved: LibraryItem?

    @ObservationIgnored private var recorder: AVAudioRecorder?
    @ObservationIgnored private var fileURL: URL?
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private var startedAt = Date()
    @ObservationIgnored private var stopObserver: AnyCancellable?
    @ObservationIgnored private var lastActivityPush = Date.distantPast

    private init() {
        stopObserver = NotificationCenter.default.publisher(for: .snapdeftStopRecording)
            .receive(on: RunLoop.main)
            .sink { _ in Task { @MainActor in await RecorderEngine.shared.stop() } }
    }

    /// Max length by plan (DESIGN.md): free 1h, Plus 2h, Pro 4h. On-device recording itself is free.
    var maxDuration: TimeInterval {
        switch PurchaseService.shared.currentPlanID {
        case "pro": 4 * 3600
        case "plus": 2 * 3600
        default: 3600
        }
    }

    func start() async throws {
        guard !isRecording else { return }
        guard await Permissions.requestMicrophone() else {
            throw NSError(domain: "Snapdeft", code: 1, userInfo: [NSLocalizedDescriptionKey:
                String(localized: "Allow microphone access in Settings › Snapdeft to record.")])
        }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothA2DP])
        try session.setActive(true)

        let url = TempFiles.url(named: FileNaming.timestamped("Recording", ext: "m4a"))
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: 44_100,
            AVNumberOfChannelsKey: 1,
            AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
            AVEncoderBitRateKey: 96_000,
        ]
        let recorder = try AVAudioRecorder(url: url, settings: settings)
        recorder.isMeteringEnabled = true
        guard recorder.record() else {
            throw NSError(domain: "Snapdeft", code: 2, userInfo: [NSLocalizedDescriptionKey: String(localized: "Couldn't start recording.")])
        }
        self.recorder = recorder
        fileURL = url
        startedAt = Date()
        elapsed = 0
        levels = []
        bookmarks = []
        isPaused = false
        withAnimation(.bouncy) { isRecording = true }
        HapticBus.shared.recordToggled()
        LiveActivityManager.shared.startRecording(title: String(localized: "Recording"), state: activityState())
        timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { _ in
            Task { @MainActor in RecorderEngine.shared.tick() }
        }
    }

    func togglePause() {
        guard let recorder, isRecording else { return }
        if isPaused {
            recorder.record()
            startedAt = Date().addingTimeInterval(-elapsed)
            isPaused = false
        } else {
            recorder.pause()
            isPaused = true
        }
        HapticBus.shared.recordToggled()
        LiveActivityManager.shared.updateRecording(activityState())
    }

    func addBookmark() {
        guard isRecording else { return }
        bookmarks.append(elapsed)
        HapticBus.shared.captured()
        LiveActivityManager.shared.updateRecording(activityState())
    }

    /// Stops, saves to Snapdeft › Recordings and adds a Library item.
    func stop() async {
        guard isRecording, let recorder, let fileURL else { return }
        recorder.stop()
        timer?.invalidate()
        timer = nil
        self.recorder = nil
        withAnimation(.bouncy) { isRecording = false }
        isPaused = false
        HapticBus.shared.recordToggled()
        LiveActivityManager.shared.endRecording()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        let duration = elapsed
        do {
            let file = try await StorageService.shared.save(fileURL, tool: .recorder, fileName: fileURL.lastPathComponent)
            let item = LibraryStore.shared.addFile(file, tool: .recorder)
            item.durationSeconds = duration
            item.bookmarks = bookmarks
            LibraryStore.shared.save()
            lastSaved = item
            HapticBus.shared.succeeded()
            AppState.shared.showToast(file.savedMessage)
            await LocalNotifier.taskFinished(title: String(localized: "Recording saved"), body: file.savedMessage,
                                             deeplink: SnapdeftTool.recorder.deepLinkURL)
        } catch {
            AppState.shared.showError(error)
        }
    }

    private func tick() {
        guard let recorder, isRecording else { return }
        if !isPaused {
            elapsed = Date().timeIntervalSince(startedAt)
            recorder.updateMeters()
            let power = Double(recorder.averagePower(forChannel: 0)) // -160…0 dB
            let normalised = max(0.04, min(1, (power + 55) / 55))
            levels.append(normalised)
            if levels.count > 120 { levels.removeFirst(levels.count - 120) }
            if elapsed >= maxDuration {
                Task { await stop() }
                return
            }
        }
        if Date().timeIntervalSince(lastActivityPush) > 5 {
            lastActivityPush = Date()
            LiveActivityManager.shared.updateRecording(activityState())
        }
    }

    private func activityState() -> RecordingActivityAttributes.ContentState {
        let recent = Array(levels.suffix(12))
        return RecordingActivityAttributes.ContentState(
            startedAt: Date().addingTimeInterval(-elapsed), isPaused: isPaused, pausedElapsed: elapsed,
            levels: recent, bookmarks: bookmarks.count)
    }
}
