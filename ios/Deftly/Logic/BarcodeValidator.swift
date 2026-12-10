import Foundation

/// GTIN checksum validation for EAN-8, UPC-A (12), EAN-13 and GTIN-14.
nonisolated enum BarcodeValidator {
    /// Check digit for the digits *without* the check digit, or nil for non-digits.
    /// Weights alternate 3,1,3,… starting from the rightmost digit.
    static func checkDigit(for body: String) -> Int? {
        let digits = body.compactMap(\.wholeNumberValue)
        guard digits.count == body.count, !digits.isEmpty else { return nil }
        var sum = 0
        for (offset, digit) in digits.reversed().enumerated() {
            sum += digit * (offset % 2 == 0 ? 3 : 1)
        }
        return (10 - sum % 10) % 10
    }

    static func isValidGTIN(_ code: String) -> Bool {
        let trimmed = code.trimmingCharacters(in: .whitespaces)
        guard [8, 12, 13, 14].contains(trimmed.count),
              trimmed.allSatisfy({ $0.isASCII && $0.isNumber }),
              let last = trimmed.last?.wholeNumberValue,
              let expected = checkDigit(for: String(trimmed.dropLast())) else { return false }
        return expected == last
    }

    static func isValidEAN13(_ code: String) -> Bool { code.count == 13 && isValidGTIN(code) }
    static func isValidEAN8(_ code: String) -> Bool { code.count == 8 && isValidGTIN(code) }
    static func isValidUPCA(_ code: String) -> Bool { code.count == 12 && isValidGTIN(code) }

    /// API format name for a numeric product code.
    static func format(of code: String) -> String? {
        guard isValidGTIN(code) else { return nil }
        switch code.count {
        case 8: return "ean8"
        case 12: return "upca"
        case 13: return "ean13"
        default: return "gtin14"
        }
    }
}
