@preconcurrency import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

/// Re-encodes a video to H.264/AAC with a target bitrate from `VideoBitratePlanner`.
/// One interleaved, single-threaded read/write loop (no `requestMediaDataWhenReady` callbacks),
/// so it's Swift 6–safe and easy to cancel.
nonisolated enum VideoCompressor {
    nonisolated enum Failure: LocalizedError {
        case noVideoTrack, cannotRead, cannotWrite(String)
        var errorDescription: String? {
            switch self {
            case .noVideoTrack: String(localized: "This file has no video track.")
            case .cannotRead: String(localized: "Couldn't read this video.")
            case .cannotWrite(let reason): String(localized: "Couldn't write the video. \(reason)")
            }
        }
    }

    nonisolated struct Info: Sendable {
        var duration: Double
        var width: Int
        var height: Int
        var hasAudio: Bool
    }

    @concurrent
    static func info(of url: URL) async throws -> Info {
        let asset = AVURLAsset(url: url)
        let duration = try await asset.load(.duration).seconds
        guard let track = try await asset.loadTracks(withMediaType: .video).first else { throw Failure.noVideoTrack }
        let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
        let rect = CGRect(origin: .zero, size: size).applying(transform)
        let hasAudio = !(try await asset.loadTracks(withMediaType: .audio)).isEmpty
        return Info(duration: duration, width: Int(abs(rect.width)), height: Int(abs(rect.height)), hasAudio: hasAudio)
    }

    /// `progress` is called (from a background context) with 0…1.
    @concurrent
    static func compress(_ source: URL, to output: URL, plan: VideoPlan,
                         progress: @escaping @Sendable (Double) -> Void) async throws {
        try? FileManager.default.removeItem(at: output)
        let asset = AVURLAsset(url: source)
        let duration = try await asset.load(.duration).seconds
        guard let videoTrack = try await asset.loadTracks(withMediaType: .video).first else { throw Failure.noVideoTrack }
        let transform = try await videoTrack.load(.preferredTransform)
        var audioTrack: AVAssetTrack?
        if plan.audioBitrate > 0 { audioTrack = try await asset.loadTracks(withMediaType: .audio).first }

        let reader = try AVAssetReader(asset: asset)
        let videoOut = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
        ])
        videoOut.alwaysCopiesSampleData = false
        guard reader.canAdd(videoOut) else { throw Failure.cannotRead }
        reader.add(videoOut)

        var audioOut: AVAssetReaderTrackOutput?
        if let audioTrack {
            let out = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
            out.alwaysCopiesSampleData = false
            if reader.canAdd(out) { reader.add(out); audioOut = out }
        }

        let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true
        // The planner's size is the displayed (rotated) size; encode in the track's natural orientation.
        let rotated = abs(transform.b) == 1 && abs(transform.c) == 1
        let encodeWidth = rotated ? plan.height : plan.width
        let encodeHeight = rotated ? plan.width : plan.height
        let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: encodeWidth,
            AVVideoHeightKey: encodeHeight,
            AVVideoScalingModeKey: AVVideoScalingModeResizeAspect,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: plan.videoBitrate,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
                AVVideoMaxKeyFrameIntervalDurationKey: 2,
            ],
        ])
        videoIn.transform = transform
        videoIn.expectsMediaDataInRealTime = false
        guard writer.canAdd(videoIn) else { throw Failure.cannotWrite("video") }
        writer.add(videoIn)

        var audioIn: AVAssetWriterInput?
        if audioOut != nil {
            let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVNumberOfChannelsKey: 2,
                AVSampleRateKey: 44_100,
                AVEncoderBitRateKey: plan.audioBitrate,
            ])
            input.expectsMediaDataInRealTime = false
            if writer.canAdd(input) { writer.add(input); audioIn = input }
        }

        guard reader.startReading() else { throw reader.error ?? Failure.cannotRead }
        guard writer.startWriting() else { throw writer.error ?? Failure.cannotWrite("start") }
        writer.startSession(atSourceTime: .zero)

        var videoDone = false
        var audioDone = audioIn == nil
        var lastReported = -1.0
        while !videoDone || !audioDone {
            if Task.isCancelled {
                reader.cancelReading()
                writer.cancelWriting()
                try? FileManager.default.removeItem(at: output)
                throw CancellationError()
            }
            var didWork = false
            if !videoDone, videoIn.isReadyForMoreMediaData {
                if let sample = videoOut.copyNextSampleBuffer() {
                    if !videoIn.append(sample) { throw writer.error ?? Failure.cannotWrite("append") }
                    let time = CMSampleBufferGetPresentationTimeStamp(sample).seconds
                    if duration > 0 {
                        let fraction = min(1, max(0, time / duration))
                        if fraction - lastReported >= 0.01 { lastReported = fraction; progress(fraction) }
                    }
                } else {
                    videoIn.markAsFinished()
                    videoDone = true
                }
                didWork = true
            }
            if !audioDone, let audioIn, let audioOut, audioIn.isReadyForMoreMediaData {
                if let sample = audioOut.copyNextSampleBuffer() {
                    if !audioIn.append(sample) { throw writer.error ?? Failure.cannotWrite("audio") }
                } else {
                    audioIn.markAsFinished()
                    audioDone = true
                }
                didWork = true
            }
            if !didWork { try await Task.sleep(for: .milliseconds(5)) }
        }
        if reader.status == .failed { throw reader.error ?? Failure.cannotRead }
        await writer.finishWriting()
        if writer.status != .completed { throw writer.error ?? Failure.cannotWrite("finish") }
        progress(1)
    }
}

/// ImageIO encode/resize/convert. Data in, Data out.
nonisolated enum ImageEngine {
    nonisolated enum Format: String, CaseIterable, Identifiable, Sendable {
        case jpeg, heic, png
        var id: String { rawValue }
        var utType: UTType {
            switch self {
            case .jpeg: .jpeg
            case .heic: .heic
            case .png: .png
            }
        }
        var ext: String {
            switch self {
            case .jpeg: "jpg"
            case .heic: "heic"
            case .png: "png"
            }
        }
        var title: String { rawValue.uppercased() }
        var isLossy: Bool { self != .png }
    }

    nonisolated enum Failure: LocalizedError {
        case unreadable, cannotEncode
        var errorDescription: String? {
            switch self {
            case .unreadable: String(localized: "Couldn't read this image.")
            case .cannotEncode: String(localized: "Couldn't create the image in that format.")
            }
        }
    }

    static func pixelSize(of data: Data) -> (width: Int, height: Int)? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              var w = props[kCGImagePropertyPixelWidth] as? Int,
              var h = props[kCGImagePropertyPixelHeight] as? Int else { return nil }
        if let orientation = props[kCGImagePropertyOrientation] as? UInt32, orientation >= 5 { swap(&w, &h) }
        return (w, h)
    }

    /// Decoded, orientation-corrected image, long edge ≤ maxPixel.
    static func decode(_ data: Data, maxPixel: Int) -> CGImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    }

    /// Encodes without metadata (EXIF/GPS stripped because only the pixels are written)
    /// unless `keepMetadataFrom` is given.
    static func encode(_ image: CGImage, as format: Format, quality: Double, dpi: Double? = nil,
                       keepMetadataFrom original: Data? = nil) -> Data? {
        let output = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(output as CFMutableData, format.utType.identifier as CFString, 1, nil)
        else { return nil }
        var properties: [CFString: Any] = [:]
        if let original, let source = CGImageSourceCreateWithData(original as CFData, nil),
           let meta = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] {
            properties = meta
            properties[kCGImagePropertyOrientation] = 1
            properties.removeValue(forKey: kCGImagePropertyPixelWidth)
            properties.removeValue(forKey: kCGImagePropertyPixelHeight)
        }
        if format.isLossy { properties[kCGImageDestinationLossyCompressionQuality] = quality }
        if let dpi {
            properties[kCGImagePropertyDPIWidth] = dpi
            properties[kCGImagePropertyDPIHeight] = dpi
        }
        CGImageDestinationAddImage(destination, image, properties as CFDictionary)
        guard CGImageDestinationFinalize(destination) else { return nil }
        return output as Data
    }

    /// Compresses to ≤ targetBytes by binary-searching JPEG/HEIC quality, then shrinking.
    @concurrent
    static func compress(_ data: Data, targetBytes: Int64, format: Format = .jpeg) async throws -> Data {
        guard let size = pixelSize(of: data) else { throw Failure.unreadable }
        var maxPixel = max(size.width, size.height)
        var best: Data?
        for _ in 0..<6 {
            guard let image = decode(data, maxPixel: maxPixel) else { throw Failure.unreadable }
            var low = 0.1, high = 0.92
            var found: Data?
            for _ in 0..<7 {
                let mid = (low + high) / 2
                guard let out = encode(image, as: format, quality: mid) else { throw Failure.cannotEncode }
                if Int64(out.count) <= targetBytes { found = out; low = mid } else { high = mid }
                if best == nil || out.count < best!.count { best = out }
            }
            if let found { return found }
            maxPixel = Int(Double(maxPixel) * 0.75)
            if maxPixel < 320 { break }
        }
        guard let best else { throw Failure.cannotEncode }
        return best
    }

    /// Converts/resizes. `targetSize` crops to fill (aspect-fill) when given; else fits `maxLongEdge`.
    @concurrent
    static func convert(_ data: Data, to format: Format, quality: Double, targetSize: (width: Int, height: Int)?,
                        dpi: Double?, maxLongEdge: Int?, stripMetadata: Bool) async throws -> Data {
        guard let size = pixelSize(of: data) else { throw Failure.unreadable }
        let decodeMax: Int
        if let targetSize {
            // Decode just large enough to cover the target after aspect-fill.
            let scale = max(Double(targetSize.width) / Double(size.width), Double(targetSize.height) / Double(size.height))
            decodeMax = min(max(size.width, size.height), Int((Double(max(size.width, size.height)) * scale).rounded(.up)) + 2)
        } else if let maxLongEdge {
            decodeMax = min(maxLongEdge, max(size.width, size.height))
        } else {
            decodeMax = max(size.width, size.height)
        }
        guard var image = decode(data, maxPixel: max(decodeMax, 1)) else { throw Failure.unreadable }
        if let targetSize {
            let crop = ImageMath.aspectFillCrop(sourceWidth: Double(image.width), sourceHeight: Double(image.height),
                                                targetWidth: Double(targetSize.width), targetHeight: Double(targetSize.height))
            if let cropped = image.cropping(to: crop) { image = cropped }
            if let resized = resize(image, width: targetSize.width, height: targetSize.height) { image = resized }
        }
        guard let out = encode(image, as: format, quality: quality, dpi: dpi,
                               keepMetadataFrom: stripMetadata ? nil : data) else { throw Failure.cannotEncode }
        return out
    }

    static func resize(_ image: CGImage, width: Int, height: Int) -> CGImage? {
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                      space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        context.interpolationQuality = .high
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        return context.makeImage()
    }
}
