package com.snapdeft.features.recorder

import android.Manifest
import android.content.Context
import android.media.MediaMetadataRetriever
import android.media.MediaPlayer
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AudioFile
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.data.RecordingEntity
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.LiveDot
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.network.SummarizeRequest
import com.snapdeft.core.network.SummarizeResponse
import com.snapdeft.core.network.TranscribeResponse
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberDocumentPicker
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberPermissionRequester
import com.snapdeft.features.qr.QrActions
import com.snapdeft.features.scanner.showAiFailure
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import java.io.File
import kotlin.math.ceil

private val json = Json { ignoreUnknownKeys = true }

internal fun clock(ms: Long): String {
    val s = ms / 1000
    return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(s / 60, s % 60)
}

/** Copies an audio file into Snapdeft and lists it as a recording, so it can be transcribed. */
private suspend fun importAudio(context: Context, uri: Uri): Long = withContext(Dispatchers.IO) {
    val temp = AppGraph.files.importToWork(uri, "m4a")
    val target = File(AppGraph.files.toolDir(ToolId.Recorder.id), "import_${System.currentTimeMillis()}.${temp.extension}")
    temp.copyTo(target)
    temp.delete()
    val r = MediaMetadataRetriever()
    val duration = try {
        r.setDataSource(target.absolutePath)
        r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
    } catch (e: RuntimeException) {
        target.delete()
        throw e
    } finally {
        runCatching { r.release() }
    }
    val title = AppGraph.files.displayName(uri)?.substringBeforeLast('.') ?: Recordings.defaultTitle(context)
    Recordings.add(target, duration, title)
}

/**
 * Voice recorder: records with the screen off, pause, bookmarks, playback; optional AI transcript
 * and summary. Recordings stay on the device unless the person asks for a transcript.
 */
@Composable
fun RecorderScreen(action: String?, onBack: () -> Unit) {
    val context = LocalContext.current
    val haptics = LocalHaptics.current
    val snackbar = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    val state by RecorderController.state.collectAsState()
    val recordings by AppGraph.library.recordings.collectAsState(initial = null)
    var openId by rememberSaveable { mutableStateOf<Long?>(null) }
    val failed = stringResource(R.string.recorder_failed)
    val cantRead = stringResource(R.string.error_cant_read_file)
    val mic = rememberPermissionRequester(Manifest.permission.RECORD_AUDIO, R.string.permission_mic_title, R.string.permission_mic_body, Icons.Rounded.Mic)

    fun start() = mic.request {
        haptics.capture()
        runCatching { RecorderController.start(context) }.onFailure { scope.launch { snackbar.showSnackbar(failed) } }
    }
    fun import(uri: Uri) {
        scope.launch {
            runCatching { importAudio(context, uri) }.onSuccess { openId = it }.onFailure { snackbar.showSnackbar(cantRead) }
        }
    }

    val audio = rememberDocumentPicker(arrayOf("audio/*"), multiple = false) { it.firstOrNull()?.let(::import) }
    var handled by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        AppGraph.inbox.takeFiles(ToolId.Recorder).firstOrNull()?.let(::import)
        if (!handled) {
            handled = true
            when (ToolActions.name(action)) {
                ToolActions.RECORD -> if (!RecorderController.state.value.active) start()
                ToolActions.RECORDING -> openId = ToolActions.argument(action)?.toLongOrNull()
            }
        }
    }
    LaunchedEffect(Unit) {
        RecorderController.finished.collect { id -> if (id > 0) { haptics.success(); openId = id } else snackbar.showSnackbar(failed) }
    }

    val open = recordings?.firstOrNull { it.id == openId }
    if (open != null) {
        RecordingDetail(open) { openId = null }
        return
    }

    ToolScaffold(
        title = stringResource(R.string.tool_recorder),
        onBack = onBack,
        actions = { IconButton(onClick = { audio.pick() }) { Icon(Icons.Rounded.AudioFile, stringResource(R.string.recorder_import)) } },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (state.active) LivePanel(state) else {
                GradientButton(stringResource(R.string.recorder_start), { start() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Mic)
            }
            val list = recordings.orEmpty()
            if (recordings != null && list.isEmpty() && !state.active) {
                EmptyState(Icons.Rounded.GraphicEq, stringResource(R.string.recorder_empty_title), stringResource(R.string.recorder_empty_body))
            }
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(list, key = { it.id }) { r ->
                    SnapdeftCard(Modifier.fillMaxWidth().animateItem(), onClick = { openId = r.id }) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            IconTile(Icons.Rounded.GraphicEq, size = 40.dp)
                            Column(Modifier.weight(1f)) {
                                Text(r.title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    listOfNotNull(clock(r.durationMs), if (r.transcriptJson != null) stringResource(R.string.recorder_has_transcript) else null).joinToString(" · "),
                                    style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2,
                                )
                            }
                        }
                    }
                }
                item { Box(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) }
            }
        }
    }
}

@Composable
private fun LivePanel(state: RecordingState) {
    val context = LocalContext.current
    val haptics = LocalHaptics.current
    var elapsed by remember { mutableLongStateOf(RecorderController.elapsedMs()) }
    var confirm by remember { mutableStateOf(false) }
    val levels = remember { mutableStateListOf<Float>() }
    LaunchedEffect(state.paused) {
        while (true) {
            elapsed = RecorderController.elapsedMs()
            if (!state.paused) {
                levels.add(RecorderController.level())
                if (levels.size > 44) levels.removeAt(0)
            }
            delay(100)
        }
    }
    SnapdeftCard(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!state.paused) LiveDot()
                Text(stringResource(if (state.paused) R.string.recorder_paused else R.string.recorder_recording), color = Snapdeft.colors.ink2)
            }
            Text(clock(elapsed), style = MaterialTheme.typography.displaySmall.copy(fontFamily = FontFamily.Monospace))
            Row(Modifier.fillMaxWidth().height(56.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterHorizontally)) {
                levels.forEach { Box(Modifier.width(4.dp).height((6 + it * 50).dp).clip(RoundedCornerShape(2.dp)).background(Snapdeft.colors.accent)) }
            }
            if (state.bookmarks.isNotEmpty()) Text(state.bookmarks.takeLast(4).joinToString(" · ") { clock(it) }, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlineButton(
                    stringResource(if (state.paused) R.string.recorder_resume else R.string.recorder_pause),
                    { haptics.tick(); RecorderController.send(context, if (state.paused) RecorderService.RESUME else RecorderService.PAUSE) },
                    Modifier.weight(1f), icon = if (state.paused) Icons.Rounded.Mic else Icons.Rounded.Pause,
                )
                OutlineButton(stringResource(R.string.recorder_mark), { haptics.tick(); RecorderController.bookmark() }, Modifier.weight(1f), icon = Icons.Rounded.BookmarkAdd)
            }
            GradientButton(stringResource(R.string.recorder_stop_save), { RecorderController.send(context, RecorderService.STOP) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Stop)
            TextButton(onClick = { confirm = true }) { Text(stringResource(R.string.recorder_discard), color = Snapdeft.colors.danger) }
        }
    }
    if (confirm) ConfirmDelete(R.string.recorder_discard_title, { confirm = false }) { confirm = false; RecorderController.send(context, RecorderService.DISCARD) }
}

@Composable
private fun ConfirmDelete(title: Int, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(title)) },
        text = { Text(stringResource(R.string.recorder_delete_body)) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

private val summaryKinds = listOf("note" to R.string.recorder_kind_note, "meeting" to R.string.recorder_kind_meeting, "lecture" to R.string.recorder_kind_lecture)

@Composable
private fun RecordingDetail(r: RecordingEntity, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val nav = LocalAppNavigator.current
    val snackbar = LocalSnackbarHostState.current
    val saver = rememberFileSaver(ToolId.Recorder)
    val gate = rememberAiGate()
    var title by remember(r.id) { mutableStateOf(r.title) }
    var busy by remember { mutableStateOf<Int?>(null) }
    var kind by rememberSaveable { mutableStateOf("note") }
    var deleting by remember { mutableStateOf(false) }
    val transcript = remember(r.transcriptJson) { r.transcriptJson?.let { runCatching { json.decodeFromString<TranscribeResponse>(it) }.getOrNull() } }
    val summary = remember(r.summaryJson) { r.summaryJson?.let { runCatching { json.decodeFromString<SummarizeResponse>(it) }.getOrNull() } }
    val nothing = stringResource(R.string.recorder_no_speech)
    val copied = stringResource(R.string.action_copied)
    val leave = {
        if (title.isNotBlank() && title != r.title) AppGraph.appScope.launch { Recordings.rename(r, title.trim()) }
        onBack()
    }
    androidx.activity.compose.BackHandler(onBack = leave)

    // Runs in the app's scope: the paid-for result is kept even if this screen is closed.
    fun ai(label: Int, feature: AiFeature, work: suspend (RecordingEntity) -> RecordingEntity?) = gate.run(feature) {
        busy = label
        AppGraph.appScope.launch(Dispatchers.Main) {
            try {
                val dao = AppGraph.library.recordingDao
                val fresh = dao.get(r.id) ?: return@launch
                val updated = work(fresh)
                if (updated == null) snackbar.showSnackbar(nothing)
                else dao.get(r.id)?.let { dao.update(it.copy(transcriptJson = updated.transcriptJson, summaryJson = updated.summaryJson)) }
            } catch (e: Throwable) {
                snackbar.showAiFailure(e, context, nav)
            } finally {
                busy = null
            }
        }
    }

    ToolScaffold(
        title = stringResource(R.string.recorder_detail),
        onBack = leave,
        actions = { IconButton(onClick = { deleting = true }) { Icon(Icons.Rounded.Delete, stringResource(R.string.action_delete)) } },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            OutlinedTextField(title, { title = it }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.recorder_name)) }, singleLine = true, shape = RoundedCornerShape(12.dp))
            Player(r)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                fun item() = File(r.filePath).let { f -> SaveItem(f, "${title.ifBlank { "recording" }.replace(Regex("[\\\\/:*?\"<>|]"), "_").take(60)}.${f.extension}", AppGraph.files.mimeFromName(f.name) ?: "audio/mp4") }
                OutlineButton(stringResource(R.string.action_save), { saver.save(item()) }, Modifier.weight(1f))
                OutlineButton(stringResource(R.string.action_share), { saver.share(listOf(item())) }, Modifier.weight(1f))
            }
            busy?.let {
                Text(stringResource(it), color = Snapdeft.colors.ink2)
                LinearProgressIndicator(Modifier.fillMaxWidth())
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.recorder_transcript), style = MaterialTheme.typography.titleMedium)
                AiBadge()
            }
            if (transcript == null) {
                Text(stringResource(R.string.recorder_transcribe_note), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                GradientButton(stringResource(R.string.recorder_transcribe), {
                    ai(R.string.recorder_transcribing, AiFeature.Transcription) { rec ->
                        val f = File(rec.filePath)
                        val result = AppGraph.api.transcribe(f, AppGraph.files.mimeFromName(f.name) ?: "audio/mp4", durationSec = ceil(rec.durationMs / 1000.0).toInt().coerceAtLeast(1))
                        if (result.text.isBlank()) null else rec.copy(transcriptJson = json.encodeToString(TranscribeResponse.serializer(), result))
                    }
                }, Modifier.fillMaxWidth(), enabled = busy == null, height = 48.dp)
            } else {
                if (summary == null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        summaryKinds.forEach { (id, label) -> FilterChip(kind == id, { kind = id }, { Text(stringResource(label)) }) }
                    }
                    GradientButton(stringResource(R.string.recorder_summarise), {
                        ai(R.string.recorder_summarising, AiFeature.Summaries) { rec ->
                            val s = AppGraph.api.summarize(SummarizeRequest(transcript.text, kind, transcript.segments.takeIf { it.isNotEmpty() }))
                            rec.copy(summaryJson = json.encodeToString(SummarizeResponse.serializer(), s))
                        }
                    }, Modifier.fillMaxWidth(), enabled = busy == null, height = 48.dp)
                } else SummaryCard(summary)
                val full = if (transcript.segments.isEmpty()) transcript.text else transcript.segments.joinToString("\n\n") { s ->
                    listOfNotNull(clock((s.start * 1000).toLong()), s.speaker).joinToString(" · ") + "\n" + s.text
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { QrActions.copy(context, full); scope.launch { snackbar.showSnackbar(copied) } }) { Text(stringResource(R.string.action_copy)) }
                    TextButton(onClick = { QrActions.share(context, full) }) { Text(stringResource(R.string.action_share)) }
                }
                SelectionContainer { Text(full, style = MaterialTheme.typography.bodyMedium) }
                Text(stringResource(R.string.recorder_ai_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            }
        }
    }
    if (deleting) ConfirmDelete(R.string.recorder_delete_title, { deleting = false }) {
        deleting = false
        AppGraph.appScope.launch { Recordings.delete(r) }
        onBack()
    }
}

@Composable
private fun SummaryCard(s: SummarizeResponse) {
    SnapdeftCard(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(s.title.ifBlank { stringResource(R.string.recorder_summary) }, style = MaterialTheme.typography.titleMedium)
            Text(s.summary, style = MaterialTheme.typography.bodyMedium)
            s.keyPoints.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
            if (s.actionItems.isNotEmpty()) {
                Text(stringResource(R.string.recorder_actions), style = MaterialTheme.typography.titleSmall)
                s.actionItems.forEach { Text("• " + listOfNotNull(it.task, it.owner, it.due).joinToString(" · "), style = MaterialTheme.typography.bodyMedium) }
            }
        }
    }
}

@Composable
private fun Player(r: RecordingEntity) {
    val player = remember(r.id) { MediaPlayer() }
    var ready by remember(r.id) { mutableStateOf(false) }
    var playing by remember(r.id) { mutableStateOf(false) }
    var position by remember(r.id) { mutableFloatStateOf(0f) }
    var dragging by remember(r.id) { mutableStateOf(false) }
    DisposableEffect(r.id) {
        player.setOnPreparedListener { ready = true }
        player.setOnCompletionListener { playing = false; position = 0f }
        runCatching { player.setDataSource(r.filePath); player.prepareAsync() }
        onDispose { player.release() }
    }
    LaunchedEffect(playing) {
        while (playing) {
            if (!dragging) position = runCatching { player.currentPosition.toFloat() }.getOrDefault(position)
            delay(200)
        }
    }
    fun seek(ms: Float) { position = ms; if (ready) player.seekTo(ms.toInt()) }
    SnapdeftCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).background(Snapdeft.colors.accent).clickable(enabled = ready) {
                    if (playing) player.pause() else player.start()
                    playing = !playing
                },
                contentAlignment = Alignment.Center,
            ) {
                Icon(if (playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, stringResource(if (playing) R.string.recorder_pause else R.string.recorder_play), tint = Snapdeft.colors.onAccent)
            }
            Slider(
                position.coerceIn(0f, r.durationMs.coerceAtLeast(1).toFloat()), { dragging = true; position = it },
                Modifier.weight(1f).padding(horizontal = 12.dp), enabled = ready,
                onValueChangeFinished = { dragging = false; seek(position) }, valueRange = 0f..r.durationMs.coerceAtLeast(1).toFloat(),
            )
            Text("${clock(position.toLong())} / ${clock(r.durationMs)}", style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
        val marks = Recordings.bookmarks(r)
        if (marks.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            marks.take(4).forEach { AssistChip({ seek(it.toFloat()) }, { Text(clock(it)) }) }
        }
    }
}
