import ActivityKit
import Foundation

/// Live Activity for an ongoing voice recording.
nonisolated struct RecordingActivityAttributes: ActivityAttributes, Sendable {
    nonisolated struct ContentState: Codable, Hashable, Sendable {
        /// Wall-clock start adjusted for pauses, so `now - startedAt` == elapsed recording time.
        var startedAt: Date
        var isPaused: Bool
        /// Elapsed seconds at the moment of pausing (shown while paused).
        var pausedElapsed: Double
        /// 0…1 normalised recent levels for the waveform-ish bars (≤ 12 values).
        var levels: [Double]
        var bookmarks: Int
    }

    var title: String
    /// Theme accent (hex) at the start, so the activity matches the app.
    var accentHex: UInt32
}

/// Live Activity for compression / export progress (single file or a batch queue).
nonisolated struct CompressionActivityAttributes: ActivityAttributes, Sendable {
    nonisolated struct ContentState: Codable, Hashable, Sendable {
        var fileName: String
        /// 0…1 for the current item.
        var progress: Double
        var originalBytes: Int64
        /// Estimated (while running) or final (when finished) size of the current item.
        var resultBytes: Int64
        var itemIndex: Int
        var itemCount: Int
        var isFinished: Bool
    }

    var title: String
    var accentHex: UInt32
}
