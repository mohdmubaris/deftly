package com.snapdeft.features.scanner

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft

/** Where the signature goes on the page (fractions from the top-left). */
enum class StampSpot(val x: Float, val y: Float, val label: Int) {
    BottomRight(0.55f, 0.80f, R.string.scanner_sign_bottom_right),
    BottomLeft(0.08f, 0.80f, R.string.scanner_sign_bottom_left),
    Center(0.32f, 0.45f, R.string.scanner_sign_center),
}

/**
 * Draw-your-signature dialog. Returns a transparent bitmap (ink in dark blue) cropped to the ink,
 * the chosen spot and the target page.
 */
@Composable
fun SignatureDialog(pageCount: Int, onDismiss: () -> Unit, onDone: (Bitmap, StampSpot, Int) -> Unit) {
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var current by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    var spot by remember { mutableStateOf(StampSpot.BottomRight) }
    var page by remember { mutableStateOf(pageCount - 1) }
    val ink = Color(0xFF0B2A6B)

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.scanner_sign_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Canvas(
                    Modifier.fillMaxWidth().aspectRatio(2.2f)
                        .background(Color.White, RoundedCornerShape(16.dp))
                        .border(1.dp, Snapdeft.colors.line, RoundedCornerShape(16.dp))
                        .onSizeChanged { size = it }
                        .pointerInput(Unit) {
                            detectDragGestures(
                                onDragStart = { current = listOf(it) },
                                onDrag = { change, _ -> current = current + change.position },
                                onDragEnd = { if (current.size > 1) strokes.add(current); current = emptyList() },
                            )
                        },
                ) {
                    (strokes + listOf(current)).forEach { pts ->
                        if (pts.size < 2) return@forEach
                        val p = Path().apply { moveTo(pts[0].x, pts[0].y); pts.drop(1).forEach { lineTo(it.x, it.y) } }
                        drawPath(p, ink, style = Stroke(width = 5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                    }
                }
                Text(stringResource(R.string.scanner_sign_hint), color = Snapdeft.colors.ink2)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StampSpot.entries.forEach { s ->
                        FilterChip(selected = spot == s, onClick = { spot = s }, label = { Text(stringResource(s.label)) })
                    }
                }
                if (pageCount > 1) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 2.dp)) {
                        FilterChip(selected = page == 0, onClick = { page = 0 }, label = { Text(stringResource(R.string.scanner_sign_first_page)) })
                        FilterChip(selected = page == pageCount - 1, onClick = { page = pageCount - 1 }, label = { Text(stringResource(R.string.scanner_sign_last_page)) })
                    }
                }
            }
        },
        confirmButton = {
            TextButton(enabled = strokes.isNotEmpty(), onClick = {
                renderSignature(strokes, size, ink)?.let { onDone(it, spot, page) }
            }) { Text(stringResource(R.string.scanner_sign_place)) }
        },
        dismissButton = {
            Row {
                TextButton(onClick = { strokes.clear() }) { Text(stringResource(R.string.action_clear)) }
                TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) }
            }
        },
    )
}

private fun renderSignature(strokes: List<List<Offset>>, size: IntSize, ink: Color): Bitmap? {
    val all = strokes.flatten()
    if (all.isEmpty() || size.width == 0) return null
    val pad = 12f
    val minX = (all.minOf { it.x } - pad).coerceAtLeast(0f)
    val minY = (all.minOf { it.y } - pad).coerceAtLeast(0f)
    val maxX = (all.maxOf { it.x } + pad).coerceAtMost(size.width.toFloat())
    val maxY = (all.maxOf { it.y } + pad).coerceAtMost(size.height.toFloat())
    val scale = 2f
    val bmp = Bitmap.createBitmap(((maxX - minX) * scale).toInt().coerceAtLeast(1), ((maxY - minY) * scale).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.argb((ink.alpha * 255).toInt(), (ink.red * 255).toInt(), (ink.green * 255).toInt(), (ink.blue * 255).toInt())
        style = Paint.Style.STROKE
        strokeWidth = 10f * scale / 2f
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    strokes.forEach { pts ->
        val path = android.graphics.Path()
        pts.forEachIndexed { i, o ->
            val x = (o.x - minX) * scale
            val y = (o.y - minY) * scale
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        canvas.drawPath(path, paint)
    }
    return bmp
}
