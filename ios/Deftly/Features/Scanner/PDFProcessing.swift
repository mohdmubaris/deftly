import ImageIO
@preconcurrency import PDFKit
import UIKit
import UniformTypeIdentifiers
@preconcurrency import Vision

/// Heavy PDF work, off the main actor. Inputs/outputs are `Data`/`URL` so nothing non-Sendable
/// crosses actors.
nonisolated enum PDFProcessing {
    nonisolated enum Failure: LocalizedError {
        case unreadable, writeFailed
        var errorDescription: String? {
            switch self {
            case .unreadable: String(localized: "Couldn't read this PDF.")
            case .writeFailed: String(localized: "Couldn't write the PDF.")
            }
        }
    }

    /// Images (JPEG/PNG/HEIC data) → a PDF, one page per image (A4-ish width, aspect kept).
    @concurrent
    static func makePDF(fromImages images: [Data]) async throws -> Data {
        let document = PDFDocument()
        for data in images {
            guard let image = downsampledImage(data, maxPixel: 2400), let page = PDFPage(image: image) else { continue }
            document.insert(page, at: document.pageCount)
        }
        guard document.pageCount > 0, let out = document.dataRepresentation() else { throw Failure.writeFailed }
        return out
    }

    /// On-device OCR (Vision). Returns text per page; pages that already have a text layer use it.
    @concurrent
    static func pageTexts(pdf: Data, ocrIfNeeded: Bool, languages: [String]) async throws -> [String] {
        guard let document = PDFDocument(data: pdf) else { throw Failure.unreadable }
        var texts: [String] = []
        for index in 0..<document.pageCount {
            guard let page = document.page(at: index) else { texts.append(""); continue }
            let existing = (page.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !existing.isEmpty || !ocrIfNeeded {
                texts.append(existing)
                continue
            }
            if let cg = render(page: page, maxPixel: 2200) {
                texts.append(recognizeText(in: cg, languages: languages))
            } else {
                texts.append("")
            }
            if Task.isCancelled { throw CancellationError() }
        }
        return texts
    }

    /// Vision's languages for accurate recognition on this OS version.
    static func supportedOCRLanguages() -> [String] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        return (try? request.supportedRecognitionLanguages()) ?? ["en-US"]
    }

    static func supportsArabicOCR() -> Bool {
        supportedOCRLanguages().contains { $0.lowercased().hasPrefix("ar") }
    }

    static func recognizeText(in image: CGImage, languages: [String]) -> String {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        let supported = Set(supportedOCRLanguages())
        let wanted = languages.filter { supported.contains($0) }
        if !wanted.isEmpty { request.recognitionLanguages = wanted }
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return ""
        }
        let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        return lines.joined(separator: "\n")
    }

    /// JPEG of one page (≤ maxPixel long edge) for `/ai/ocr`.
    @concurrent
    static func pageJPEG(pdf: Data, index: Int, maxPixel: CGFloat = 2000) async -> Data? {
        guard let document = PDFDocument(data: pdf), let page = document.page(at: index),
              let cg = render(page: page, maxPixel: maxPixel) else { return nil }
        return UIImage(cgImage: cg).jpegData(compressionQuality: 0.8)
    }

    /// Compress by re-rendering every page as a JPEG at `scale` (of 144 dpi) and `quality`.
    @concurrent
    static func compress(pdf: Data, maxPixel: CGFloat, quality: CGFloat) async throws -> Data {
        guard let document = PDFDocument(data: pdf) else { throw Failure.unreadable }
        let output = NSMutableData()
        guard let consumer = CGDataConsumer(data: output as CFMutableData) else { throw Failure.writeFailed }
        var mediaBox = CGRect(x: 0, y: 0, width: 612, height: 792)
        guard let context = CGContext(consumer: consumer, mediaBox: &mediaBox, nil) else { throw Failure.writeFailed }
        for index in 0..<document.pageCount {
            guard let page = document.page(at: index) else { continue }
            let bounds = page.bounds(for: .mediaBox)
            var box = CGRect(origin: .zero, size: bounds.size)
            guard let cg = render(page: page, maxPixel: maxPixel),
                  let jpeg = UIImage(cgImage: cg).jpegData(compressionQuality: quality),
                  let provider = CGDataProvider(data: jpeg as CFData),
                  let jpegImage = CGImage(jpegDataProviderSource: provider, decode: nil, shouldInterpolate: true,
                                          intent: .defaultIntent) else { continue }
            context.beginPage(mediaBox: &box)
            context.draw(jpegImage, in: box)
            context.endPage()
            if Task.isCancelled { throw CancellationError() }
        }
        context.closePDF()
        return output as Data
    }

    /// Compresses to fit `targetBytes` (tries progressively smaller renders).
    @concurrent
    static func compress(pdf: Data, targetBytes: Int64) async throws -> Data {
        let steps: [(CGFloat, CGFloat)] = [(2000, 0.7), (1600, 0.6), (1400, 0.5), (1200, 0.42), (1000, 0.35), (800, 0.3)]
        var best = pdf
        for (pixels, quality) in steps {
            let out = try await compress(pdf: pdf, maxPixel: pixels, quality: quality)
            if out.count < best.count { best = out }
            if Int64(out.count) <= targetBytes { return out }
        }
        return best
    }

    /// Draws `signature` (PNG data) onto page `index` at `rect` (in top-left-origin page points),
    /// flattening it into the page so it survives every PDF viewer.
    @concurrent
    static func stamp(pdf: Data, pageIndex: Int, imagePNG: Data, rect: CGRect) async throws -> Data {
        guard let document = PDFDocument(data: pdf), let page = document.page(at: pageIndex),
              let signature = UIImage(data: imagePNG) else { throw Failure.unreadable }
        guard let sigCG = signature.cgImage else { throw Failure.unreadable }
        let bounds = page.bounds(for: .mediaBox)
        let output = NSMutableData()
        guard let consumer = CGDataConsumer(data: output as CFMutableData) else { throw Failure.writeFailed }
        var box = CGRect(origin: .zero, size: bounds.size)
        guard let cg = CGContext(consumer: consumer, mediaBox: &box, nil) else { throw Failure.writeFailed }
        cg.beginPage(mediaBox: &box)
        cg.saveGState()
        cg.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
        page.draw(with: .mediaBox, to: cg)
        cg.restoreGState()
        // `rect` is top-left based; PDF space is bottom-left based.
        let flipped = CGRect(x: rect.minX, y: bounds.height - rect.maxY, width: rect.width, height: rect.height)
        cg.draw(sigCG, in: flipped)
        cg.endPage()
        cg.closePDF()
        let pageData = output as Data
        guard let stamped = PDFDocument(data: pageData)?.page(at: 0) else { throw Failure.writeFailed }
        document.removePage(at: pageIndex)
        document.insert(stamped, at: pageIndex)
        guard let out = document.dataRepresentation() else { throw Failure.writeFailed }
        return out
    }

    /// Writes a password-protected copy (user + owner password).
    @concurrent
    static func protect(pdf: Data, password: String, to url: URL) async throws {
        guard let document = PDFDocument(data: pdf) else { throw Failure.unreadable }
        let options: [PDFDocumentWriteOption: Any] = [.userPasswordOption: password, .ownerPasswordOption: password]
        guard document.write(to: url, withOptions: options) else { throw Failure.writeFailed }
    }

    /// Appends the pages of `other` to `pdf`.
    @concurrent
    static func merge(_ pdf: Data, with other: Data) async throws -> Data {
        guard let document = PDFDocument(data: pdf), let second = PDFDocument(data: other) else { throw Failure.unreadable }
        for index in 0..<second.pageCount {
            if let page = second.page(at: index)?.copy() as? PDFPage {
                document.insert(page, at: document.pageCount)
            }
        }
        guard let out = document.dataRepresentation() else { throw Failure.writeFailed }
        return out
    }

    // MARK: Helpers

    static func render(page: PDFPage, maxPixel: CGFloat) -> CGImage? {
        let bounds = page.bounds(for: .mediaBox)
        guard bounds.width > 0, bounds.height > 0 else { return nil }
        let scale = min(maxPixel / max(bounds.width, bounds.height), 3)
        let size = CGSize(width: (bounds.width * scale).rounded(), height: (bounds.height * scale).rounded())
        let width = Int(size.width), height = Int(size.height)
        guard let cg = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                 space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
                                 bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        cg.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        cg.fill(CGRect(origin: .zero, size: size))
        cg.scaleBy(x: scale, y: scale)
        cg.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
        page.draw(with: .mediaBox, to: cg)
        return cg.makeImage()
    }

    /// Decodes with ImageIO, downsampled and orientation-corrected.
    static func downsampledImage(_ data: Data, maxPixel: Int) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}
