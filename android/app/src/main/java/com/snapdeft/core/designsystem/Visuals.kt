package com.snapdeft.core.designsystem

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.runtime.mutableStateOf
import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * The signature gradient (DESIGN.md v2): red → dark red, i.e. the accent → the accent mixed 50%
 * with black, so it works for custom colours too. No light red.
 */
fun signatureColors(accent: Color): List<Color> = listOf(accent, accent)

@Composable
fun signatureColors(): List<Color> = Snapdeft.colors.gradient

/** A static 135° signature gradient (tool tiles, rings, progress). */
@Composable
fun signatureBrush(): Brush = Brush.linearGradient(Snapdeft.colors.gradient)

/**
 * A 0..1 phase that loops forever (or stays at [still] under Reduce Motion). Read it only in
 * draw lambdas so the loop invalidates drawing, not composition.
 */
@Composable
fun rememberLoopPhase(durationMs: Int, reverse: Boolean = false, still: Float = 0f): State<Float> {
    if (Snapdeft.reduceMotion) return remember { mutableFloatStateOf(still) }
    val transition = rememberInfiniteTransition(label = "loop")
    return transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMs, easing = LinearEasing),
            repeatMode = if (reverse) RepeatMode.Reverse else RepeatMode.Restart,
        ),
        label = "phase",
    )
}

/** Design v3 is flat: a solid fill in the first colour (kept for call-site compatibility). */
@Composable
fun Modifier.animatedSignatureBackground(shape: Shape, colors: List<Color> = Snapdeft.colors.gradient): Modifier =
    this.clip(shape).background(colors.first())

fun DrawScope.drawPanningGradient(colors: List<Color>, phase: Float) {
    drawRect(colors.first())
}

/** Flat text colour as a brush (design v3 has no gradient text). */
@Composable
fun rememberPanningTextBrush(widthPx: Float = 600f): State<Brush> {
    val c = Snapdeft.colors.accent
    return remember(c, widthPx) { mutableStateOf<Brush>(androidx.compose.ui.graphics.SolidColor(c)) }
}

/** Design v3 removed the aurora blobs; kept as a no-op so old call sites compile. */
@Composable
fun Aurora(modifier: Modifier = Modifier, intensity: Float = 1f) {
    Box(modifier)
}

/** A card with a hairline border (design v3 replaced the rotating gradient ring). */
@Composable
fun RotatingGradientRing(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(SnapdeftRadius.card),
    thickness: Dp = 1.dp,
    innerColor: Color = MaterialTheme.colorScheme.surface,
    content: @Composable BoxScope.() -> Unit,
) {
    Box(
        modifier.clip(shape).background(innerColor).border(thickness, Snapdeft.colors.line, shape),
        content = content,
    )
}

/** A "live" dot with ripple rings (recording, scanning). */
@Composable
fun LiveDot(color: Color = Snapdeft.colors.accent, size: Dp = 10.dp, modifier: Modifier = Modifier) {
    val phase = rememberLoopPhase(1600, still = 0f)
    val reduce = Snapdeft.reduceMotion
    Box(modifier.size(size * 2.6f), contentAlignment = Alignment.Center) {
        Canvas(Modifier.matchParentSize()) {
            if (!reduce) {
                val p = phase.value
                val base = size.toPx() / 2f
                val maxR = this.size.minDimension / 2f
                for (k in 0..1) {
                    val q = (p + k * 0.5f) % 1f
                    drawCircle(
                        color = color.copy(alpha = (1f - q) * 0.45f),
                        radius = base + (maxR - base) * q,
                    )
                }
            }
        }
        Box(Modifier.size(size).clip(CircleShape).background(color))
    }
}

/** Soft shimmer for skeletons. */
@Composable
fun Modifier.shimmer(): Modifier {
    val c = Snapdeft.colors
    val base = if (c.dark) Color.White.copy(alpha = 0.06f) else Color.Black.copy(alpha = 0.06f)
    val highlight = if (c.dark) Color.White.copy(alpha = 0.14f) else Color.White.copy(alpha = 0.7f)
    val phase = rememberLoopPhase(1400, still = 0.5f)
    return drawWithContent {
        val w = size.width
        val x = -w + phase.value * 3f * w
        drawRect(base)
        drawRect(
            Brush.linearGradient(
                listOf(Color.Transparent, highlight, Color.Transparent),
                start = Offset(x, 0f),
                end = Offset(x + w, size.height),
            ),
        )
    }
}

/** A rounded skeleton block. */
@Composable
fun SkeletonBox(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(SnapdeftRadius.control)) {
    Box(modifier.clip(shape).shimmer())
}

/** Scanning beam sweeping a camera frame (QR, document). */
@Composable
fun ScanBeam(modifier: Modifier = Modifier, color: Color = Snapdeft.colors.accent) {
    val phase = rememberLoopPhase(2200, reverse = true, still = 0.5f)
    Canvas(modifier) {
        val y = size.height * (0.08f + 0.84f * phase.value)
        // Design v3: a plain scan line, no glow.
        drawLine(
            color,
            start = Offset(size.width * 0.04f, y),
            end = Offset(size.width * 0.96f, y),
            strokeWidth = 2.dp.toPx(),
        )
    }
}

/** Animated equaliser bars (recording / playback indicator). */
@Composable
fun WaveBars(modifier: Modifier = Modifier, bars: Int = 5, color: Color = Snapdeft.colors.accent, active: Boolean = true) {
    val phase = rememberLoopPhase(1100, still = 0.3f)
    Canvas(modifier) {
        val gap = size.width / (bars * 2f - 1f)
        for (i in 0 until bars) {
            val k = if (active) (sin((phase.value * 2f * PI + i * 0.9f).toFloat()) + 1f) / 2f else 0.2f
            val h = size.height * (0.25f + 0.75f * k)
            drawRoundRect(
                color = color,
                topLeft = Offset(i * gap * 2f, (size.height - h) / 2f),
                size = androidx.compose.ui.geometry.Size(gap, h),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(gap / 2f),
            )
        }
    }
}
