import Foundation

/// The encoding plan for a video that has to fit a target size.
nonisolated struct VideoPlan: Equatable, Sendable {
    /// Video bits per second.
    var videoBitrate: Int
    /// Audio bits per second (AAC).
    var audioBitrate: Int
    /// Output size in pixels (even numbers, never larger than the source).
    var width: Int
    var height: Int
    /// True when the source already fits under the target and can be copied as-is.
    var alreadyFits: Bool

    /// Rough output size estimate for the UI.
    func estimatedBytes(durationSeconds: Double) -> Int64 {
        if durationSeconds <= 0 { return 0 }
        let bits = Double(videoBitrate + audioBitrate) * durationSeconds
        return Int64(bits / 8) + VideoBitratePlanner.containerOverheadBytes
    }
}

/// Computes bitrate + resolution so a video fits under a target size
/// ("Fit under 16 MB (WhatsApp)", "Email 25 MB", custom MB).
nonisolated enum VideoBitratePlanner {
    /// Keep 8 % headroom for muxing overhead and encoder overshoot.
    static let safetyFactor = 0.92
    static let containerOverheadBytes: Int64 = 60_000
    static let minVideoBitrate = 150_000
    static let defaultAudioBitrate = 96_000
    static let lowAudioBitrate = 64_000

    static func plan(durationSeconds: Double,
                     targetBytes: Int64,
                     sourceBytes: Int64,
                     sourceWidth: Int,
                     sourceHeight: Int,
                     hasAudio: Bool = true) -> VideoPlan {
        let w = max(2, sourceWidth), h = max(2, sourceHeight)
        if sourceBytes > 0, sourceBytes <= targetBytes {
            let size = evenSize(width: w, height: h)
            return VideoPlan(videoBitrate: 0, audioBitrate: 0, width: size.width, height: size.height, alreadyFits: true)
        }
        let duration = max(durationSeconds, 0.5)
        let usableBytes = max(Double(targetBytes - containerOverheadBytes), Double(targetBytes) * 0.5)
        let totalBitsPerSecond = usableBytes * 8 * safetyFactor / duration

        var audio = 0
        if hasAudio {
            audio = totalBitsPerSecond < 500_000 ? lowAudioBitrate : defaultAudioBitrate
        }
        let video = max(minVideoBitrate, Int(totalBitsPerSecond) - audio)
        let longEdge = maxLongEdge(forVideoBitrate: video)
        let size = scaledSize(width: w, height: h, maxLongEdge: longEdge)
        return VideoPlan(videoBitrate: video, audioBitrate: audio, width: size.width, height: size.height, alreadyFits: false)
    }

    /// Picks a resolution tier that looks good at the given video bitrate.
    static func maxLongEdge(forVideoBitrate bitrate: Int) -> Int {
        switch bitrate {
        case 4_000_000...: 1920
        case 1_800_000..<4_000_000: 1280
        case 900_000..<1_800_000: 960
        case 500_000..<900_000: 854
        default: 640
        }
    }

    /// Scales down (never up) so the long edge ≤ `maxLongEdge`; both sides even.
    static func scaledSize(width: Int, height: Int, maxLongEdge: Int) -> (width: Int, height: Int) {
        let longEdge = max(width, height)
        guard longEdge > maxLongEdge else { return evenSize(width: width, height: height) }
        let scale = Double(maxLongEdge) / Double(longEdge)
        return evenSize(width: Int((Double(width) * scale).rounded()), height: Int((Double(height) * scale).rounded()))
    }

    static func evenSize(width: Int, height: Int) -> (width: Int, height: Int) {
        func even(_ v: Int) -> Int { max(2, v - (v % 2)) }
        return (even(width), even(height))
    }
}
