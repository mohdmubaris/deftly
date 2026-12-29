package com.snapdeft.features.background

import android.graphics.Bitmap
import android.graphics.PointF
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.automirrored.rounded.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.BusyOverlay
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.MediaKind
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberMediaPicker
import kotlinx.coroutines.launch
import kotlin.math.min

private enum class EditTab(val label: Int) {
    Background(R.string.background_tab_background),
    Effects(R.string.background_tab_effects),
    Canvas(R.string.background_tab_canvas),
    Refine(R.string.background_tab_refine),
}

/**
 * Background remover: on-device ML Kit subject segmentation by default (free, unlimited), an
 * optional AI cut-out, backgrounds, shadows, sticker outline, canvas presets, an erase/restore
 * brush and batches of up to 30 photos.
 */
@Composable
fun BackgroundScreen(action: String?, onBack: () -> Unit) {
    val vm: BackgroundViewModel = viewModel()
    val nav = LocalAppNavigator.current
    val snackbar = LocalSnackbarHostState.current
    val saver = rememberFileSaver(ToolId.Background)
    val aiGate = rememberAiGate()
    val scope = rememberCoroutineScope()
    var upsell by remember { mutableStateOf(false) }
    var tab by rememberSaveable { mutableStateOf(EditTab.Background) }

    val picker = rememberMediaPicker(MediaKind.Images, multiple = true) { vm.add(it) }
    val bgPicker = rememberMediaPicker(MediaKind.Images, multiple = false) { it.firstOrNull()?.let(vm::setImageBackground) }

    LaunchedEffect(Unit) {
        val handed = AppGraph.inbox.takeFiles(ToolId.Background)
        if (handed.isNotEmpty()) vm.add(handed)
    }
    LaunchedEffect(vm) {
        vm.eventFlow.collect { e ->
            when (e) {
                is BgEvent.Message -> snackbar.showSnackbar(e.text)
                BgEvent.Upsell -> upsell = true
            }
        }
    }

    fun saveTargets(all: Boolean, share: Boolean = false) {
        val targets = if (all) vm.readyItems else listOfNotNull(vm.selected?.takeIf { it.state == ItemState.Ready })
        if (targets.isEmpty()) return
        scope.launch {
            val files = vm.export(targets)
            if (share) saver.share(files) else saver.saveAll(files)
        }
    }

    ToolScaffold(
        title = stringResource(R.string.tool_background),
        onBack = onBack,
        actions = {
            if (vm.items.isNotEmpty()) {
                IconButton(onClick = { picker.pick() }) { Icon(Icons.Rounded.AddPhotoAlternate, stringResource(R.string.background_add_more)) }
                IconButton(onClick = { saveTargets(all = false, share = true) }, enabled = vm.selected?.state == ItemState.Ready) {
                    Icon(Icons.Rounded.Share, stringResource(R.string.background_share))
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            if (vm.items.isEmpty()) {
                EmptyIntro(
                    aiMode = vm.aiMode,
                    onAiMode = { on -> if (on) aiGate.run(AiFeature.RemoteBackgroundRemoval) { vm.aiMode = true } else vm.aiMode = false },
                    onPick = { picker.pick() },
                )
            } else {
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(bottom = 16.dp)) {
                    PreviewArea(vm, refine = tab == EditTab.Refine)
                    BatchStrip(vm)
                    TabChips(tab) { tab = it }
                    Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        when (tab) {
                            EditTab.Background -> BackgroundTab(
                                vm,
                                onPickPhoto = { bgPicker.pick() },
                                onGenerate = { prompt, style -> aiGate.run(AiFeature.AiBackgrounds) { vm.generateBackground(prompt, style) } },
                            )
                            EditTab.Effects -> EffectsTab(vm)
                            EditTab.Canvas -> CanvasTab(vm)
                            EditTab.Refine -> RefineTab(vm)
                        }
                        vm.selected?.let { item ->
                            if (!item.usedAi && item.state != ItemState.Working) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    TextButton(onClick = { aiGate.run(AiFeature.RemoteBackgroundRemoval) { vm.redoWithAi(item) } }) {
                                        Icon(Icons.Rounded.AutoAwesome, null, Modifier.size(18.dp))
                                        Spacer(Modifier.size(6.dp))
                                        Text(stringResource(R.string.background_redo_ai))
                                    }
                                    AiBadge()
                                }
                            }
                        }
                        Text(
                            stringResource(if (vm.style.transparent) R.string.background_format_png else R.string.background_format_jpg) +
                                if (vm.items.size > 1) " · " + stringResource(R.string.background_style_note) else "",
                            style = MaterialTheme.typography.bodySmall,
                            color = Snapdeft.colors.ink2,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            GradientButton(
                                stringResource(R.string.background_save),
                                { saveTargets(all = false) },
                                Modifier.weight(1f),
                                enabled = vm.selected?.state == ItemState.Ready,
                            )
                            if (vm.items.size > 1) {
                                OutlineButton(
                                    stringResource(R.string.background_save_all),
                                    { saveTargets(all = true) },
                                    Modifier.weight(1f),
                                    enabled = vm.readyItems.isNotEmpty(),
                                )
                            }
                        }
                    }
                }
            }
            vm.busy?.let { BusyOverlay(it) }
        }
    }

    if (upsell) {
        AlertDialog(
            onDismissRequest = { upsell = false },
            icon = { Icon(Icons.Rounded.AutoAwesome, null, tint = Snapdeft.colors.accent) },
            title = { Text(stringResource(R.string.background_upsell_title)) },
            text = { Text(stringResource(R.string.background_upsell_body)) },
            confirmButton = { TextButton(onClick = { upsell = false; nav.openSettings("plans") }) { Text(stringResource(R.string.background_see_plans)) } },
            dismissButton = { TextButton(onClick = { upsell = false }) { Text(stringResource(R.string.action_not_now)) } },
        )
    }
}

@Composable
private fun EmptyIntro(aiMode: Boolean, onAiMode: (Boolean) -> Unit, onPick: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        EmptyState(
            icon = Icons.Rounded.ContentCut,
            title = stringResource(R.string.background_empty_title),
            body = stringResource(R.string.background_empty_body),
        )
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, Snapdeft.colors.line),
        ) {
            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(stringResource(R.string.background_mode_ai), style = MaterialTheme.typography.titleSmall)
                        AiBadge()
                    }
                    Text(stringResource(R.string.background_mode_ai_desc), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
                Switch(checked = aiMode, onCheckedChange = onAiMode)
            }
        }
        GradientButton(stringResource(R.string.background_pick), onPick, Modifier.fillMaxWidth(), icon = Icons.Rounded.AddPhotoAlternate)
    }
}

// ---------------------------------------------------------------- Preview + refine brush

private fun DrawScope.checkerboard(cell: Float = 12.dp.value * density) {
    val light = Color(0xFFF0EDE8)
    val dark = Color(0xFFE2DED7)
    drawRect(light)
    var y = 0f
    var row = 0
    while (y < size.height) {
        var x = if (row % 2 == 0) 0f else cell
        while (x < size.width) {
            drawRect(dark, Offset(x, y), Size(cell, cell))
            x += cell * 2
        }
        y += cell
        row++
    }
}

/** Fit rect of an image of [w]×[h] inside the canvas. */
private fun fit(canvas: Size, w: Int, h: Int): Pair<Offset, Float> {
    val s = min(canvas.width / w, canvas.height / h)
    return Offset((canvas.width - w * s) / 2f, (canvas.height - h * s) / 2f) to s
}

@Composable
private fun PreviewArea(vm: BackgroundViewModel, refine: Boolean) {
    var erase by rememberSaveable { mutableStateOf(true) }
    var brush by rememberSaveable { mutableFloatStateOf(28f) }
    val item = vm.selected
    Box(
        Modifier.padding(horizontal = 20.dp, vertical = 8.dp).fillMaxWidth().aspectRatio(1f)
            .clip(RoundedCornerShape(16.dp)).border(1.dp, Snapdeft.colors.line, RoundedCornerShape(16.dp)),
        contentAlignment = Alignment.Center,
    ) {
        val preview = vm.preview
        val ps = vm.previewSource
        val pm = vm.previewMask
        when {
            item == null -> Unit
            item.state == ItemState.Failed -> FailedPanel(item, onRetry = { vm.retry(item) })
            item.state != ItemState.Ready || preview == null || ps == null || pm == null -> CircularProgressIndicator(color = Snapdeft.colors.accent)
            refine -> {
                val psImage = remember(ps) { ps.asImageBitmap() }
                var last by remember { mutableStateOf<PointF?>(null) }
                Canvas(
                    Modifier.fillMaxSize().pointerInput(ps, erase, brush) {
                        detectDragGestures(
                            onDragStart = { o ->
                                val (origin, s) = fit(Size(size.width.toFloat(), size.height.toFloat()), ps.width, ps.height)
                                val p = PointF((o.x - origin.x) / s, (o.y - origin.y) / s)
                                vm.beginStroke()
                                vm.stroke(p, p, brush / s, erase)
                                last = p
                            },
                            onDrag = { change, _ ->
                                val (origin, s) = fit(Size(size.width.toFloat(), size.height.toFloat()), ps.width, ps.height)
                                val p = PointF((change.position.x - origin.x) / s, (change.position.y - origin.y) / s)
                                vm.stroke(last ?: p, p, brush / s, erase)
                                last = p
                                change.consume()
                            },
                            onDragEnd = { last = null; vm.endStroke() },
                            onDragCancel = { last = null; vm.endStroke() },
                        )
                    },
                ) {
                    if (vm.maskVersion < 0) return@Canvas // read so each brush dab redraws
                    checkerboard()
                    val (origin, s) = fit(size, ps.width, ps.height)
                    val dstSize = IntSize((ps.width * s).toInt(), (ps.height * s).toInt())
                    val dstOff = IntOffset(origin.x.toInt(), origin.y.toInt())
                    // Faint original so the user can see what to restore.
                    drawImage(psImage, dstOffset = dstOff, dstSize = dstSize, alpha = 0.3f)
                    drawIntoCanvasCutout(ps, pm, dstOff, dstSize)
                }
            }
            else -> {
                val img = remember(preview) { preview.asImageBitmap() }
                Canvas(Modifier.fillMaxSize()) {
                    checkerboard()
                    val (origin, s) = fit(size, img.width, img.height)
                    drawImage(img, dstOffset = IntOffset(origin.x.toInt(), origin.y.toInt()), dstSize = IntSize((img.width * s).toInt(), (img.height * s).toInt()))
                }
            }
        }
    }
    if (refine && item?.state == ItemState.Ready) {
        Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(R.string.background_refine_hint), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(erase, { erase = true }, { Text(stringResource(R.string.background_brush_erase)) })
                FilterChip(!erase, { erase = false }, { Text(stringResource(R.string.background_brush_restore)) })
                Spacer(Modifier.weight(1f))
                IconButton(onClick = vm::undo, enabled = vm.canUndo) { Icon(Icons.AutoMirrored.Rounded.Undo, stringResource(R.string.background_undo)) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.background_brush_size), style = MaterialTheme.typography.labelLarge)
                Slider(brush, { brush = it }, valueRange = 8f..80f, modifier = Modifier.weight(1f))
            }
        }
    }
}

/** Draws source pixels where the mask is opaque (cheap: rebuilt per frame at preview size). */
private fun DrawScope.drawIntoCanvasCutout(source: Bitmap, mask: Bitmap, off: IntOffset, dst: IntSize) {
    val cut = BackgroundEngine.cutout(source, mask)
    drawImage(cut.asImageBitmap(), dstOffset = off, dstSize = dst)
}

@Composable
private fun FailedPanel(item: BgItem, onRetry: () -> Unit) {
    Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(Icons.Rounded.ErrorOutline, null, tint = Snapdeft.colors.danger, modifier = Modifier.size(32.dp))
        Text(item.error ?: stringResource(R.string.background_failed), style = MaterialTheme.typography.bodyMedium)
        TextButton(onClick = onRetry) {
            Icon(Icons.Rounded.Refresh, null, Modifier.size(18.dp))
            Spacer(Modifier.size(6.dp))
            Text(stringResource(R.string.background_retry))
        }
    }
}

@Composable
private fun BatchStrip(vm: BackgroundViewModel) {
    if (vm.items.size <= 1) return
    LazyRow(
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 20.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(vm.items, key = { it.id }) { item ->
            val selected = item.id == vm.selectedId
            Box(
                Modifier.size(64.dp).clip(RoundedCornerShape(10.dp))
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .border(if (selected) 2.dp else 1.dp, if (selected) Snapdeft.colors.accent else Snapdeft.colors.line, RoundedCornerShape(10.dp))
                    .clickable(role = Role.Tab) { vm.select(item.id) },
                contentAlignment = Alignment.Center,
            ) {
                val thumb = item.thumb
                when {
                    thumb != null -> Image(thumb.asImageBitmap(), item.name, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                    item.state == ItemState.Failed -> Icon(Icons.Rounded.ErrorOutline, stringResource(R.string.background_status_failed), tint = Snapdeft.colors.danger)
                    item.state == ItemState.Working -> CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                    else -> Icon(Icons.Rounded.Image, stringResource(R.string.background_status_waiting), tint = Snapdeft.colors.ink2)
                }
                if (selected) {
                    Box(
                        Modifier.align(Alignment.TopEnd).padding(2.dp).size(20.dp).clip(CircleShape)
                            .background(MaterialTheme.colorScheme.surface).clickable(role = Role.Button) { vm.remove(item) },
                        contentAlignment = Alignment.Center,
                    ) { Icon(Icons.Rounded.Close, stringResource(R.string.background_remove_item), Modifier.size(14.dp)) }
                }
            }
        }
    }
}

@Composable
private fun TabChips(tab: EditTab, onTab: (EditTab) -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        EditTab.entries.forEach { t -> FilterChip(t == tab, { onTab(t) }, { Text(stringResource(t.label)) }) }
    }
}

// ---------------------------------------------------------------- Tabs

private val swatches = listOf(
    0xFFFFFFFF, 0xFFF7F5F1, 0xFF1C1A17, 0xFFC8283A, 0xFF2357D6, 0xFF0E7F74, 0xFF8A6200, 0xFF7442D8, 0xFFFFE6D8, 0xFFDDEBFF,
).map { it.toInt() }

private val gradients = listOf(
    0xFFFFE6D8 to 0xFFC8283A,
    0xFFDDEBFF to 0xFF2357D6,
    0xFFDDF5E6 to 0xFF0E7F74,
    0xFFF7F5F1 to 0xFFB8B2A8,
    0xFF252321 to 0xFF141312,
).map { it.first.toInt() to it.second.toInt() }

@Composable
private fun BackgroundTab(vm: BackgroundViewModel, onPickPhoto: () -> Unit, onGenerate: (String, String) -> Unit) {
    val style = vm.style
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(
            BgKind.Transparent to R.string.background_bg_transparent,
            BgKind.Color to R.string.background_bg_color,
            BgKind.Gradient to R.string.background_bg_gradient,
            BgKind.Image to R.string.background_bg_image,
            BgKind.Blur to R.string.background_bg_blur,
        ).forEach { (kind, label) ->
            FilterChip(style.kind == kind, {
                if (kind == BgKind.Image && style.imageFile == null) onPickPhoto() else vm.updateStyle { it.copy(kind = kind) }
            }, { Text(stringResource(label)) })
        }
    }
    when (style.kind) {
        BgKind.Color -> Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            swatches.forEach { c ->
                Box(
                    Modifier.size(36.dp).clip(CircleShape).background(Color(c))
                        .border(if (style.color == c) 3.dp else 1.dp, if (style.color == c) Snapdeft.colors.accent else Snapdeft.colors.line, CircleShape)
                        .clickable(role = Role.RadioButton) { vm.updateStyle { it.copy(color = c) } },
                )
            }
        }
        BgKind.Gradient -> Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            gradients.forEach { g ->
                Box(
                    Modifier.size(36.dp).clip(CircleShape)
                        .background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(Color(g.first), Color(g.second))))
                        .border(if (style.gradient == g) 3.dp else 1.dp, if (style.gradient == g) Snapdeft.colors.accent else Snapdeft.colors.line, CircleShape)
                        .clickable(role = Role.RadioButton) { vm.updateStyle { it.copy(gradient = g) } },
                )
            }
        }
        BgKind.Image -> OutlineButton(stringResource(R.string.background_pick_bg_photo), onPickPhoto, Modifier.fillMaxWidth(), icon = Icons.Rounded.Image)
        else -> Unit
    }
    AiBackgroundCard(onGenerate)
}

@Composable
private fun AiBackgroundCard(onGenerate: (String, String) -> Unit) {
    var prompt by rememberSaveable { mutableStateOf("") }
    var aiStyle by rememberSaveable { mutableStateOf("studio") }
    Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, Snapdeft.colors.line)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.background_ai_bg_title), style = MaterialTheme.typography.titleSmall)
                AiBadge()
            }
            OutlinedTextField(
                prompt, { prompt = it.take(300) },
                placeholder = { Text(stringResource(R.string.background_ai_prompt_hint), maxLines = 2, overflow = TextOverflow.Ellipsis) },
                modifier = Modifier.fillMaxWidth(),
                maxLines = 3,
            )
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "studio" to R.string.background_ai_style_studio,
                    "nature" to R.string.background_ai_style_nature,
                    "luxury" to R.string.background_ai_style_luxury,
                    "minimal" to R.string.background_ai_style_minimal,
                    "festive" to R.string.background_ai_style_festive,
                ).forEach { (id, label) -> FilterChip(aiStyle == id, { aiStyle = id }, { Text(stringResource(label)) }) }
            }
            OutlineButton(stringResource(R.string.background_ai_generate), { onGenerate(prompt.trim(), aiStyle) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.AutoAwesome)
        }
    }
}

@Composable
private fun ToggleRow(title: String, checked: Boolean, subtitle: String? = null, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Switch) { onChange(!checked) }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
        Switch(checked = checked, onCheckedChange = null)
    }
}

@Composable
private fun EffectsTab(vm: BackgroundViewModel) {
    val s = vm.style
    ToggleRow(stringResource(R.string.background_shadow_drop), s.dropShadow) { v -> vm.updateStyle { it.copy(dropShadow = v) } }
    ToggleRow(stringResource(R.string.background_shadow_contact), s.contactShadow) { v -> vm.updateStyle { it.copy(contactShadow = v) } }
    ToggleRow(stringResource(R.string.background_outline), s.outline, stringResource(R.string.background_outline_desc)) { v -> vm.updateStyle { it.copy(outline = v) } }
}

@Composable
private fun CanvasTab(vm: BackgroundViewModel) {
    val s = vm.style
    ToggleRow(stringResource(R.string.background_crop_subject), s.cropToSubject) { v -> vm.updateStyle { it.copy(cropToSubject = v) } }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf(
            CanvasPreset.Original to R.string.background_canvas_original,
            CanvasPreset.Square to R.string.background_canvas_square,
            CanvasPreset.Portrait to R.string.background_canvas_portrait,
            CanvasPreset.Story to R.string.background_canvas_story,
            CanvasPreset.Product to R.string.background_canvas_product,
        ).forEach { (preset, label) ->
            FilterChip(s.canvas == preset, { vm.updateStyle { it.copy(canvas = preset) } }, { Text(stringResource(label)) })
        }
    }
}

@Composable
@Suppress("UNUSED_PARAMETER")
private fun RefineTab(vm: BackgroundViewModel) {
    // The brush controls live under the preview (see PreviewArea).
    Spacer(Modifier.height(0.dp))
}
