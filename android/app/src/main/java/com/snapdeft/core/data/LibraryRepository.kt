package com.snapdeft.core.data

import com.snapdeft.core.files.FileStore
import com.snapdeft.core.files.SavedFile
import kotlinx.coroutines.flow.Flow

/** Thin façade over Room for the Library + Home recents. */
class LibraryRepository(
    private val db: SnapdeftDatabase,
    private val files: FileStore,
) {
    val items: Flow<List<LibraryItemEntity>> = db.library().observeAll()
    val codes: Flow<List<CodeEntity>> = db.codes().observeAll()
    val recordings: Flow<List<RecordingEntity>> = db.recordings().observeAll()

    fun recent(limit: Int = 12): Flow<List<LibraryItemEntity>> = db.library().observeRecent(limit)

    /** Indexes a freshly saved file so it shows up in Library and Home › Recents. */
    suspend fun record(saved: SavedFile, tool: String, title: String = saved.displayName, extra: String? = null): Long {
        com.snapdeft.core.network.Analytics.toolUse(tool)
        return db.library().insert(
            LibraryItemEntity(
                kind = FileKind.fromMime(saved.mime).id,
                tool = tool,
                title = title,
                uri = saved.uri.toString(),
                mime = saved.mime,
                sizeBytes = saved.sizeBytes,
                locationLabel = saved.locationLabel,
                inAppStorage = saved.inAppStorage,
                extra = extra,
            ),
        )
    }

    suspend fun setNote(id: Long, note: String?) = db.library().setNote(id, note?.takeIf { it.isNotBlank() })

    suspend fun rename(item: LibraryItemEntity, title: String) = db.library().update(item.copy(title = title))

    /**
     * Removes the entry and deletes the file when Snapdeft is allowed to. Returns false when the file
     * had to stay where it is (e.g. a Gallery item another app now owns).
     */
    suspend fun delete(item: LibraryItemEntity): Boolean {
        val deleted = files.delete(item.uri)
        db.library().delete(item)
        // Keep the recordings table in sync when an audio entry is removed from Library.
        if (item.tool == "recorder") db.recordings().deleteByLibraryItem(item.id)
        return deleted
    }

    // ---- Codes -------------------------------------------------------------------------------

    suspend fun addCode(code: CodeEntity): Long = db.codes().insert(code)
    suspend fun setCodeNote(id: Long, note: String?) = db.codes().setNote(id, note?.takeIf { it.isNotBlank() })
    suspend fun deleteCode(id: Long) = db.codes().delete(id)

    suspend fun setCodeFavourite(id: Long, favourite: Boolean) = db.codes().setFavourite(id, favourite)

    // ---- Recordings --------------------------------------------------------------------------

    val recordingDao: RecordingDao get() = db.recordings()

    /** "Delete all data on this device": history, recordings index and every file Snapdeft kept. */
    suspend fun clearAll() {
        db.library().clear()
        db.codes().clear()
        db.recordings().clear()
    }
}
