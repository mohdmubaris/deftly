import Foundation

/// Deterministic byte-size formatting (decimal units, like the Files app).
/// 999 → "999 B", 1_234 → "1.2 KB", 15_900_000 → "15.9 MB", 123_400_000 → "123 MB".
nonisolated enum ByteFormat {
    static func string(_ bytes: Int64) -> String {
        if bytes < 0 { return "-" + string(-bytes) }
        if bytes < 1_000 { return "\(bytes) B" }
        let units = ["KB", "MB", "GB", "TB"]
        var value = Double(bytes) / 1_000
        var index = 0
        while value >= 999.95, index < units.count - 1 {
            value /= 1_000
            index += 1
        }
        if value >= 100 {
            return String(format: "%.0f %@", value, units[index])
        }
        return String(format: "%.1f %@", value, units[index])
    }

    /// "Saved 62%" style ratio (0…100), clamped. Returns 0 when nothing was saved.
    static func savedPercent(original: Int64, result: Int64) -> Int {
        guard original > 0, result < original else { return 0 }
        let pct = (Double(original - result) / Double(original)) * 100
        return Int(pct.rounded())
    }

    static func bytes(megabytes: Double) -> Int64 {
        Int64((megabytes * 1_000_000).rounded())
    }
}

/// "0:42", "12:05", "1:02:03".
nonisolated enum TimeFormat {
    static func clock(_ seconds: Double) -> String {
        let total = max(0, Int(seconds.rounded(.down)))
        let h = total / 3600
        let m = (total % 3600) / 60
        let s = total % 60
        if h > 0 {
            return String(format: "%d:%02d:%02d", h, m, s)
        }
        return String(format: "%d:%02d", m, s)
    }
}
