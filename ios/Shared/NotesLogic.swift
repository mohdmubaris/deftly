import Foundation

/// Pure Notes & To-do logic (unit-tested; shared with the widget extension).

nonisolated enum TodoPriority: Int, CaseIterable, Codable, Sendable, Identifiable {
    case none = 0, low = 1, medium = 2, high = 3

    var id: Int { rawValue }

    /// Server values: "low" | "medium" | "high" (anything else → none).
    init(serverValue: String?) {
        switch serverValue?.lowercased() {
        case "high", "urgent": self = .high
        case "medium", "normal": self = .medium
        case "low": self = .low
        default: self = .none
        }
    }

    var title: String {
        switch self {
        case .none: String(localized: "None")
        case .low: String(localized: "Low")
        case .medium: String(localized: "Medium")
        case .high: String(localized: "High")
        }
    }

    var symbol: String {
        switch self {
        case .none: "minus"
        case .low: "exclamationmark"
        case .medium: "exclamationmark.2"
        case .high: "exclamationmark.3"
        }
    }
}

nonisolated struct Subtask: Codable, Sendable, Hashable, Identifiable {
    var id = UUID()
    var title: String
    var done = false
}

/// Pastel note colours (light / dark).
nonisolated enum NoteColor: String, CaseIterable, Codable, Sendable, Identifiable {
    case butter, mint, sky, lavender, peach, rose, paper

    var id: String { rawValue }

    var hex: (light: UInt32, dark: UInt32) {
        switch self {
        case .butter: (0xFFF4D6, 0x3A3220)
        case .mint: (0xDDF5E6, 0x1D3328)
        case .sky: (0xDDEBFF, 0x1B2A40)
        case .lavender: (0xECE6FF, 0x2A2440)
        case .peach: (0xFFE6D8, 0x3A271D)
        case .rose: (0xFFE1E6, 0x3D1F25)
        case .paper: (0xF4F2EE, 0x26262A)
        }
    }
}

/// `POST /api/v1/ai/tasks` request/response.
nonisolated struct TasksRequest: Encodable, Sendable {
    var text: String
    var timeZone: String
    /// ISO-8601 instant.
    var now: String
}

nonisolated struct TaskSuggestion: Codable, Sendable, Hashable, Identifiable {
    var id = UUID()
    var title: String
    var notes: String?
    /// ISO-8601 instant or nil.
    var due: String?
    /// True when only a day was mentioned.
    var allDay: Bool?
    var priority: String?

    nonisolated enum CodingKeys: String, CodingKey { case title, notes, due, allDay, priority }

    init(title: String, notes: String? = nil, due: String? = nil, priority: String? = nil) {
        self.title = title; self.notes = notes; self.due = due; self.priority = priority
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        notes = try c.decodeIfPresent(String.self, forKey: .notes)
        due = try c.decodeIfPresent(String.self, forKey: .due)
        allDay = try c.decodeIfPresent(Bool.self, forKey: .allDay)
        if let p = try? c.decodeIfPresent(String.self, forKey: .priority) { priority = p }
        else if let n = try? c.decodeIfPresent(Int.self, forKey: .priority) { priority = n >= 3 ? "high" : n == 2 ? "medium" : "low" }
        else { priority = nil }
    }
}

nonisolated struct TasksResponse: Decodable, Sendable {
    nonisolated struct Summary: Decodable, Sendable {
        var title: String
        var text: String
    }
    var tasks: [TaskSuggestion]
    var summary: Summary
}

nonisolated enum NotesLogic {
    /// The reminder time for a suggested to-do. A day without a time becomes 09:00.
    static func dueDate(_ task: TaskSuggestion, timeZone: TimeZone = .current) -> Date? {
        guard let date = parseDue(task.due, timeZone: timeZone) else { return nil }
        guard task.allDay == true else { return date }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = timeZone
        return cal.date(bySettingHour: 9, minute: 0, second: 0, of: date)
    }

    /// Parses "2026-12-10", "2026-12-10T15:00", "2026-12-10T15:00:00Z" / with offset.
    /// Date-only values become 09:00 local time.
    static func parseDue(_ value: String?, timeZone: TimeZone = .current) -> Date? {
        guard let value = value?.trimmingCharacters(in: .whitespaces), !value.isEmpty else { return nil }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime]
        if let d = iso.date(from: value) { return d }
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = iso.date(from: value) { return d }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = timeZone
        for format in ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd HH:mm"] {
            f.dateFormat = format
            if let d = f.date(from: value) { return d }
        }
        f.dateFormat = "yyyy-MM-dd"
        if let day = f.date(from: value) {
            var cal = Calendar(identifier: .gregorian)
            cal.timeZone = timeZone
            return cal.date(bySettingHour: 9, minute: 0, second: 0, of: day)
        }
        return nil
    }

    /// Local ISO-8601 "now" with offset, for `/ai/tasks`.
    static func isoNow(_ date: Date = Date(), timeZone: TimeZone = .current) -> String {
        let iso = ISO8601DateFormatter()
        iso.timeZone = timeZone
        iso.formatOptions = [.withInternetDateTime]
        return iso.string(from: date)
    }

    /// "work, Home ,  urgent" → ["work", "home", "urgent"] (lower-cased, unique, ordered).
    static func parseTags(_ text: String) -> [String] {
        var seen = Set<String>()
        return text.split(whereSeparator: { $0 == "," || $0 == "#" || $0 == " " })
            .map { $0.trimmingCharacters(in: .whitespaces).lowercased() }
            .filter { !$0.isEmpty && seen.insert($0).inserted }
    }

    /// Checklist lines in a note body: "- [ ] task" / "- [x] task".
    static func toggleChecklistLine(_ body: String, line index: Int) -> String {
        var lines = body.components(separatedBy: "\n")
        guard lines.indices.contains(index) else { return body }
        let line = lines[index]
        if line.hasPrefix("- [ ]") { lines[index] = "- [x] " + line.dropFirst(6) }
        else if line.hasPrefix("- [x]") || line.hasPrefix("- [X]") { lines[index] = "- [ ] " + line.dropFirst(6) }
        return lines.joined(separator: "\n")
    }

    static func checklistProgress(_ body: String) -> (done: Int, total: Int) {
        var done = 0, total = 0
        for line in body.components(separatedBy: "\n") {
            if line.hasPrefix("- [ ]") { total += 1 }
            if line.hasPrefix("- [x]") || line.hasPrefix("- [X]") { total += 1; done += 1 }
        }
        return (done, total)
    }

    /// Next fire dates of the daily digest at `hour:minute` on `weekdays` (1 = Sunday … 7 = Saturday).
    static func nextDailyReminder(after date: Date, hour: Int, minute: Int, weekdays: Set<Int>,
                                  calendar: Calendar = .current) -> Date? {
        guard !weekdays.isEmpty else { return nil }
        for offset in 0..<8 {
            guard let day = calendar.date(byAdding: .day, value: offset, to: calendar.startOfDay(for: date)),
                  let fire = calendar.date(bySettingHour: hour, minute: minute, second: 0, of: day) else { continue }
            if fire > date, weekdays.contains(calendar.component(.weekday, from: fire)) { return fire }
        }
        return nil
    }

    /// Sort: open first; then overdue/soonest due; then priority (high first); then newest.
    static func sortKey(done: Bool, due: Date?, priority: Int, created: Date) -> (Int, Double, Int, Double) {
        (done ? 1 : 0, due?.timeIntervalSince1970 ?? .greatestFiniteMagnitude, -priority, -created.timeIntervalSince1970)
    }
}

/// Bundled notification tones (generated sine chimes, see scripts/make-tones.py).
nonisolated enum ReminderSound: String, CaseIterable, Sendable, Identifiable {
    case system, chime, bell, pop, rise, ping, marimba, soft
    var id: String { rawValue }
    var fileName: String? { self == .system ? nil : "\(rawValue).caf" }
    var title: String {
        switch self {
        case .system: String(localized: "iPhone default")
        case .chime: String(localized: "Chime")
        case .bell: String(localized: "Bell")
        case .pop: String(localized: "Pop")
        case .rise: String(localized: "Rise")
        case .ping: String(localized: "Ping")
        case .marimba: String(localized: "Marimba")
        case .soft: String(localized: "Soft")
        }
    }
}
