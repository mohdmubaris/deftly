import CoreGraphics
import Foundation

/// Resize presets for the Image Converter.
nonisolated enum ResizePreset: String, CaseIterable, Identifiable, Sendable {
    case original
    case instagramPost
    case instagramStory
    case whatsappDP
    case passport

    var id: String { rawValue }

    /// Target size in pixels (`nil` = keep the original size).
    var pixelSize: (width: Int, height: Int)? {
        switch self {
        case .original: nil
        case .instagramPost: (1080, 1080)
        case .instagramStory: (1080, 1920)
        case .whatsappDP: (640, 640)
        case .passport: (ImageMath.pixels(millimetres: 35, dpi: 300), ImageMath.pixels(millimetres: 45, dpi: 300))
        }
    }

    /// Print resolution to embed (passport photos are printed at 300 dpi).
    var dpi: Double? {
        self == .passport ? 300 : nil
    }

    var title: LocalizedStringResource {
        switch self {
        case .original: "Original size"
        case .instagramPost: "Instagram post"
        case .instagramStory: "Instagram story"
        case .whatsappDP: "WhatsApp profile photo"
        case .passport: "Passport 35×45 mm"
        }
    }

    var detail: String {
        guard let size = pixelSize else { return "" }
        return "\(size.width)×\(size.height)"
    }
}

nonisolated enum ImageMath {
    /// mm → px at a given dpi (1 in = 25.4 mm), rounded to the nearest pixel.
    static func pixels(millimetres: Double, dpi: Double) -> Int {
        Int((millimetres / 25.4 * dpi).rounded())
    }

    /// Centred crop rect (in source pixel coordinates) that fills the target aspect ratio.
    static func aspectFillCrop(sourceWidth: Double, sourceHeight: Double,
                               targetWidth: Double, targetHeight: Double) -> CGRect {
        guard sourceWidth > 0, sourceHeight > 0, targetWidth > 0, targetHeight > 0 else { return .zero }
        let sourceAspect = sourceWidth / sourceHeight
        let targetAspect = targetWidth / targetHeight
        if sourceAspect > targetAspect {
            // Too wide → crop the sides.
            let w = sourceHeight * targetAspect
            return CGRect(x: ((sourceWidth - w) / 2).rounded(), y: 0, width: w.rounded(), height: sourceHeight)
        } else {
            // Too tall → crop top and bottom.
            let h = sourceWidth / targetAspect
            return CGRect(x: 0, y: ((sourceHeight - h) / 2).rounded(), width: sourceWidth, height: h.rounded())
        }
    }

    /// Scales (never up) so the long edge is ≤ `maxLongEdge`.
    static func fitWithin(width: Int, height: Int, maxLongEdge: Int) -> (width: Int, height: Int) {
        let longEdge = max(width, height)
        guard longEdge > maxLongEdge, longEdge > 0 else { return (width, height) }
        let scale = Double(maxLongEdge) / Double(longEdge)
        return (max(1, Int((Double(width) * scale).rounded())), max(1, Int((Double(height) * scale).rounded())))
    }
}
