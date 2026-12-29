package com.snapdeft.core.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Delete
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

/** Library filter buckets (SPEC: PDFs, Images, Videos, Audio, Codes). */
enum class FileKind(val id: String) {
    Pdf("pdf"), Image("image"), Video("video"), Audio("audio"), Document("document"), Code("code");

    companion object {
        fun fromId(id: String?): FileKind = entries.firstOrNull { it.id == id } ?: Document

        fun fromMime(mime: String?): FileKind = when {
            mime == null -> Document
            mime == "application/pdf" -> Pdf
            mime.startsWith("image/") -> Image
            mime.startsWith("video/") -> Video
            mime.startsWith("audio/") -> Audio
            else -> Document
        }
    }
}

/**
 * An index entry for a file Snapdeft produced. The file itself lives wherever the user saved it
 * (app storage, MediaStore or a SAF folder); [uri] points at it and [locationLabel] says where,
 * e.g. "Downloads › Snapdeft".
 */
@Entity(tableName = "library_items", indices = [Index("createdAt"), Index("kind")])
data class LibraryItemEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val kind: String,
    /** Tool id that produced it: scanner, qr, background, compressor, recorder, converter. */
    val tool: String,
    val title: String,
    val uri: String,
    val mime: String,
    val sizeBytes: Long,
    val createdAt: Long = System.currentTimeMillis(),
    val note: String? = null,
    val locationLabel: String,
    /** True when [uri] is a file:// / FileProvider path inside Snapdeft's own storage. */
    val inAppStorage: Boolean = false,
    /** Optional extra info (JSON) – e.g. original size for compressor before/after. */
    val extra: String? = null,
)

/** Scanned or generated QR / barcodes, with user notes (local only). */
@Entity(tableName = "codes", indices = [Index("createdAt")])
data class CodeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val content: String,
    /** ML Kit / ZXing format name, e.g. "QR_CODE", "EAN_13". */
    val format: String,
    /** Parsed value type: url, wifi, contact, email, phone, sms, geo, product, text. */
    val valueType: String,
    val createdAt: Long = System.currentTimeMillis(),
    val note: String? = null,
    val generated: Boolean = false,
    val favourite: Boolean = false,
)

/** A voice recording plus its (optional) transcript and AI summary. */
@Entity(tableName = "recordings", indices = [Index("createdAt")])
data class RecordingEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    /** Absolute path of the .m4a inside app storage. */
    val filePath: String,
    val durationMs: Long,
    val sizeBytes: Long,
    val createdAt: Long = System.currentTimeMillis(),
    /** JSON array of bookmark offsets in ms. */
    val bookmarksJson: String = "[]",
    /** JSON of the `/ai/transcribe` response, when transcribed. */
    val transcriptJson: String? = null,
    /** JSON of the `/ai/summarize` response, when summarised. */
    val summaryJson: String? = null,
    val note: String? = null,
    val libraryItemId: Long? = null,
)

@Dao
interface LibraryDao {
    @Query("SELECT * FROM library_items ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<LibraryItemEntity>>

    @Query("SELECT * FROM library_items ORDER BY createdAt DESC LIMIT :limit")
    fun observeRecent(limit: Int): Flow<List<LibraryItemEntity>>

    @Query("SELECT * FROM library_items WHERE id = :id")
    suspend fun get(id: Long): LibraryItemEntity?

    @Insert
    suspend fun insert(item: LibraryItemEntity): Long

    @Update
    suspend fun update(item: LibraryItemEntity)

    @Query("UPDATE library_items SET note = :note WHERE id = :id")
    suspend fun setNote(id: Long, note: String?)

    @Delete
    suspend fun delete(item: LibraryItemEntity)

    @Query("SELECT * FROM library_items WHERE uri = :uri LIMIT 1")
    suspend fun findByUri(uri: String): LibraryItemEntity?

    @Query("DELETE FROM library_items")
    suspend fun clear()
}

@Dao
interface CodeDao {
    @Query("SELECT * FROM codes ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<CodeEntity>>

    @Query("SELECT * FROM codes WHERE id = :id")
    suspend fun get(id: Long): CodeEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(code: CodeEntity): Long

    @Query("UPDATE codes SET note = :note WHERE id = :id")
    suspend fun setNote(id: Long, note: String?)

    @Query("UPDATE codes SET favourite = :favourite WHERE id = :id")
    suspend fun setFavourite(id: Long, favourite: Boolean)

    @Query("DELETE FROM codes WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM codes")
    suspend fun clear()
}

@Dao
interface RecordingDao {
    @Query("SELECT * FROM recordings ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<RecordingEntity>>

    @Query("SELECT * FROM recordings WHERE id = :id")
    fun observe(id: Long): Flow<RecordingEntity?>

    @Query("SELECT * FROM recordings WHERE id = :id")
    suspend fun get(id: Long): RecordingEntity?

    @Insert
    suspend fun insert(recording: RecordingEntity): Long

    @Update
    suspend fun update(recording: RecordingEntity)

    @Query("DELETE FROM recordings WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM recordings WHERE libraryItemId = :libraryItemId")
    suspend fun deleteByLibraryItem(libraryItemId: Long)

    @Query("SELECT * FROM recordings WHERE libraryItemId = :libraryItemId LIMIT 1")
    suspend fun getByLibraryItem(libraryItemId: Long): RecordingEntity?

    @Query("DELETE FROM recordings")
    suspend fun clear()
}

@Database(
    entities = [LibraryItemEntity::class, CodeEntity::class, RecordingEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class SnapdeftDatabase : RoomDatabase() {
    abstract fun library(): LibraryDao
    abstract fun codes(): CodeDao
    abstract fun recordings(): RecordingDao

    companion object {
        fun build(context: Context): SnapdeftDatabase =
            Room.databaseBuilder(context, SnapdeftDatabase::class.java, "snapdeft.db")
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
    }
}
