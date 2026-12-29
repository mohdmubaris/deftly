import AppIntents
import Foundation
import SwiftData
import WidgetKit

/// Notes & To-dos live in SwiftData inside the App Group container (so widgets and their
/// interactive intents can read/write), optionally syncing through the user's own iCloud
/// (CloudKit private database). Never Snapdeft's server.
@Model
final class Note {
    var id: UUID = UUID()
    var title: String = ""
    var body: String = ""
    var colorRaw: String = NoteColor.butter.rawValue
    var pinned: Bool = false
    /// Comma-separated, lower-cased.
    var tagsRaw: String = ""
    var createdAt: Date = Date()
    var updatedAt: Date = Date()

    init(title: String = "", body: String = "", color: NoteColor = .butter) {
        self.id = UUID()
        self.title = title
        self.body = body
        self.colorRaw = color.rawValue
        self.createdAt = Date()
        self.updatedAt = Date()
    }

    var color: NoteColor {
        get { NoteColor(rawValue: colorRaw) ?? .butter }
        set { colorRaw = newValue.rawValue }
    }

    var tags: [String] {
        get { tagsRaw.split(separator: ",").map(String.init) }
        set { tagsRaw = newValue.joined(separator: ",") }
    }
}

@Model
final class TodoItem {
    var id: UUID = UUID()
    var title: String = ""
    var notes: String = ""
    var due: Date?
    var priorityRaw: Int = 0
    var done: Bool = false
    var completedAt: Date?
    var subtasksData: Data?
    var createdAt: Date = Date()
    /// Whether a reminder notification is scheduled at `due`.
    var remind: Bool = true

    init(title: String, notes: String = "", due: Date? = nil, priority: TodoPriority = .none) {
        self.id = UUID()
        self.title = title
        self.notes = notes
        self.due = due
        self.priorityRaw = priority.rawValue
        self.createdAt = Date()
    }

    var priority: TodoPriority {
        get { TodoPriority(rawValue: priorityRaw) ?? .none }
        set { priorityRaw = newValue.rawValue }
    }

    var subtasks: [Subtask] {
        get { subtasksData.flatMap { try? JSONDecoder().decode([Subtask].self, from: $0) } ?? [] }
        set { subtasksData = try? JSONEncoder().encode(newValue) }
    }

    var isOverdue: Bool { !done && (due.map { $0 < Date() } ?? false) }
}

nonisolated enum NotesStore {
    static let syncKey = "notes.iCloudSync"

    static var iCloudSyncEnabled: Bool {
        SnapdeftShared.defaults.bool(forKey: syncKey)
    }

    /// One container per process. Widgets/intents use the same configuration as the app.
    static let container: ModelContainer = makeContainer()

    private static func makeContainer() -> ModelContainer {
        let schema = Schema([Note.self, TodoItem.self])
        // SwiftData stops the app when the App Group or iCloud isn't in the app's signature (a build installed
        // by hand), so the place is worked out here: the shared folder, or else the app's own.
        let fm = FileManager.default
        let folder = fm.containerURL(forSecurityApplicationGroupIdentifier: SnapdeftShared.appGroupID)?
            .appending(path: "Library/Application Support", directoryHint: .isDirectory) ?? URL.applicationSupportDirectory
        try? fm.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appending(path: "Notes.store")
        if iCloudSyncEnabled, fm.ubiquityIdentityToken != nil {
            let cloud = ModelConfiguration("Notes", schema: schema, url: file,
                                           cloudKitDatabase: .private(SnapdeftShared.iCloudContainerID))
            if let c = try? ModelContainer(for: schema, configurations: [cloud]) { return c }
        }
        let local = ModelConfiguration("Notes", schema: schema, url: file, cloudKitDatabase: .none)
        if let c = try? ModelContainer(for: schema, configurations: [local]) { return c }
        let memory = ModelConfiguration("Notes", schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .none)
        return try! ModelContainer(for: schema, configurations: [memory])
    }

    @MainActor static func todayTodos(in context: ModelContext, limit: Int = 6) -> [TodoItem] {
        let endOfToday = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: Date())) ?? Date()
        let descriptor = FetchDescriptor<TodoItem>(predicate: #Predicate { !$0.done })
        let open = (try? context.fetch(descriptor)) ?? []
        return open
            .filter { ($0.due ?? .distantPast) < endOfToday || $0.due == nil }
            .sorted { NotesLogic.sortKey(done: $0.done, due: $0.due, priority: $0.priorityRaw, created: $0.createdAt)
                < NotesLogic.sortKey(done: $1.done, due: $1.due, priority: $1.priorityRaw, created: $1.createdAt) }
            .prefix(limit).map { $0 }
    }

    @MainActor static func recentNotes(in context: ModelContext, limit: Int = 3) -> [Note] {
        var descriptor = FetchDescriptor<Note>(sortBy: [SortDescriptor(\.updatedAt, order: .reverse)])
        descriptor.fetchLimit = 12
        let notes = (try? context.fetch(descriptor)) ?? []
        return Array((notes.filter(\.pinned) + notes.filter { !$0.pinned }).prefix(limit))
    }

    static func reloadWidgets() {
        WidgetCenter.shared.reloadTimelines(ofKind: "SnapdeftTodayTodos")
        WidgetCenter.shared.reloadTimelines(ofKind: "SnapdeftNotes")
    }
}

/// Interactive widget button: toggles a to-do (runs in the widget extension process).
struct ToggleTodoIntent: AppIntent {
    static let title: LocalizedStringResource = "Complete to-do"
    static let isDiscoverable: Bool = false

    @Parameter(title: "To-do ID") var todoID: String

    init() {}
    init(todoID: String) { self.todoID = todoID }

    @MainActor
    func perform() async throws -> some IntentResult {
        do {
            let context = ModelContext(NotesStore.container)
            if let uuid = UUID(uuidString: todoID) {
                let descriptor = FetchDescriptor<TodoItem>(predicate: #Predicate { $0.id == uuid })
                if let item = try? context.fetch(descriptor).first {
                    item.done.toggle()
                    item.completedAt = item.done ? Date() : nil
                    try? context.save()
                    // Tell the app to resync reminders next time it runs.
                    SnapdeftShared.defaults.set(true, forKey: "notes.needsReminderSync")
                }
            }
            NotesStore.reloadWidgets()
        }
        return .result()
    }
}
