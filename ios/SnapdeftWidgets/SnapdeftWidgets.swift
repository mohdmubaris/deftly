import ActivityKit
import AppIntents
import SwiftData
import SwiftUI
import WidgetKit

@main
struct SnapdeftWidgetsBundle: WidgetBundle {
    var body: some Widget {
        ToolLaunchWidget()
        ToolsGridWidget()
        TodayTodosWidget()
        NotesWidget()
        ScanControl()
        RecordControl()
        QRControl()
        RecordingLiveActivity()
        CompressionLiveActivity()
    }
}

// MARK: - Shared look (design v3: flat, warm neutrals, tool-colour tiles)

enum WidgetTheme {
    static var accent: Color { ThemeSnapshot.load().accentColor }
    static let ink = Color.dynamic(light: 0x1C1A17, dark: 0xEEEAE4)
    static let ink2 = Color.dynamic(light: 0x57524B, dark: 0xA9A39A)
    static let paper = Color.dynamic(light: 0xF7F5F1, dark: 0x141312)
    static let line = Color.dynamic(light: 0xE3E0DB, dark: 0x2C2A28)
}

struct WidgetToolTile: View {
    var tool: SnapdeftTool
    var size: CGFloat = 36

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.26, style: .continuous)
            .fill(Color(hex: tool.tileHex))
            .frame(width: size, height: size)
            .overlay {
                Image(systemName: tool.symbol)
                    .font(.system(size: size * 0.46, weight: .medium))
                    .foregroundStyle(.white)
            }
            .widgetAccentable()
    }
}

// MARK: - Tool quick launch (configurable: any tool)

struct ToolChoiceIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Choose a tool"

    @Parameter(title: "Tool", default: .scanner)
    var tool: SnapdeftToolOption

    init() {}
    init(tool: SnapdeftToolOption) { self.tool = tool }
}

struct ToolEntry: TimelineEntry {
    let date: Date
    let tool: SnapdeftTool
}

struct ToolProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ToolEntry { ToolEntry(date: .now, tool: .scanner) }

    func snapshot(for configuration: ToolChoiceIntent, in context: Context) async -> ToolEntry {
        ToolEntry(date: .now, tool: configuration.tool.tool)
    }

    func timeline(for configuration: ToolChoiceIntent, in context: Context) async -> Timeline<ToolEntry> {
        Timeline(entries: [ToolEntry(date: .now, tool: configuration.tool.tool)], policy: .never)
    }

    func recommendations() -> [AppIntentRecommendation<ToolChoiceIntent>] {
        SnapdeftToolOption.allCases.map {
            AppIntentRecommendation(intent: ToolChoiceIntent(tool: $0), description: $0.tool.title)
        }
    }
}

struct ToolLaunchWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SnapdeftToolLaunch", intent: ToolChoiceIntent.self, provider: ToolProvider()) { entry in
            ToolLaunchView(entry: entry)
                .containerBackground(for: .widget) { WidgetTheme.paper }
                .widgetURL(entry.tool.deepLinkURL)
        }
        .configurationDisplayName("Snapdeft tool")
        .description("Open any Snapdeft tool in one tap.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct ToolLaunchView: View {
    let entry: ToolEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: entry.tool.symbol).font(.title3.weight(.medium))
            }
            .accessibilityLabel(Text(entry.tool.title))
        case .accessoryRectangular:
            HStack(spacing: 6) {
                Image(systemName: entry.tool.symbol).font(.title3)
                VStack(alignment: .leading) {
                    Text(entry.tool.shortTitle).font(.headline)
                    Text("Snapdeft").font(.caption)
                }
            }
        case .accessoryInline:
            Label { Text(entry.tool.shortTitle) } icon: { Image(systemName: entry.tool.symbol) }
        case .systemMedium:
            HStack(spacing: 14) {
                WidgetToolTile(tool: entry.tool, size: 56)
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.tool.title).font(.headline.weight(.semibold)).foregroundStyle(WidgetTheme.ink)
                    Text(entry.tool.subtitle).font(.caption).foregroundStyle(WidgetTheme.ink2).lineLimit(2)
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(alignment: .leading) {
                WidgetToolTile(tool: entry.tool, size: 44)
                Spacer()
                Text(entry.tool.shortTitle).font(.headline.weight(.semibold)).foregroundStyle(WidgetTheme.ink)
                Text("Tap to open").font(.caption2).foregroundStyle(WidgetTheme.ink2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: - All tools grid (+ recents on large)

struct RecentsEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}

struct RecentsProvider: TimelineProvider {
    func placeholder(in context: Context) -> RecentsEntry { RecentsEntry(date: .now, snapshot: .empty) }
    func getSnapshot(in context: Context, completion: @escaping (RecentsEntry) -> Void) {
        completion(RecentsEntry(date: .now, snapshot: WidgetSnapshot.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<RecentsEntry>) -> Void) {
        completion(Timeline(entries: [RecentsEntry(date: .now, snapshot: WidgetSnapshot.load())],
                            policy: .after(.now.addingTimeInterval(3600))))
    }
}

struct ToolsGridWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SnapdeftTools", provider: RecentsProvider()) { entry in
            ToolsGridView(entry: entry)
                .containerBackground(for: .widget) { WidgetTheme.paper }
        }
        .configurationDisplayName("Snapdeft tools")
        .description("All tools, plus your recent files on the large size.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

struct ToolsGridView: View {
    let entry: RecentsEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let tools = Array(SnapdeftTool.allCases.prefix(family == .systemLarge ? 8 : 4))
        VStack(alignment: .leading, spacing: 12) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 10) {
                ForEach(tools) { tool in
                    Link(destination: tool.deepLinkURL) {
                        VStack(spacing: 4) {
                            WidgetToolTile(tool: tool, size: 40)
                            Text(tool.shortTitle).font(.caption2).foregroundStyle(WidgetTheme.ink).lineLimit(1)
                        }
                    }
                }
            }
            if family == .systemLarge {
                Divider().overlay(WidgetTheme.line)
                Text("Recent").font(.caption.weight(.semibold)).foregroundStyle(WidgetTheme.ink2)
                if entry.snapshot.recentTitles.isEmpty {
                    Text("Files you make show up here").font(.caption).foregroundStyle(WidgetTheme.ink2)
                } else {
                    ForEach(entry.snapshot.recentTitles, id: \.self) { title in
                        Link(destination: URL(string: "snapdeft://library")!) {
                            Label(title, systemImage: "doc").font(.caption).foregroundStyle(WidgetTheme.ink).lineLimit(1)
                        }
                    }
                }
                Spacer(minLength: 0)
            }
        }
    }
}

// MARK: - Today's to-dos (interactive)

struct TodoRow: Hashable, Sendable {
    var id: String
    var title: String
    var due: Date?
    var priority: Int
    var done: Bool
}

struct TodosEntry: TimelineEntry {
    let date: Date
    let todos: [TodoRow]
    let openCount: Int
}

struct TodosProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodosEntry {
        TodosEntry(date: .now, todos: [TodoRow(id: "1", title: "Send the report", due: nil, priority: 2, done: false)], openCount: 1)
    }

    func getSnapshot(in context: Context, completion: @escaping (TodosEntry) -> Void) {
        nonisolated(unsafe) let completion = completion
        Task { @MainActor in completion(Self.load()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodosEntry>) -> Void) {
        nonisolated(unsafe) let completion = completion
        Task { @MainActor in
            let tomorrow = Calendar.current.startOfDay(for: Date().addingTimeInterval(86_400))
            completion(Timeline(entries: [Self.load()], policy: .after(tomorrow)))
        }
    }

    @MainActor
    static func load() -> TodosEntry {
        let context = ModelContext(NotesStore.container)
        let todos = NotesStore.todayTodos(in: context, limit: 6)
        let rows = todos.map { TodoRow(id: $0.id.uuidString, title: $0.title, due: $0.due, priority: $0.priorityRaw, done: $0.done) }
        return TodosEntry(date: .now, todos: rows, openCount: rows.count)
    }
}

struct TodayTodosWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SnapdeftTodayTodos", provider: TodosProvider()) { entry in
            TodayTodosView(entry: entry)
                .containerBackground(for: .widget) { WidgetTheme.paper }
                .widgetURL(SnapdeftTool.notes.deepLinkURL)
        }
        .configurationDisplayName("Today's to-dos")
        .description("Tick off to-dos without opening the app.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular])
    }
}

struct TodayTodosView: View {
    let entry: TodosEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Image(systemName: "checklist").font(.caption)
                    Text("\(entry.openCount)").font(.title3.weight(.semibold))
                }
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text("To-dos · \(entry.openCount)").font(.headline)
                ForEach(entry.todos.prefix(2), id: \.id) { Text($0.title).font(.caption).lineLimit(1) }
            }
        default:
            let limit = family == .systemLarge ? 6 : family == .systemMedium ? 3 : 3
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    WidgetToolTile(tool: .notes, size: 22)
                    Text("Today").font(.subheadline.weight(.semibold)).foregroundStyle(WidgetTheme.ink)
                    Spacer()
                    Text("\(entry.openCount)").font(.caption.monospacedDigit()).foregroundStyle(WidgetTheme.ink2)
                }
                if entry.todos.isEmpty {
                    Spacer()
                    Text("All clear").font(.subheadline).foregroundStyle(WidgetTheme.ink2)
                    Spacer()
                } else {
                    ForEach(entry.todos.prefix(limit), id: \.id) { todo in
                        HStack(spacing: 8) {
                            Button(intent: ToggleTodoIntent(todoID: todo.id)) {
                                Image(systemName: todo.done ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(WidgetTheme.accent)
                            }
                            .buttonStyle(.plain)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(todo.title).font(.caption).foregroundStyle(WidgetTheme.ink).lineLimit(1)
                                if family != .systemSmall, let due = todo.due {
                                    Text(due, style: .time).font(.caption2).foregroundStyle(WidgetTheme.ink2)
                                }
                            }
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

// MARK: - Notes

struct NoteRow: Hashable, Sendable {
    var id: String
    var title: String
    var body: String
    var colorLight: UInt32
    var colorDark: UInt32
}

struct NotesEntry: TimelineEntry {
    let date: Date
    let notes: [NoteRow]
}

struct NotesProvider: TimelineProvider {
    func placeholder(in context: Context) -> NotesEntry {
        NotesEntry(date: .now, notes: [NoteRow(id: "1", title: "Groceries", body: "Milk, eggs, coffee", colorLight: 0xFFFFFF, colorDark: 0x1B1A18)])
    }
    func getSnapshot(in context: Context, completion: @escaping (NotesEntry) -> Void) {
        nonisolated(unsafe) let completion = completion
        Task { @MainActor in completion(Self.load()) }
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<NotesEntry>) -> Void) {
        nonisolated(unsafe) let completion = completion
        Task { @MainActor in completion(Timeline(entries: [Self.load()], policy: .after(.now.addingTimeInterval(3600)))) }
    }

    @MainActor
    static func load() -> NotesEntry {
        let context = ModelContext(NotesStore.container)
        let notes = NotesStore.recentNotes(in: context, limit: 3).map {
            NoteRow(id: $0.id.uuidString, title: $0.title, body: $0.body, colorLight: $0.color.hex.light, colorDark: $0.color.hex.dark)
        }
        return NotesEntry(date: .now, notes: notes)
    }
}

struct NotesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SnapdeftNotes", provider: NotesProvider()) { entry in
            NotesWidgetView(entry: entry)
                .containerBackground(for: .widget) { WidgetTheme.paper }
                .widgetURL(SnapdeftTool.notes.deepLinkURL)
        }
        .configurationDisplayName("Notes")
        .description("Your pinned and latest notes.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct NotesWidgetView: View {
    let entry: NotesEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if entry.notes.isEmpty {
            VStack(alignment: .leading) {
                WidgetToolTile(tool: .notes, size: 32)
                Spacer()
                Text("No notes yet").font(.subheadline.weight(.semibold)).foregroundStyle(WidgetTheme.ink)
                Text("Tap to write one").font(.caption).foregroundStyle(WidgetTheme.ink2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(spacing: 8) {
                ForEach(entry.notes.prefix(family == .systemMedium ? 2 : 1), id: \.id) { note in
                    VStack(alignment: .leading, spacing: 4) {
                        if !note.title.isEmpty {
                            Text(note.title).font(.caption.weight(.semibold)).foregroundStyle(WidgetTheme.ink).lineLimit(2)
                        }
                        Text(note.body).font(.caption2).foregroundStyle(WidgetTheme.ink2).lineLimit(6)
                        Spacer(minLength: 0)
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .background(Color.dynamic(light: note.colorLight, dark: note.colorDark),
                                in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
            }
        }
    }
}

// MARK: - Control Center (iOS 18+)

struct ScanControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.snapdeft.control.scan") {
            ControlWidgetButton(action: OpenSnapdeftToolIntent(tool: .scanner, preset: "camera")) {
                Label("Scan document", systemImage: "doc.viewfinder")
            }
        }
        .displayName("Scan document")
    }
}

struct RecordControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.snapdeft.control.record") {
            ControlWidgetButton(action: OpenSnapdeftToolIntent(tool: .recorder, preset: "start")) {
                Label("Record voice", systemImage: "mic.fill")
            }
        }
        .displayName("Record voice")
    }
}

struct QRControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.snapdeft.control.qr") {
            ControlWidgetButton(action: OpenSnapdeftToolIntent(tool: .qr)) {
                Label("Scan QR code", systemImage: "qrcode.viewfinder")
            }
        }
        .displayName("Scan QR code")
    }
}

// MARK: - Live Activities

struct RecordingLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RecordingActivityAttributes.self) { context in
            HStack(spacing: 12) {
                Circle().fill(Color(hex: context.attributes.accentHex)).frame(width: 10, height: 10)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.attributes.title).font(.subheadline.weight(.semibold))
                    elapsed(context.state).font(.title2.monospacedDigit().weight(.semibold))
                }
                Spacer()
                LevelBars(levels: context.state.levels, color: Color(hex: context.attributes.accentHex))
                    .frame(width: 70, height: 28)
                Button(intent: StopRecordingIntent()) {
                    Image(systemName: "stop.fill").padding(10)
                }
                .buttonStyle(.plain)
                .background(Color(hex: context.attributes.accentHex), in: Circle())
                .foregroundStyle(.white)
            }
            .padding(16)
            .activityBackgroundTint(WidgetTheme.paper)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Recording", systemImage: "mic.fill").font(.caption).foregroundStyle(Color(hex: context.attributes.accentHex))
                }
                DynamicIslandExpandedRegion(.trailing) {
                    elapsed(context.state).font(.headline.monospacedDigit())
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack {
                        LevelBars(levels: context.state.levels, color: Color(hex: context.attributes.accentHex)).frame(height: 24)
                        Button(intent: StopRecordingIntent()) { Label("Stop", systemImage: "stop.fill") }
                            .tint(Color(hex: context.attributes.accentHex))
                    }
                }
            } compactLeading: {
                Image(systemName: "mic.fill").foregroundStyle(Color(hex: context.attributes.accentHex))
            } compactTrailing: {
                elapsed(context.state).monospacedDigit().frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "mic.fill").foregroundStyle(Color(hex: context.attributes.accentHex))
            }
        }
    }

    @ViewBuilder
    private func elapsed(_ state: RecordingActivityAttributes.ContentState) -> some View {
        if state.isPaused {
            Text(Duration.seconds(state.pausedElapsed).formatted(.time(pattern: .minuteSecond)))
        } else {
            Text(timerInterval: state.startedAt...Date.distantFuture, countsDown: false)
        }
    }
}

struct LevelBars: View {
    var levels: [Double]
    var color: Color

    var body: some View {
        GeometryReader { geo in
            HStack(alignment: .center, spacing: 2) {
                ForEach(Array(levels.suffix(12).enumerated()), id: \.offset) { _, level in
                    Capsule().fill(color).frame(width: 3, height: max(3, geo.size.height * min(max(level, 0.05), 1)))
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

struct CompressionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CompressionActivityAttributes.self) { context in
            let accent = Color(hex: context.attributes.accentHex)
            HStack(spacing: 14) {
                ring(context.state.progress, accent: accent, done: context.state.isFinished).frame(width: 44, height: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.fileName).font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text("\(ByteFormat.string(context.state.originalBytes)) → \(ByteFormat.string(context.state.resultBytes))")
                        .font(.caption.monospaced())
                    if context.state.itemCount > 1 {
                        Text("\(context.state.itemIndex + 1) of \(context.state.itemCount)").font(.caption2)
                    }
                }
                Spacer()
            }
            .padding(16)
            .activityBackgroundTint(WidgetTheme.paper)
        } dynamicIsland: { context in
            let accent = Color(hex: context.attributes.accentHex)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    ring(context.state.progress, accent: accent, done: context.state.isFinished).frame(width: 36, height: 36)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.fileName).font(.caption.weight(.semibold)).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("\(ByteFormat.string(context.state.originalBytes)) → \(ByteFormat.string(context.state.resultBytes))")
                        .font(.caption.monospaced())
                }
            } compactLeading: {
                ring(context.state.progress, accent: accent, done: context.state.isFinished).frame(width: 18, height: 18)
            } compactTrailing: {
                Text("\(Int(context.state.progress * 100))%").font(.caption.monospacedDigit())
            } minimal: {
                ring(context.state.progress, accent: accent, done: context.state.isFinished).frame(width: 18, height: 18)
            }
        }
    }

    private func ring(_ progress: Double, accent: Color, done: Bool) -> some View {
        ZStack {
            Circle().stroke(accent.opacity(0.2), lineWidth: 3)
            Circle().trim(from: 0, to: done ? 1 : progress).stroke(accent, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if done { Image(systemName: "checkmark").font(.caption2.weight(.semibold)).foregroundStyle(accent) }
        }
    }
}
