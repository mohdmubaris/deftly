package com.snapdeft.core.files

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.net.toUri
import com.snapdeft.R
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Public collections Snapdeft can save into via MediaStore. */
enum class SharedCollection { Pictures, Movies, Music, Downloads }

/** Result of a save: where the file is now and a human label for it ("Downloads › Snapdeft"). */
data class SavedFile(
    val uri: Uri,
    val displayName: String,
    val mime: String,
    val sizeBytes: Long,
    val locationLabel: String,
    val inAppStorage: Boolean,
)

/**
 * All file I/O for tools. Snapdeft never uploads files except for the explicit AI calls; results are
 * kept in private app storage, the public Gallery/Downloads (MediaStore) or a folder the user picks
 * with the system file picker (SAF — includes installed cloud providers).
 */
class FileStore(private val context: Context) {

    val rootDir: File get() = File(context.filesDir, "Snapdeft").apply { mkdirs() }

    fun toolDir(tool: String): File = File(rootDir, tool).apply { mkdirs() }

    /** Scratch space for in-progress work; cleared from Settings › Storage. */
    fun workDir(): File = File(context.cacheDir, "work").apply { mkdirs() }

    fun newWorkFile(prefix: String, extension: String): File =
        File(workDir(), "${prefix}_${System.currentTimeMillis()}_${(1000..9999).random()}.${extension.trimStart('.')}")

    /** "Snapdeft Scan 2026-12-09 14.05.33.pdf" */
    fun suggestedName(prefix: String, extension: String, time: Long = System.currentTimeMillis()): String {
        val stamp = SimpleDateFormat("yyyy-MM-dd HH.mm.ss", Locale.US).format(Date(time))
        return "$prefix $stamp.${extension.trimStart('.')}"
    }

    // ---- Reading picked content ---------------------------------------------------------------

    fun displayName(uri: Uri): String? = runCatching {
        if (uri.scheme == "file") return uri.lastPathSegment
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull()

    fun sizeOf(uri: Uri): Long = runCatching {
        if (uri.scheme == "file") return uri.path?.let { File(it).length() } ?: 0L
        context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else null
        } ?: context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length }
    }.getOrNull()?.takeIf { it >= 0 } ?: 0L

    fun mimeOf(uri: Uri): String? = when (uri.scheme) {
        "file" -> mimeFromName(uri.lastPathSegment.orEmpty())
        else -> context.contentResolver.getType(uri) ?: displayName(uri)?.let(::mimeFromName)
    }

    fun mimeFromName(name: String): String? =
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase(Locale.US))

    fun extensionFor(mime: String): String =
        MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: when (mime) {
            "audio/mp4", "audio/m4a", "audio/x-m4a" -> "m4a"
            "image/webp" -> "webp"
            else -> "bin"
        }

    fun openInput(uri: Uri): InputStream? = when (uri.scheme) {
        "file" -> uri.path?.let { File(it).inputStream() }
        else -> context.contentResolver.openInputStream(uri)
    }

    /** Copies picked/shared content into the work dir so tools can process a plain [File]. */
    suspend fun importToWork(uri: Uri, fallbackExtension: String = "bin"): File = withContext(Dispatchers.IO) {
        val name = displayName(uri)
        val ext = name?.substringAfterLast('.', "")?.takeIf { it.isNotBlank() && it.length <= 5 }
            ?: mimeOf(uri)?.let(::extensionFor) ?: fallbackExtension
        val base = name?.substringBeforeLast('.')?.replace(Regex("[^\\p{L}\\p{N} ._-]"), "_")?.take(60) ?: "import"
        val out = File(workDir(), "${base}_${System.currentTimeMillis()}.$ext")
        openInput(uri)?.use { input -> out.outputStream().use { input.copyTo(it) } }
            ?: throw IOException("Can't open $uri")
        out
    }

    // ---- Saving -------------------------------------------------------------------------------

    /** Keep inside Snapdeft (private storage, listed in Library). Moves work files, copies others. */
    suspend fun keepInApp(source: File, tool: String, displayName: String, mime: String): SavedFile =
        withContext(Dispatchers.IO) {
            val target = uniqueFile(toolDir(tool), displayName)
            if (source.absolutePath.startsWith(workDir().absolutePath)) {
                if (!source.renameTo(target)) {
                    source.copyTo(target, overwrite = true)
                    source.delete()
                }
            } else {
                source.copyTo(target, overwrite = true)
            }
            SavedFile(
                uri = Uri.fromFile(target),
                displayName = target.name,
                mime = mime,
                sizeBytes = target.length(),
                locationLabel = context.getString(R.string.location_app_storage),
                inAppStorage = true,
            )
        }

    fun defaultCollectionFor(mime: String): SharedCollection = when {
        mime.startsWith("image/") -> SharedCollection.Pictures
        mime.startsWith("video/") -> SharedCollection.Movies
        mime.startsWith("audio/") -> SharedCollection.Music
        else -> SharedCollection.Downloads
    }

    fun labelFor(collection: SharedCollection): String = context.getString(
        when (collection) {
            SharedCollection.Pictures -> R.string.location_pictures
            SharedCollection.Movies -> R.string.location_movies
            SharedCollection.Music -> R.string.location_music
            SharedCollection.Downloads -> R.string.location_downloads
        },
    )

    /** Android 9 and below need WRITE_EXTERNAL_STORAGE to write to public folders. */
    fun needsLegacyWritePermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE) !=
            PackageManager.PERMISSION_GRANTED

    /** Saves a copy to the public Gallery / Downloads / Music folder under "Snapdeft". */
    suspend fun saveToShared(
        source: File,
        displayName: String,
        mime: String,
        collection: SharedCollection = defaultCollectionFor(mime),
    ): SavedFile = withContext(Dispatchers.IO) {
        val uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            insertMediaStore(source, displayName, mime, collection)
        } else {
            legacySave(source, displayName, collection)
        }
        SavedFile(uri, displayName, mime, source.length(), labelFor(collection), inAppStorage = false)
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun insertMediaStore(source: File, displayName: String, mime: String, collection: SharedCollection): Uri {
        val resolver = context.contentResolver
        val (contentUri, relative) = when (collection) {
            SharedCollection.Pictures ->
                MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to Environment.DIRECTORY_PICTURES
            SharedCollection.Movies ->
                MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to Environment.DIRECTORY_MOVIES
            SharedCollection.Music ->
                MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to Environment.DIRECTORY_MUSIC
            SharedCollection.Downloads ->
                MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to Environment.DIRECTORY_DOWNLOADS
        }
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$relative/Snapdeft")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val item = resolver.insert(contentUri, values) ?: throw IOException("MediaStore insert failed")
        try {
            resolver.openOutputStream(item)?.use { out -> source.inputStream().use { it.copyTo(out) } }
                ?: throw IOException("Can't write $item")
            resolver.update(item, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            runCatching { resolver.delete(item, null, null) }
            throw e
        }
        return item
    }

    @Suppress("DEPRECATION")
    private fun legacySave(source: File, displayName: String, collection: SharedCollection): Uri {
        val dirType = when (collection) {
            SharedCollection.Pictures -> Environment.DIRECTORY_PICTURES
            SharedCollection.Movies -> Environment.DIRECTORY_MOVIES
            SharedCollection.Music -> Environment.DIRECTORY_MUSIC
            SharedCollection.Downloads -> Environment.DIRECTORY_DOWNLOADS
        }
        val dir = File(Environment.getExternalStoragePublicDirectory(dirType), "Snapdeft").apply { mkdirs() }
        val target = uniqueFile(dir, displayName)
        source.copyTo(target, overwrite = true)
        MediaScannerConnection.scanFile(context, arrayOf(target.absolutePath), null, null)
        return Uri.fromFile(target)
    }

    /** Writes into a document the user created with the system "Save to…" picker (SAF). */
    suspend fun saveToDocument(source: File, target: Uri, mime: String): SavedFile = withContext(Dispatchers.IO) {
        context.contentResolver.openOutputStream(target, "wt")?.use { out ->
            source.inputStream().use { it.copyTo(out) }
        } ?: throw IOException("Can't write $target")
        val name = displayName(target) ?: source.name
        SavedFile(
            uri = target,
            displayName = name,
            mime = mime,
            sizeBytes = source.length(),
            locationLabel = context.getString(R.string.location_custom, providerLabel(target)),
            inAppStorage = false,
        )
    }

    /**
     * Batch "Save to…": creates [displayName] inside a folder the user picked with
     * `OpenDocumentTree` (any provider, including cloud apps) and copies [source] into it.
     */
    suspend fun saveToTree(source: File, treeUri: Uri, displayName: String, mime: String): SavedFile = withContext(Dispatchers.IO) {
        val parent = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri))
        val target = DocumentsContract.createDocument(context.contentResolver, parent, mime, displayName)
            ?: throw IOException("Can't create $displayName")
        context.contentResolver.openOutputStream(target, "w")?.use { out ->
            source.inputStream().use { it.copyTo(out) }
        } ?: throw IOException("Can't write $target")
        SavedFile(
            uri = target,
            displayName = displayName(target) ?: displayName,
            mime = mime,
            sizeBytes = source.length(),
            locationLabel = context.getString(R.string.location_custom, providerLabel(treeUri)),
            inAppStorage = false,
        )
    }

    private fun providerLabel(uri: Uri): String {
        val authority = uri.authority.orEmpty()
        return when {
            authority.contains("externalstorage") -> context.getString(R.string.location_provider_device)
            authority.contains("google.android.apps.docs") -> "Google Drive"
            authority.contains("downloads") -> context.getString(R.string.location_provider_downloads)
            else -> runCatching {
                context.packageManager.resolveContentProvider(authority, 0)
                    ?.loadLabel(context.packageManager)?.toString()
            }.getOrNull() ?: context.getString(R.string.location_provider_device)
        }
    }

    // ---- Sharing / opening --------------------------------------------------------------------

    /** A content:// URI other apps can read (FileProvider for our own files). */
    fun shareableUri(uri: Uri): Uri = if (uri.scheme == "file") {
        val path = uri.path ?: return uri
        FileProvider.getUriForFile(context, "${context.packageName}.files", File(path))
    } else uri

    fun shareableUri(file: File): Uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)

    fun shareIntent(uris: List<Uri>, mime: String, subject: String? = null): Intent {
        val shareable = uris.map(::shareableUri)
        val intent = if (shareable.size == 1) {
            Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, shareable.first())
        } else {
            Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(shareable))
        }
        intent.type = mime
        subject?.let { intent.putExtra(Intent.EXTRA_SUBJECT, it) }
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return Intent.createChooser(intent, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    fun shareTextIntent(text: String, subject: String? = null): Intent {
        val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        subject?.let { intent.putExtra(Intent.EXTRA_SUBJECT, it) }
        return Intent.createChooser(intent, null)
    }

    fun viewIntent(uri: Uri, mime: String): Intent =
        Intent(Intent.ACTION_VIEW).setDataAndType(shareableUri(uri), mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)

    // ---- Deleting -----------------------------------------------------------------------------

    /** Deletes the underlying file when Snapdeft may. Returns false if the file had to stay. */
    suspend fun delete(uriString: String): Boolean = withContext(Dispatchers.IO) {
        val uri = uriString.toUri()
        runCatching {
            when {
                uri.scheme == "file" -> uri.path?.let { File(it).delete() } ?: false
                DocumentsContract.isDocumentUri(context, uri) -> DocumentsContract.deleteDocument(context.contentResolver, uri)
                else -> context.contentResolver.delete(uri, null, null) > 0
            }
        }.getOrDefault(false)
    }

    fun exists(uriString: String): Boolean {
        val uri = uriString.toUri()
        return if (uri.scheme == "file") uri.path?.let { File(it).exists() } == true
        else runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { true } ?: false }.getOrDefault(false)
    }

    /** Bytes used by files kept in Snapdeft's private storage. */
    fun appStorageBytes(): Long = rootDir.walkBottomUp().filter { it.isFile }.sumOf { it.length() }

    fun workBytes(): Long = workDir().walkBottomUp().filter { it.isFile }.sumOf { it.length() }

    fun clearWork() {
        workDir().listFiles()?.forEach { it.deleteRecursively() }
    }

    /** "Delete all data on this device": every file kept in Snapdeft's private storage + scratch. */
    fun clearAll() {
        rootDir.deleteRecursively()
        clearWork()
    }

    private fun uniqueFile(dir: File, name: String): File {
        var candidate = File(dir, name)
        if (!candidate.exists()) return candidate
        val base = name.substringBeforeLast('.')
        val ext = name.substringAfterLast('.', "")
        var i = 2
        while (candidate.exists()) {
            candidate = File(dir, if (ext.isEmpty()) "$base ($i)" else "$base ($i).$ext")
            i++
        }
        return candidate
    }

    /** Writes bytes to a new work file (e.g. a decoded API image). */
    suspend fun writeWork(bytes: ByteArray, prefix: String, extension: String): File = withContext(Dispatchers.IO) {
        newWorkFile(prefix, extension).also { f -> FileOutputStream(f).use { it.write(bytes) } }
    }
}
