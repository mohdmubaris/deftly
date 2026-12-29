@preconcurrency import AVFoundation
import SwiftData
import SwiftUI

/// Notes & To-do tool. Data: SwiftData in the App Group (optionally your iCloud). Never our server.
struct NotesView: View {
    var body: some View {
        NotesRoot()
            .modelContainer(NotesStore.container)
    }
}

private struct NotesRoot: View {
    enum Mode: Hashable { case todos, notes }
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var appState
    @Environment(RemoteConfigService.self) private var remote
    @Environment(ThemeStore.self) private var theme
    @State private var mode: Mode = .todos
    @State private var search = ""
    @State private var editingNote: Note?
    @State private var editingTodo: TodoItem?
    @State private var showVoice = false
    @State private var quickTitle = ""

    var body: some View {
        VStack(spacing: 0) {
            Picker("Mode", selection: $mode) {
                Text("To-dos").tag(Mode.todos)
                Text("Notes").tag(Mode.notes)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .selectionHaptic(trigger: mode)
            switch mode {
            case .todos: TodoListView(search: search, editing: $editingTodo, quickTitle: $quickTitle)
            case .notes: NotesGridView(search: search, editing: $editingNote)
            }
        }
        .background(ScreenBackground())
        .navigationTitle("Notes & To-do")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $search, prompt: Text("Search notes and to-dos"))
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                Button {
                    if appState.ensureAIAvailable(remote.config.features.transcription) { showVoice = true }
                } label: {
                    HStack(spacing: 4) { Image(systemName: "mic.fill"); AIBadge(compact: true) }
                }
                .accessibilityLabel(Text("Voice to-do"))
                Button {
                    if mode == .notes {
                        let note = Note()
                        context.insert(note)
                        editingNote = note
                    } else {
                        let todo = TodoItem(title: "")
                        context.insert(todo)
                        editingTodo = todo
                    }
                } label: { Image(systemName: "plus") }
                .accessibilityLabel(mode == .notes ? Text("New note") : Text("New to-do"))
            }
        }
        .sheet(item: $editingNote, onDismiss: saveAndReload) { NoteEditor(note: $0) }
        .sheet(item: $editingTodo, onDismiss: saveAndReload) { TodoEditor(todo: $0) }
        .sheet(isPresented: $showVoice, onDismiss: saveAndReload) { VoiceTodoSheet() }
        .task {
            if SnapdeftShared.defaults.bool(forKey: "notes.needsReminderSync") { await TodoReminders.resyncAll() }
        }
    }

    private func saveAndReload() {
        // Drop empty drafts.
        if let notes = try? context.fetch(FetchDescriptor<Note>()) {
            for note in notes where note.title.isEmpty && note.body.isEmpty { context.delete(note) }
        }
        if let todos = try? context.fetch(FetchDescriptor<TodoItem>()) {
            for todo in todos where todo.title.trimmingCharacters(in: .whitespaces).isEmpty { context.delete(todo) }
        }
        try? context.save()
        NotesStore.reloadWidgets()
    }
}

// MARK: To-dos

private struct TodoListView: View {
    var search: String
    @Binding var editing: TodoItem?
    @Binding var quickTitle: String
    @Environment(\.modelContext) private var context
    @Environment(ThemeStore.self) private var theme
    @Query(sort: \TodoItem.createdAt, order: .reverse) private var todos: [TodoItem]
    @State private var showDone = false

    private var filtered: [TodoItem] {
        let base = search.isEmpty ? todos : todos.filter {
            $0.title.localizedCaseInsensitiveContains(search) || $0.notes.localizedCaseInsensitiveContains(search)
        }
        return base.sorted {
            NotesLogic.sortKey(done: $0.done, due: $0.due, priority: $0.priorityRaw, created: $0.createdAt)
                < NotesLogic.sortKey(done: $1.done, due: $1.due, priority: $1.priorityRaw, created: $1.createdAt)
        }
    }

    var body: some View {
        List {
            Section {
                HStack {
                    Image(systemName: "plus.circle.fill").foregroundStyle(theme.accentColor)
                    TextField("Add a to-do", text: $quickTitle)
                        .submitLabel(.done)
                        .onSubmit(addQuick)
                }
            }
            let open = filtered.filter { !$0.done }
            let done = filtered.filter(\.done)
            if open.isEmpty && done.isEmpty {
                EmptyStateView(symbol: "checklist", title: "All clear",
                               message: "Add a to-do above, or tap the mic to say a few at once")
                    .listRowBackground(Color.clear)
            }
            if !open.isEmpty {
                Section("To do") {
                    ForEach(open) { todo in row(todo) }
                }
            }
            if !done.isEmpty {
                Section(isExpanded: $showDone) {
                    ForEach(done) { todo in row(todo) }
                } header: {
                    Text("Done (\(done.count))")
                }
            }
        }
        .scrollContentBackground(.hidden)
        .listStyle(.insetGrouped)
    }

    private func row(_ todo: TodoItem) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Button {
                withAnimation(.snappy) {
                    todo.done.toggle()
                    todo.completedAt = todo.done ? Date() : nil
                }
                if todo.done { HapticBus.shared.succeeded(); TodoReminders.cancel(todo) } else { Task { await TodoReminders.schedule(todo) } }
                try? context.save()
                NotesStore.reloadWidgets()
            } label: {
                Image(systemName: todo.done ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(todo.done ? Palette.success : priorityColor(todo.priority))
                    .contentTransition(.symbolEffect(.replace))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(todo.done ? Text("Mark as not done") : Text("Mark as done"))
            VStack(alignment: .leading, spacing: 3) {
                Text(todo.title)
                    .strikethrough(todo.done)
                    .foregroundStyle(todo.done ? Palette.ink2 : Palette.ink)
                HStack(spacing: 8) {
                    if let due = todo.due {
                        Label(due.formatted(date: .abbreviated, time: .shortened), systemImage: "calendar")
                            .foregroundStyle(todo.isOverdue ? Palette.danger : Palette.ink2)
                    }
                    if todo.priority != .none {
                        Label(todo.priority.title, systemImage: todo.priority.symbol).foregroundStyle(priorityColor(todo.priority))
                    }
                    let subtasks = todo.subtasks
                    if !subtasks.isEmpty {
                        Label("\(subtasks.filter(\.done).count)/\(subtasks.count)", systemImage: "list.bullet.indent")
                            .foregroundStyle(Palette.ink2)
                    }
                }
                .font(.caption)
                .labelStyle(.titleAndIcon)
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
        .onTapGesture { editing = todo }
        .swipeActions {
            Button(role: .destructive) {
                TodoReminders.cancel(todo)
                context.delete(todo)
                try? context.save()
                NotesStore.reloadWidgets()
            } label: { Label("Delete", systemImage: "trash") }
        }
    }

    private func priorityColor(_ priority: TodoPriority) -> Color {
        switch priority {
        case .high: Palette.danger
        case .medium: Palette.warning
        case .low: Color(hex: 0x2F80FF)
        case .none: Palette.ink2
        }
    }

    private func addQuick() {
        let title = quickTitle.trimmingCharacters(in: .whitespaces)
        guard !title.isEmpty else { return }
        context.insert(TodoItem(title: title))
        try? context.save()
        quickTitle = ""
        HapticBus.shared.selectionChanged()
        NotesStore.reloadWidgets()
    }
}

struct TodoEditor: View {
    @Bindable var todo: TodoItem
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @State private var hasDue = false
    @State private var dueDate = Date().addingTimeInterval(3600)
    @State private var subtasks: [Subtask] = []
    @State private var newSubtask = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Title", text: $todo.title)
                        .font(.headline)
                    TextField("Notes", text: $todo.notes, axis: .vertical).lineLimit(2...6)
                }
                Section {
                    Toggle("Due date", isOn: $hasDue.animation())
                    if hasDue {
                        DatePicker("Due", selection: $dueDate)
                        Toggle("Remind me", isOn: $todo.remind)
                    }
                    Picker("Priority", selection: Binding(get: { todo.priority }, set: { todo.priority = $0 })) {
                        ForEach(TodoPriority.allCases) { Text($0.title).tag($0) }
                    }
                }
                Section("Subtasks") {
                    ForEach($subtasks) { $sub in
                        HStack {
                            Button { sub.done.toggle() } label: {
                                Image(systemName: sub.done ? "checkmark.circle.fill" : "circle")
                            }
                            .buttonStyle(.plain)
                            TextField("Subtask", text: $sub.title)
                        }
                    }
                    .onDelete { subtasks.remove(atOffsets: $0) }
                    HStack {
                        TextField("Add subtask", text: $newSubtask).onSubmit(addSubtask)
                        Button("Add", action: addSubtask).disabled(newSubtask.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                Section {
                    Button(todo.done ? "Mark as not done" : "Mark as done") {
                        todo.done.toggle()
                        todo.completedAt = todo.done ? Date() : nil
                    }
                    Button("Delete to-do", role: .destructive) {
                        TodoReminders.cancel(todo)
                        context.delete(todo)
                        try? context.save()
                        dismiss()
                    }
                }
            }
            .navigationTitle(todo.title.isEmpty ? String(localized: "New to-do") : todo.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { commit(); dismiss() }
                }
            }
            .onAppear {
                hasDue = todo.due != nil
                if let due = todo.due { dueDate = due }
                subtasks = todo.subtasks
            }
        }
    }

    private func addSubtask() {
        let title = newSubtask.trimmingCharacters(in: .whitespaces)
        guard !title.isEmpty else { return }
        subtasks.append(Subtask(title: title))
        newSubtask = ""
    }

    private func commit() {
        guard !todo.isDeleted else { return }
        todo.due = hasDue ? dueDate : nil
        todo.subtasks = subtasks
        try? context.save()
        Task { await TodoReminders.schedule(todo) }
        NotesStore.reloadWidgets()
    }
}

// MARK: Notes

private struct NotesGridView: View {
    var search: String
    @Binding var editing: Note?
    @Query(sort: \Note.updatedAt, order: .reverse) private var notes: [Note]
    @State private var tag: String?
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    private var allTags: [String] {
        Array(Set(notes.flatMap(\.tags))).sorted()
    }

    private var filtered: [Note] {
        let base = notes.filter { note in
            (tag == nil || note.tags.contains(tag!)) &&
            (search.isEmpty || note.title.localizedCaseInsensitiveContains(search) || note.body.localizedCaseInsensitiveContains(search)
             || note.tagsRaw.localizedCaseInsensitiveContains(search))
        }
        return base.filter(\.pinned) + base.filter { !$0.pinned }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !allTags.isEmpty {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ChipButton(title: "All", symbol: nil, selected: tag == nil) { tag = nil }
                            ForEach(allTags, id: \.self) { t in
                                ChipButton(title: LocalizedStringKey("#\(t)"), symbol: nil, selected: tag == t) { tag = t }
                            }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
                if filtered.isEmpty {
                    EmptyStateView(symbol: "note.text", title: "No notes yet",
                                   message: "Tap + to write one. Notes stay on your iPhone (or your iCloud)")
                }
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(filtered) { note in
                        Button { editing = note } label: { NoteCard(note: note) }
                            .buttonStyle(.plain)
                    }
                }
            }
            .padding(16)
        }
    }
}

private struct NoteCard: View {
    let note: Note

    var body: some View {
        let progress = NotesLogic.checklistProgress(note.body)
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                if !note.title.isEmpty { Text(note.title).font(.headline).lineLimit(2) }
                Spacer(minLength: 0)
                if note.pinned { Image(systemName: "pin.fill").font(.caption) }
            }
            Text(note.body).font(.subheadline).lineLimit(6).foregroundStyle(Palette.ink.opacity(0.8))
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                if progress.total > 0 {
                    Label("\(progress.done)/\(progress.total)", systemImage: "checklist").font(.caption2.weight(.semibold))
                }
                ForEach(note.tags.prefix(2), id: \.self) { Text("#\($0)").font(.caption2.weight(.semibold)) }
            }
            .foregroundStyle(Palette.ink2)
        }
        .foregroundStyle(Palette.ink)
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 130, alignment: .topLeading)
        .background(Color.dynamic(light: note.color.hex.light, dark: note.color.hex.dark),
                    in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct NoteEditor: View {
    @Bindable var note: Note
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @State private var tagsText = ""
    @State private var confirmDelete = false

    private var checklistLines: [(index: Int, text: String, done: Bool)] {
        note.body.components(separatedBy: "\n").enumerated().compactMap { index, line in
            if line.hasPrefix("- [ ]") { return (index, String(line.dropFirst(6)), false) }
            if line.hasPrefix("- [x]") || line.hasPrefix("- [X]") { return (index, String(line.dropFirst(6)), true) }
            return nil
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    TextField("Title", text: $note.title).font(.title2.weight(.semibold))
                    TextEditor(text: $note.body)
                        .frame(minHeight: 220)
                        .scrollContentBackground(.hidden)
                    if !checklistLines.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Checklist").font(.headline)
                            ForEach(checklistLines, id: \.index) { item in
                                Button {
                                    note.body = NotesLogic.toggleChecklistLine(note.body, line: item.index)
                                    HapticBus.shared.selectionChanged()
                                } label: {
                                    Label(item.text, systemImage: item.done ? "checkmark.square.fill" : "square")
                                        .strikethrough(item.done)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    TextField("Tags (comma separated)", text: $tagsText)
                        .textInputAutocapitalization(.never)
                        .textFieldStyle(.roundedBorder)
                    HStack(spacing: 10) {
                        ForEach(NoteColor.allCases) { color in
                            Circle()
                                .fill(Color.dynamic(light: color.hex.light, dark: color.hex.dark))
                                .frame(width: 30, height: 30)
                                .overlay(Circle().stroke(note.color == color ? Palette.ink : Palette.line, lineWidth: note.color == color ? 2 : 1))
                                .onTapGesture { note.color = color }
                                .accessibilityLabel(Text(color.rawValue.capitalized))
                                .accessibilityAddTraits(.isButton)
                        }
                    }
                }
                .padding(20)
            }
            .background(Color.dynamic(light: note.color.hex.light, dark: note.color.hex.dark).ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button { note.pinned.toggle() } label: { Image(systemName: note.pinned ? "pin.fill" : "pin") }
                        .accessibilityLabel(note.pinned ? Text("Unpin") : Text("Pin"))
                    Button {
                        note.body += (note.body.isEmpty || note.body.hasSuffix("\n") ? "" : "\n") + "- [ ] "
                    } label: { Image(systemName: "checklist") }
                    .accessibilityLabel(Text("Add checklist item"))
                    ShareLink(item: "\(note.title)\n\n\(note.body)") { Image(systemName: "square.and.arrow.up") }
                    Button(role: .destructive) { confirmDelete = true } label: { Image(systemName: "trash") }
                        .accessibilityLabel(Text("Delete note"))
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { commit(); dismiss() }
                }
            }
            .confirmationDialog("Delete this note?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    context.delete(note)
                    try? context.save()
                    dismiss()
                }
            }
            .onAppear { tagsText = note.tags.joined(separator: ",") }
        }
    }

    private func commit() {
        guard !note.isDeleted else { return }
        note.tags = NotesLogic.parseTags(tagsText)
        note.updatedAt = Date()
        try? context.save()
    }
}

// MARK: Voice → to-do

/// Record → `/ai/transcribe` → `/ai/tasks` → review → save. 1 AI credit.
struct VoiceTodoSheet: View {
    enum Phase { case idle, recording, working, review }
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme
    @State private var phase: Phase = .idle
    @State private var recorder: AVAudioRecorder?
    @State private var startedAt = Date()
    @State private var suggestions: [TaskSuggestion] = []
    @State private var selected: Set<UUID> = []
    @State private var summary: String?
    @State private var transcript = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                switch phase {
                case .idle, .recording:
                    Spacer()
                    AILabel(title: "Say your to-dos")
                    Text("For example: \"Call the bank tomorrow at 10, buy milk, and send the report by Friday — that one's urgent.\"")
                        .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center).padding(.horizontal)
                    if phase == .recording {
                        TimelineView(.periodic(from: .now, by: 0.5)) { context in
                            Text(TimeFormat.clock(context.date.timeIntervalSince(startedAt)))
                                .font(.title.monospacedDigit().weight(.semibold))
                        }
                    }
                    Button {
                        if phase == .recording { Task { await finish() } } else { Task { await start() } }
                    } label: {
                        ZStack {
                            Circle().fill(theme.gradient).frame(width: 96, height: 96)
                            Image(systemName: phase == .recording ? "stop.fill" : "mic.fill")
                                .font(.system(size: 34, weight: .semibold)).foregroundStyle(.white)
                                .contentTransition(.symbolEffect(.replace))
                        }
                    }
                    .buttonStyle(.plain)
                    .breathing(color: theme.accentColor, active: phase == .recording)
                    .accessibilityLabel(phase == .recording ? Text("Stop") : Text("Record"))
                    AICreditNote(credits: 1)
                    Spacer()
                case .working:
                    Spacer()
                    LensLoader(accent: theme.accentColor, size: 64)
                    Text("Turning that into to-dos…").font(.headline)
                    Spacer()
                case .review:
                    List {
                        if let summary, !summary.isEmpty {
                            Section { Text(summary).font(.subheadline) } header: { AILabel(title: "Summary") }
                        }
                        Section("Review before saving") {
                            if suggestions.isEmpty {
                                Text("No to-dos found. Try again and say them a bit more clearly.")
                            }
                            ForEach($suggestions) { $item in
                                HStack(alignment: .top) {
                                    Button {
                                        if selected.contains(item.id) { selected.remove(item.id) } else { selected.insert(item.id) }
                                    } label: {
                                        Image(systemName: selected.contains(item.id) ? "checkmark.circle.fill" : "circle")
                                            .foregroundStyle(selected.contains(item.id) ? theme.accentColor : Palette.ink2)
                                    }
                                    .buttonStyle(.plain)
                                    VStack(alignment: .leading, spacing: 2) {
                                        TextField("Title", text: $item.title)
                                        HStack(spacing: 8) {
                                            if let due = NotesLogic.dueDate(item) {
                                                Label(due.formatted(date: .abbreviated, time: .shortened), systemImage: "calendar")
                                            }
                                            let p = TodoPriority(serverValue: item.priority)
                                            if p != .none { Label(p.title, systemImage: p.symbol) }
                                        }
                                        .font(.caption).foregroundStyle(Palette.ink2)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Voice to-do")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { recorder?.stop(); dismiss() }
                }
                if phase == .review {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save \(selected.count)") { save() }.disabled(selected.isEmpty)
                    }
                }
            }
        }
    }

    private func start() async {
        guard await Permissions.requestMicrophone() else {
            appState.showToast(String(localized: "Allow microphone access in Settings › Snapdeft."), isError: true)
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker])
            try session.setActive(true)
            let url = TempFiles.url(named: "voice-todo.m4a")
            let r = try AVAudioRecorder(url: url, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64_000,
            ])
            guard r.record(forDuration: 300) else { return }
            recorder = r
            startedAt = Date()
            phase = .recording
            HapticBus.shared.recordToggled()
        } catch {
            appState.showError(error)
        }
    }

    private func finish() async {
        guard let recorder else { return }
        let duration = recorder.currentTime
        recorder.stop()
        HapticBus.shared.recordToggled()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        phase = .working
        do {
            var form = MultipartForm()
            form.addFile(name: "audio", filename: "voice-todo.m4a", mimeType: "audio/mp4", data: try Data(contentsOf: recorder.url))
            form.addField(name: "durationSec", value: String(max(1, Int(duration.rounded(.up)))))
            let transcription = try await APIClient.shared.postMultipart(TranscriptionResponse.self, "api/v1/ai/transcribe", form: form)
            transcript = transcription.text
            let tasks = try await APIClient.shared.post(TasksResponse.self, "api/v1/ai/tasks",
                                                        body: TasksRequest(text: transcription.text, timeZone: TimeZone.current.identifier,
                                                                           now: NotesLogic.isoNow()))
            suggestions = tasks.tasks.filter { !$0.title.trimmingCharacters(in: .whitespaces).isEmpty }
            selected = Set(suggestions.map(\.id))
            summary = tasks.summary.text
            phase = .review
            await AuthService.shared.reload()
        } catch {
            phase = .idle
            appState.showError(error)
        }
    }

    private func save() {
        var created: [TodoItem] = []
        for item in suggestions where selected.contains(item.id) {
            let todo = TodoItem(title: item.title, notes: item.notes ?? "", due: NotesLogic.parseDue(item.due),
                                priority: TodoPriority(serverValue: item.priority))
            context.insert(todo)
            created.append(todo)
        }
        try? context.save()
        Task { for todo in created { await TodoReminders.schedule(todo) } }
        NotesStore.reloadWidgets()
        HapticBus.shared.succeeded()
        appState.showToast(String(localized: "Added \(created.count) to-dos"))
        dismiss()
    }
}

// MARK: Settings

struct NotesSettingsView: View {
    @AppStorage(TodoReminders.dailyEnabledKey) private var dailyEnabled = false
    @AppStorage(TodoReminders.dailyHourKey) private var hour = 8
    @AppStorage(TodoReminders.dailyMinuteKey) private var minute = 30
    @State private var weekdays: Set<Int> = [2, 3, 4, 5, 6]
    @State private var sound: ReminderSound = TodoReminders.sound
    @State private var iCloudSync = NotesStore.iCloudSyncEnabled

    private var time: Binding<Date> {
        Binding(get: {
            Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: Date()) ?? Date()
        }, set: { date in
            hour = Calendar.current.component(.hour, from: date)
            minute = Calendar.current.component(.minute, from: date)
        })
    }

    var body: some View {
        Form {
            Section {
                Toggle("Daily to-do reminder", isOn: $dailyEnabled)
                if dailyEnabled {
                    DatePicker("Time", selection: time, displayedComponents: .hourAndMinute)
                    HStack {
                        ForEach(Array(Calendar.current.veryShortWeekdaySymbols.enumerated()), id: \.offset) { index, symbol in
                            let day = index + 1
                            Text(symbol)
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity, minHeight: 34)
                                .background(weekdays.contains(day) ? AnyShapeStyle(.tint) : AnyShapeStyle(Palette.surface2), in: Circle())
                                .foregroundStyle(weekdays.contains(day) ? .white : Palette.ink)
                                .onTapGesture {
                                    if weekdays.contains(day) { weekdays.remove(day) } else { weekdays.insert(day) }
                                }
                                .accessibilityAddTraits(weekdays.contains(day) ? [.isButton, .isSelected] : .isButton)
                        }
                    }
                }
            } footer: {
                Text("Each to-do with a due date also gets its own reminder.")
            }
            Section("Sound") {
                ForEach(ReminderSound.allCases) { option in
                    Button {
                        sound = option
                        TonePreview.shared.play(option)
                    } label: {
                        HStack {
                            Text(option.title).foregroundStyle(Palette.ink)
                            Spacer()
                            if sound == option { Image(systemName: "checkmark").foregroundStyle(.tint) }
                        }
                    }
                }
            }
            Section {
                Toggle("Sync notes with iCloud", isOn: $iCloudSync)
            } footer: {
                Text("Uses your own iCloud (private database). Applies after restarting Snapdeft. Snapdeft never sees your notes.")
            }
        }
        .navigationTitle("To-do reminders")
        .onAppear {
            if let saved = UserDefaults.standard.array(forKey: TodoReminders.dailyWeekdaysKey) as? [Int] { weekdays = Set(saved) }
        }
        .onDisappear {
            UserDefaults.standard.set(Array(weekdays).sorted(), forKey: TodoReminders.dailyWeekdaysKey)
            TodoReminders.sound = sound
            SnapdeftShared.defaults.set(iCloudSync, forKey: NotesStore.syncKey)
            Task { await TodoReminders.resyncAll() }
        }
    }
}
