package com.snapdeft.core.ui

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContract
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftRadius
import com.snapdeft.core.designsystem.GradientIconTile
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.files.FileSize
import com.snapdeft.core.files.SavedFile
import com.snapdeft.core.files.SharedCollection
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.settings.SaveLocation
import com.snapdeft.core.tools.ToolId
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** One finished file to save. [title] is what Library shows; [extra] is optional JSON metadata. */
data class SaveItem(
    val file: File,
    val displayName: String,
    val mime: String,
    val title: String = displayName,
    val extra: String? = null,
)

/** `ACTION_CREATE_DOCUMENT` with a per-call file name + MIME type: input = (displayName, mime). */
class CreateDocumentFor : ActivityResultContract<Pair<String, String>, Uri?>() {
    override fun createIntent(context: Context, input: Pair<String, String>): Intent =
        Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(input.second)
            .putExtra(Intent.EXTRA_TITLE, input.first)

    override fun parseResult(resultCode: Int, intent: Intent?): Uri? =
        intent?.takeIf { resultCode == Activity.RESULT_OK }?.data
}

/**
 * The shared "Save to…" flow used by every tool:
 * - **Keep in Snapdeft** (private app storage, listed in Library)
 * - **Gallery / Downloads / Music** via MediaStore (under "…/Snapdeft")
 * - **Choose a folder…** via the system picker (SAF) — any folder or installed cloud provider
 * - **Share…**
 * Respects Settings › Storage (ask every time / always keep / always Gallery-Downloads), indexes
 * every saved file in Library, and always says where the file went.
 */
class FileSaver internal constructor(
    private val startSave: (List<SaveItem>, (List<SavedFile>) -> Unit) -> Unit,
    private val startShare: (List<SaveItem>) -> Unit,
) {
    fun save(item: SaveItem, onSaved: (SavedFile) -> Unit = {}) =
        startSave(listOf(item)) { saved -> saved.firstOrNull()?.let(onSaved) }

    fun saveAll(items: List<SaveItem>, onSaved: (List<SavedFile>) -> Unit = {}) {
        if (items.isNotEmpty()) startSave(items, onSaved)
    }

    /** Opens the share sheet for files that aren't saved anywhere yet (work files). */
    fun share(items: List<SaveItem>) {
        if (items.isNotEmpty()) startShare(items)
    }
}

private enum class Target { App, Shared, Folder }

@Composable
fun rememberFileSaver(tool: ToolId): FileSaver {
    val context = LocalContext.current
    val resources = LocalResources.current
    val snackbar = LocalSnackbarHostState.current
    val haptics = LocalHaptics.current
    var pending by remember { mutableStateOf<Pair<List<SaveItem>, (List<SavedFile>) -> Unit>?>(null) }
    var showSheet by remember { mutableStateOf(false) }

    fun announce(saved: List<SavedFile>) {
        if (saved.isEmpty()) return
        haptics.success()
        AppGraph.appScope.launch(Dispatchers.Main) {
            val first = saved.first()
            val message = if (saved.size == 1) {
                resources.getString(R.string.saved_to, first.locationLabel)
            } else {
                resources.getQuantityString(R.plurals.saved_many_to, saved.size, saved.size, first.locationLabel)
            }
            val result = snackbar.showSnackbar(
                message = message,
                actionLabel = if (saved.size == 1) resources.getString(R.string.action_open) else null,
                withDismissAction = saved.size != 1,
                duration = SnackbarDuration.Long,
            )
            if (result == SnackbarResult.ActionPerformed) {
                try {
                    context.startActivity(AppGraph.files.viewIntent(first.uri, first.mime))
                } catch (_: ActivityNotFoundException) {
                    snackbar.showSnackbar(resources.getString(R.string.error_no_app_to_open))
                }
            }
        }
    }

    fun fail(t: Throwable) {
        haptics.error()
        AppGraph.appScope.launch(Dispatchers.Main) { snackbar.showSnackbar(t.userMessage(context)) }
    }

    fun run(target: Target, items: List<SaveItem>, callback: (List<SavedFile>) -> Unit, folder: Uri? = null, document: Uri? = null) {
        AppGraph.appScope.launch {
            try {
                val files = AppGraph.files
                val saved = items.mapIndexed { index, item ->
                    val result = when (target) {
                        Target.App -> files.keepInApp(item.file, tool.id, item.displayName, item.mime)
                        Target.Shared -> files.saveToShared(item.file, item.displayName, item.mime)
                        Target.Folder -> if (document != null && index == 0 && items.size == 1) {
                            runCatching {
                                context.contentResolver.takePersistableUriPermission(
                                    document,
                                    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
                                )
                            }
                            files.saveToDocument(item.file, document, item.mime)
                        } else {
                            files.saveToTree(item.file, requireNotNull(folder), item.displayName, item.mime)
                        }
                    }
                    AppGraph.library.record(result, tool.id, item.title, item.extra)
                    result
                }
                withContext(Dispatchers.Main) {
                    callback(saved)
                    announce(saved)
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Throwable) {
                withContext(Dispatchers.Main) { fail(e) }
            }
        }
    }

    val createDoc = rememberLauncherForActivityResult(CreateDocumentFor()) { uri ->
        val p = pending
        pending = null
        if (uri != null && p != null) run(Target.Folder, p.first, p.second, document = uri)
    }
    val openTree = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        val p = pending
        pending = null
        if (uri != null && p != null) {
            runCatching {
                context.contentResolver.takePersistableUriPermission(
                    uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
                )
            }
            run(Target.Folder, p.first, p.second, folder = uri)
        }
    }
    val legacyWrite = rememberPermissionRequester(
        permission = Manifest.permission.WRITE_EXTERNAL_STORAGE,
        rationaleTitle = R.string.permission_storage_title,
        rationaleBody = R.string.permission_storage_body,
    )

    fun saveShared(items: List<SaveItem>, cb: (List<SavedFile>) -> Unit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            legacyWrite.request { run(Target.Shared, items, cb) }
        } else run(Target.Shared, items, cb)
    }

    fun shareNow(items: List<SaveItem>) {
        val uris = items.map { AppGraph.files.shareableUri(it.file) }
        val mime = items.map { it.mime }.distinct().singleOrNull() ?: "*/*"
        try {
            context.startActivity(AppGraph.files.shareIntent(uris, mime))
        } catch (_: ActivityNotFoundException) {
            fail(IllegalStateException())
        }
    }

    if (showSheet) {
        val p = pending
        if (p == null) {
            showSheet = false
        } else {
            SaveSheet(
                items = p.first,
                onDismiss = { showSheet = false; pending = null },
                onPick = { target, remember ->
                    showSheet = false
                    val (items, cb) = p
                    if (remember && target != Target.Folder) {
                        AppGraph.appScope.launch {
                            AppGraph.settings.setSaveLocation(if (target == Target.App) SaveLocation.AppStorage else SaveLocation.Shared)
                        }
                    }
                    when (target) {
                        Target.App -> { pending = null; run(Target.App, items, cb) }
                        Target.Shared -> { pending = null; saveShared(items, cb) }
                        Target.Folder -> if (items.size == 1) {
                            createDoc.launch(items[0].displayName to items[0].mime)
                        } else {
                            openTree.launch(null)
                        }
                    }
                },
                onShare = {
                    showSheet = false
                    pending = null
                    shareNow(p.first)
                },
            )
        }
    }

    return remember(tool) {
        FileSaver(
            startSave = { items, cb ->
                AppGraph.appScope.launch(Dispatchers.Main) {
                    when (AppGraph.settings.current().saveLocation) {
                        SaveLocation.Ask -> {
                            pending = items to cb
                            showSheet = true
                        }
                        SaveLocation.AppStorage -> run(Target.App, items, cb)
                        SaveLocation.Shared -> saveShared(items, cb)
                    }
                }
            },
            startShare = { shareNow(it) },
        )
    }
}

@Composable
private fun SaveSheet(
    items: List<SaveItem>,
    onDismiss: () -> Unit,
    onPick: (Target, Boolean) -> Unit,
    onShare: () -> Unit,
) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var rememberChoice by remember { mutableStateOf(false) }
    val files = AppGraph.files
    val collection = items.map { files.defaultCollectionFor(it.mime) }.distinct().singleOrNull() ?: SharedCollection.Downloads
    val sharedLabel = files.labelFor(collection)
    val sharedIcon: ImageVector = when (collection) {
        SharedCollection.Pictures, SharedCollection.Movies -> Icons.Rounded.PhotoLibrary
        SharedCollection.Music -> Icons.Rounded.LibraryMusic
        SharedCollection.Downloads -> Icons.Rounded.Download
    }
    val totalBytes = items.sumOf { it.file.length() }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = state, shape = RoundedCornerShape(topStart = SnapdeftRadius.sheet, topEnd = SnapdeftRadius.sheet)) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
            Text(stringResource(R.string.save_to_title), style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(horizontal = 8.dp))
            Text(
                if (items.size == 1) "${items[0].displayName} · ${FileSize.format(totalBytes)}"
                else pluralStringResource(R.plurals.files_count_size, items.size, items.size, FileSize.format(totalBytes)),
                style = MaterialTheme.typography.bodyMedium,
                color = Snapdeft.colors.ink2,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            )
            Spacer(Modifier.height(8.dp))
            SaveOption(Icons.Rounded.Inventory2, stringResource(R.string.save_keep_in_app), stringResource(R.string.save_keep_in_app_desc)) {
                onPick(Target.App, rememberChoice)
            }
            SaveOption(sharedIcon, stringResource(R.string.save_shared, sharedLabel), stringResource(R.string.save_shared_desc)) {
                onPick(Target.Shared, rememberChoice)
            }
            SaveOption(Icons.Rounded.CreateNewFolder, stringResource(R.string.save_choose_folder), stringResource(R.string.save_choose_folder_desc)) {
                onPick(Target.Folder, false)
            }
            SaveOption(Icons.Rounded.Share, stringResource(R.string.action_share), stringResource(R.string.save_share_desc)) { onShare() }
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.save_remember), style = MaterialTheme.typography.bodyLarge)
                    Text(stringResource(R.string.save_remember_desc), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
                Switch(checked = rememberChoice, onCheckedChange = { rememberChoice = it })
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun SaveOption(icon: ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    ListItem(
        headlineContent = { Text(title) },
        supportingContent = { Text(subtitle) },
        leadingContent = { GradientIconTile(icon, size = 40.dp) },
        colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        modifier = Modifier
            .padding(vertical = 3.dp)
            .clip(RoundedCornerShape(SnapdeftRadius.control))
            .clickable(onClick = onClick),
    )
}
