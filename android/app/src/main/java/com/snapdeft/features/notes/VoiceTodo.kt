package com.snapdeft.features.notes

import android.Manifest
import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Checkbox
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.BannerTone
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.network.ApiException
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberPermissionRequester
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import kotlin.math.ceil

/** Editable row on the review screen. */
private data class ReviewItem(
    val selected: Boolean,
    val title: String,
    val notes: String,
    val dueAt: Long?,
    val hasTime: Boolean,
    val priority: Int,
)

private sealed interface VoiceState {
    data object Idle : VoiceState
    data object Recording : VoiceState
    data object Working : VoiceState
    data class Review(val summary: String) : VoiceState
    data class Failed(val message: String, val upsell: Boolean) : VoiceState
}

private const val MAX_RECORD_MS = 10 * 60 * 1000L

/** Simple AAC/m4a recorder for short voice notes. */
private class VoiceRecorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    var file: File? = null
        private set

    fun start() {
        val out = File(context.cacheDir, "voice_todo_${System.currentTimeMillis()}.m4a")
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else @Suppress("DEPRECATION") MediaRecorder()
        r.setAudioSource(MediaRecorder.AudioSource.MIC)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        r.setAudioEncodingBitRate(64_000)
        r.setAudioSamplingRate(44_100)
        r.setAudioChannels(1)
        r.setOutputFile(out.absolutePath)
        r.prepare()
        r.start()
        recorder = r
        file = out
    }

    fun level(): Float = runCatching { (recorder?.maxAmplitude ?: 0) / 32767f }.getOrDefault(0f).coerceIn(0f, 1f)

    /** Stops and returns the file, or null if nothing usable was recorded. */
    fun stop(): File? {
        val r = recorder ?: return null
        recorder = null
        val ok = runCatching { r.stop() }.isSuccess
        r.release()
        return if (ok) file else { file?.delete(); null }
    }

    fun discard() {
        stop()?.delete()
    }
}

/** ✦ Voice → to-dos: record, transcribe, extract to-dos (1 AI credit), review, save. */
@Composable
internal fun VoiceTodoSheet(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val haptics = LocalHaptics.current
    val snackbar = LocalSnackbarHostState.current
    val nav = LocalAppNavigator.current
    val gate = rememberAiGate()
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val recorder = remember { VoiceRecorder(context) }
    var state by remember { mutableStateOf<VoiceState>(VoiceState.Idle) }
    var startedAt by remember { mutableLongStateOf(0L) }
    var elapsed by remember { mutableLongStateOf(0L) }
    val levels = remember { mutableStateListOf<Float>() }
    val items = remember { mutableStateListOf<ReviewItem>() }
    val mic = rememberPermissionRequester(
        permission = Manifest.permission.RECORD_AUDIO,
        rationaleTitle = R.string.permission_mic_title,
        rationaleBody = R.string.permission_mic_body,
        icon = Icons.Rounded.Mic,
    )
    val nothingHeard = stringResource(R.string.notes_voice_nothing)
    val noTodos = stringResource(R.string.notes_voice_no_todos)
    val upsellText = stringResource(R.string.notes_voice_no_credits)

    DisposableEffect(Unit) { onDispose { recorder.discard() } }

    fun process(file: File, durationMs: Long) {
        state = VoiceState.Working
        scope.launch {
            try {
                val seconds = ceil(durationMs / 1000.0).toInt().coerceAtLeast(1)
                val transcript = AppGraph.api.transcribe(file, "audio/mp4", durationSec = seconds).text.trim()
                if (transcript.isEmpty()) {
                    state = VoiceState.Failed(nothingHeard, false); return@launch
                }
                val result = AppGraph.api.aiTasks(transcript)
                items.clear()
                items.addAll(
                    result.tasks.filter { it.title.isNotBlank() }.map { t ->
                        val due = DueDates.parseIso(t.due)
                        ReviewItem(true, t.title.trim(), t.notes.orEmpty().trim(), due?.first, (due?.second ?: false) && !t.allDay, Priority.fromApi(t.priority))
                    },
                )
                state = if (items.isEmpty()) VoiceState.Failed(noTodos, false) else VoiceState.Review(result.summary.text)
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                val upsell = e.code == ApiException.CODE_FORBIDDEN || e.code == ApiException.CODE_RATE_LIMITED
                state = VoiceState.Failed(if (upsell) upsellText else e.userMessage(context), upsell)
            } catch (e: Exception) {
                state = VoiceState.Failed(e.userMessage(context), false)
            } finally {
                file.delete()
            }
        }
    }

    fun stopAndProcess() {
        val duration = System.currentTimeMillis() - startedAt
        val file = recorder.stop()
        haptics.confirm()
        if (file == null || duration < 800) {
            file?.delete()
            state = VoiceState.Failed(nothingHeard, false)
        } else {
            process(file, duration)
        }
    }

    fun startRecording() {
        gate.run(AiFeature.Transcription) {
            mic.request {
                runCatching { recorder.start() }
                    .onSuccess {
                        haptics.capture()
                        startedAt = System.currentTimeMillis()
                        elapsed = 0
                        levels.clear()
                        state = VoiceState.Recording
                    }
                    .onFailure { state = VoiceState.Failed(it.userMessage(context), false) }
            }
        }
    }

    LaunchedEffect(state) {
        if (state != VoiceState.Recording) return@LaunchedEffect
        while (true) {
            delay(100)
            elapsed = System.currentTimeMillis() - startedAt
            levels.add(recorder.level())
            if (levels.size > 48) levels.removeAt(0)
            if (elapsed >= MAX_RECORD_MS) { stopAndProcess(); break }
        }
    }

    ModalBottomSheet(onDismissRequest = { if (state != VoiceState.Working) onDismiss() }, sheetState = sheet) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).imePadding().navigationBarsPadding().padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.notes_voice_title), style = MaterialTheme.typography.titleLarge)
                AiBadge()
            }
            when (val s = state) {
                VoiceState.Idle -> {
                    Text(stringResource(R.string.notes_voice_intro), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                    Text(stringResource(R.string.notes_voice_cost), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    GradientButton(stringResource(R.string.notes_voice_start), { startRecording() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Mic)
                }
                VoiceState.Recording -> {
                    Text(formatElapsed(elapsed), style = MaterialTheme.typography.headlineMedium.copy(fontFamily = FontFamily.Monospace))
                    LevelBars(levels)
                    Text(stringResource(R.string.notes_voice_hint), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    GradientButton(stringResource(R.string.notes_voice_stop), { stopAndProcess() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Stop)
                }
                VoiceState.Working -> {
                    Text(stringResource(R.string.notes_voice_working), style = MaterialTheme.typography.bodyMedium)
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                }
                is VoiceState.Failed -> {
                    InfoBanner(
                        s.message,
                        tone = if (s.upsell) BannerTone.Info else BannerTone.Error,
                        actionText = if (s.upsell) stringResource(R.string.notes_see_plans) else null,
                        onAction = if (s.upsell) { { onDismiss(); nav.openSettings("plans") } } else null,
                    )
                    TextButton(onClick = { state = VoiceState.Idle }) { Text(stringResource(R.string.action_retry)) }
                }
                is VoiceState.Review -> {
                    if (s.summary.isNotBlank()) Text(s.summary, style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                    Text(stringResource(R.string.notes_voice_review), style = MaterialTheme.typography.titleSmall)
                    items.forEachIndexed { i, item ->
                        Row(verticalAlignment = Alignment.Top) {
                            Checkbox(item.selected, { items[i] = item.copy(selected = it) })
                            Column(Modifier.weight(1f)) {
                                OutlinedTextField(item.title, { items[i] = item.copy(title = it) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                val meta = listOfNotNull(
                                    dueLabel(TodoEntity(title = item.title, dueAt = item.dueAt, hasTime = item.hasTime)),
                                    stringResource(
                                        when (item.priority) {
                                            Priority.HIGH -> R.string.notes_priority_high
                                            Priority.LOW -> R.string.notes_priority_low
                                            else -> R.string.notes_priority_medium
                                        },
                                    ),
                                    item.notes.takeIf { it.isNotBlank() },
                                ).joinToString(" · ")
                                Text(meta, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, modifier = Modifier.padding(top = 4.dp, bottom = 6.dp))
                            }
                        }
                    }
                    val count = items.count { it.selected && it.title.isNotBlank() }
                    GradientButton(
                        pluralStringResource(R.plurals.notes_voice_save, count, count),
                        {
                            val chosen = items.filter { it.selected && it.title.isNotBlank() }
                            scope.launch {
                                chosen.forEach {
                                    repo().saveTodo(TodoEntity(title = it.title.trim(), notes = it.notes, dueAt = it.dueAt, hasTime = it.hasTime, priority = it.priority))
                                }
                                haptics.success()
                                snackbar.showSnackbar(context.resources.getQuantityString(R.plurals.notes_voice_saved, chosen.size, chosen.size))
                                onDismiss()
                            }
                        },
                        Modifier.fillMaxWidth(),
                        enabled = count > 0,
                    )
                }
            }
        }
    }
}

/** Live input level (real data: the recorder's amplitude). */
@Composable
private fun LevelBars(levels: List<Float>) {
    Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        levels.forEach { l ->
            Box(Modifier.width(4.dp).height((6 + l * 42).dp).clip(RoundedCornerShape(2.dp)).background(Snapdeft.colors.accent))
        }
        if (levels.isEmpty()) Spacer(Modifier.size(1.dp))
    }
}

private fun formatElapsed(ms: Long): String {
    val s = ms / 1000
    return "%d:%02d".format(s / 60, s % 60)
}
