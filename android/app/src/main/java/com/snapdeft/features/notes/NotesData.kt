package com.snapdeft.features.notes

import android.content.Context
import android.net.Uri
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Update
import com.snapdeft.AppGraph
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

// ---------------------------------------------------------------- Model

@Serializable
data class ChecklistItem(val text: String, val done: Boolean = false)

/** A pastel note: plain text or a checklist, with tags and an optional pin. */
@Serializable
@Entity(tableName = "notes", indices = [Index("updatedAt")])
data class NoteEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String = "",
    val body: String = "",
    /** Key into [NoteColors]. */
    val color: String = "lavender",
    val pinned: Boolean = false,
    /** Comma-separated, lower-case. */
    val tags: String = "",
    val isChecklist: Boolean = false,
    /** JSON array of [ChecklistItem]. */
    val checklist: String = "[]",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
)

fun NoteEntity.tagList(): List<String> = tags.split(',').map { it.trim() }.filter { it.isNotEmpty() }
fun NoteEntity.items(): List<ChecklistItem> = NotesJson.items(checklist)

/** A to-do. Subtasks point at their parent with [parentId]. */
@Serializable
@Entity(tableName = "todos", indices = [Index("dueAt"), Index("parentId")])
data class TodoEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val notes: String = "",
    /** Epoch millis, or null for "someday". */
    val dueAt: Long? = null,
    /** False when only a date was set (reminder fires at 9:00). */
    val hasTime: Boolean = false,
    /** 0 low, 1 medium, 2 high. */
    val priority: Int = 1,
    val done: Boolean = false,
    val doneAt: Long? = null,
    val parentId: Long? = null,
    val remind: Boolean = true,
    val createdAt: Long = System.currentTimeMillis(),
)

object Priority {
    const val LOW = 0
    const val MEDIUM = 1
    const val HIGH = 2
    fun fromApi(p: String?): Int = when (p?.lowercase()) { "high", "urgent" -> HIGH; "low" -> LOW; else -> MEDIUM }
}

object NoteColors {
    /** key → (light, dark) ARGB. */
    val all: List<Triple<String, Long, Long>> = listOf(
        Triple("lavender", 0xFFECE6FF, 0xFF2A2440),
        Triple("mint", 0xFFDDF5E6, 0xFF1D3328),
        Triple("peach", 0xFFFFE6D8, 0xFF3A271D),
        Triple("butter", 0xFFFFF2C7, 0xFF3A321A),
        Triple("sky", 0xFFDDEBFF, 0xFF1B2A40),
        Triple("rose", 0xFFFFE1E6, 0xFF3D1F25),
    )
    fun of(key: String, dark: Boolean): Long = (all.firstOrNull { it.first == key } ?: all.first()).let { if (dark) it.third else it.second }
}

object NotesJson {
    val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; prettyPrint = false }
    private val itemList = ListSerializer(ChecklistItem.serializer())
    fun items(raw: String): List<ChecklistItem> = runCatching { json.decodeFromString(itemList, raw) }.getOrDefault(emptyList())
    fun items(list: List<ChecklistItem>): String = json.encodeToString(itemList, list)
}

// ---------------------------------------------------------------- Room

@Dao
interface NotesDao {
    @Query("SELECT * FROM notes ORDER BY pinned DESC, updatedAt DESC")
    fun observeNotes(): Flow<List<NoteEntity>>

    @Query("SELECT * FROM notes ORDER BY pinned DESC, updatedAt DESC LIMIT :limit")
    suspend fun recentNotes(limit: Int): List<NoteEntity>

    @Query("SELECT * FROM notes")
    suspend fun allNotes(): List<NoteEntity>

    @Query("SELECT * FROM notes WHERE id = :id")
    suspend fun note(id: Long): NoteEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNote(note: NoteEntity): Long

    @Query("DELETE FROM notes WHERE id = :id")
    suspend fun deleteNote(id: Long)

    @Query("SELECT * FROM todos ORDER BY done ASC, CASE WHEN dueAt IS NULL THEN 1 ELSE 0 END, dueAt ASC, priority DESC, createdAt DESC")
    fun observeTodos(): Flow<List<TodoEntity>>

    @Query("SELECT * FROM todos")
    suspend fun allTodos(): List<TodoEntity>

    @Query("SELECT * FROM todos WHERE done = 0 AND parentId IS NULL AND (dueAt IS NULL OR dueAt < :endOfToday) ORDER BY CASE WHEN dueAt IS NULL THEN 1 ELSE 0 END, dueAt ASC, priority DESC LIMIT :limit")
    suspend fun todayOpen(endOfToday: Long, limit: Int): List<TodoEntity>

    @Query("SELECT * FROM todos WHERE done = 0 AND remind = 1 AND dueAt IS NOT NULL AND dueAt > :now")
    suspend fun upcomingReminders(now: Long): List<TodoEntity>

    @Query("SELECT * FROM todos WHERE id = :id")
    suspend fun todo(id: Long): TodoEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTodo(todo: TodoEntity): Long

    @Update
    suspend fun updateTodo(todo: TodoEntity)

    @Query("DELETE FROM todos WHERE id = :id OR parentId = :id")
    suspend fun deleteTodo(id: Long)
}

@Database(entities = [NoteEntity::class, TodoEntity::class], version = 1, exportSchema = false)
abstract class NotesDatabase : RoomDatabase() {
    abstract fun dao(): NotesDao

    companion object {
        fun build(context: Context): NotesDatabase =
            Room.databaseBuilder(context.applicationContext, NotesDatabase::class.java, "notes.db").build()
    }
}

// ---------------------------------------------------------------- Repository

@Serializable
data class NotesBackup(
    val format: String = "snapdeft-notes",
    val version: Int = 1,
    val exportedAt: Long = System.currentTimeMillis(),
    val notes: List<NoteEntity> = emptyList(),
    val todos: List<TodoEntity> = emptyList(),
)

class NotesRepository(private val context: Context, private val db: NotesDatabase) {
    private val dao get() = db.dao()
    val notes: Flow<List<NoteEntity>> = dao.observeNotes()
    val todos: Flow<List<TodoEntity>> = dao.observeTodos()

    suspend fun saveNote(note: NoteEntity): Long {
        val id = dao.upsertNote(note.copy(updatedAt = System.currentTimeMillis()))
        changed()
        return if (note.id != 0L) note.id else id
    }

    suspend fun deleteNote(id: Long) { dao.deleteNote(id); changed() }

    suspend fun togglePin(note: NoteEntity) = saveNote(note.copy(pinned = !note.pinned))

    suspend fun saveTodo(todo: TodoEntity): Long {
        val id = if (todo.id == 0L) dao.upsertTodo(todo) else { dao.updateTodo(todo); todo.id }
        NotesReminders.schedule(context, todo.copy(id = id))
        changed()
        return id
    }

    suspend fun setDone(id: Long, done: Boolean) {
        val t = dao.todo(id) ?: return
        val updated = t.copy(done = done, doneAt = if (done) System.currentTimeMillis() else null)
        dao.updateTodo(updated)
        if (done) NotesReminders.cancel(context, id) else NotesReminders.schedule(context, updated)
        changed()
    }

    suspend fun deleteTodo(id: Long) {
        dao.allTodos().filter { it.parentId == id || it.id == id }.forEach { NotesReminders.cancel(context, it.id) }
        dao.deleteTodo(id)
        changed()
    }

    suspend fun todo(id: Long): TodoEntity? = dao.todo(id)
    suspend fun note(id: Long): NoteEntity? = dao.note(id)
    suspend fun todayOpen(limit: Int = 8): List<TodoEntity> = dao.todayOpen(DueDates.endOfToday(), limit)
    suspend fun recentNotes(limit: Int = 6): List<NoteEntity> = dao.recentNotes(limit)

    /** Re-arms every future reminder (boot, time change, app update). */
    suspend fun rescheduleAll() {
        dao.upcomingReminders(System.currentTimeMillis()).forEach { NotesReminders.schedule(context, it) }
        NotesReminders.scheduleDaily(context)
    }

    // ---- Backup (SAF only: the user picks Drive or any provider; never our server) ----

    suspend fun exportTo(uri: Uri) = withContext(Dispatchers.IO) {
        val backup = NotesBackup(notes = dao.allNotes(), todos = dao.allTodos())
        val text = NotesJson.json.encodeToString(NotesBackup.serializer(), backup)
        context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(text.toByteArray()) }
            ?: error("Couldn't open the file")
    }

    /** Merges a backup: items are added as new rows (subtask links are remapped). Returns count imported. */
    suspend fun importFrom(uri: Uri): Int = withContext(Dispatchers.IO) {
        val text = context.contentResolver.openInputStream(uri)?.use { it.readBytes().decodeToString() } ?: error("Couldn't open the file")
        val backup = NotesJson.json.decodeFromString(NotesBackup.serializer(), text)
        require(backup.format == "snapdeft-notes") { "Not a Snapdeft notes backup" }
        val existingNotes = dao.allNotes().map { it.title to it.createdAt }.toSet()
        var count = 0
        backup.notes.filter { (it.title to it.createdAt) !in existingNotes }.forEach { dao.upsertNote(it.copy(id = 0)); count++ }
        val existingTodos = dao.allTodos().map { it.title to it.createdAt }.toSet()
        val idMap = mutableMapOf<Long, Long>()
        val (parents, children) = backup.todos.filter { (it.title to it.createdAt) !in existingTodos }.partition { it.parentId == null }
        parents.forEach { idMap[it.id] = dao.upsertTodo(it.copy(id = 0)); count++ }
        children.forEach { c -> idMap[c.parentId]?.let { p -> dao.upsertTodo(c.copy(id = 0, parentId = p)); count++ } }
        rescheduleAll()
        changed()
        count
    }

    private fun changed() {
        AppGraph.appScope.launch { NotesWidgets.refresh(context) }
    }
}

object NotesGraph {
    val db: NotesDatabase by lazy { NotesDatabase.build(AppGraph.app) }
    val repo: NotesRepository by lazy { NotesRepository(AppGraph.app, db) }
}
