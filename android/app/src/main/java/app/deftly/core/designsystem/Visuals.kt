package app.deftly.core.designsystem

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
fun signatureColors(accent: Color): List<Color> = listOf(accent, lerp(accent, Color.Black, 0.5f))

@Composable
fun signatureColors(): List<Color> = Deftly.colors.gradient

/** A static 135° signature gradient (tool tiles, rings, progress). */
@Composable
fun signatureBrush(): Brush = Brush.linearGradient(Deftly.colors.gradient)

/**
 * A 0..1 phase that loops forever (or stays at [still] under Reduce Motion). Read it only in
 * draw lambdas so the loop invalidates drawing, not composition.
 */
@Composable
fun rememberLoopPhase(durationMs: Int, reverse: Boolean = false, still: Float = 0f): State<Float> {
    if (Deftly.reduceMotion) return remember { mutableFloatStateOf(still) }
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

/** Draws the signature gradient panning slowly across the element (8 s loop). */
@Composable
fun Modifier.animatedSignatureBackground(shape: Shape, colors: List<Color> = Deftly.colors.gradient): Modifier {
    val phase = rememberLoopPhase(DeftlyMotion.GRADIENT_PAN_MS, reverse = true, still = 0.25f)
    return this
        .clip(shape)
        .drawBehind { drawPanningGradient(colors, phase.value) }
}

fun DrawScope.drawPanningGradient(colors: List<Color>, phase: Float) {
    val w = max(size.width, 1f)
    val h = max(size.height, 1f)
    // The gradient spans twice the width and pans by one width, mirrored so it never jumps.
    val shift = phase * w
    drawRect(
        Brush.linearGradient(
            colors = colors,
            start = Offset(-shift, 0f),
            end = Offset(-shift + w * 1.6f, h * 1.2f),
            tileMode = TileMode.Mirror,
        ),
    )
}

/** Animated brush for headline text highlights (`TextStyle(brush = …)`). */
@Composable
fun rememberPanningTextBrush(widthPx: Float = 600f): State<Brush> {
    val colors = Deftly.colors.gradient
    val phase = rememberLoopPhase(DeftlyMotion.GRADIENT_PAN_MS, reverse = true, still = 0.2f)
    return remember(colors, widthPx) {
        object : State<Brush> {
            override val value: Brush
                get() {
                    val shift = phase.value * widthPx
                    return Brush.linearGradient(
                        colors,
                        start = Offset(-shift, 0f),
                        end = Offset(-shift + widthPx, 0f),
                        tileMode = TileMode.Mirror,
                    )
                }
        }
    }
}

/**
 * Looping "aurora": dark-red / red / light-red blobs drifting slowly (20 s) behind Home and
 * onboarding. Static under Reduce Motion.
 */
@Composable
fun Aurora(modifier: Modifier = Modifier, intensity: Float = 1f) {
    val c = Deftly.colors
    val phase = rememberLoopPhase(DeftlyMotion.AURORA_MS, still = 0.15f)
    val baseAlpha = (if (c.dark) 0.55f else 0.38f) * intensity
    Canvas(modifier) {
        val t = phase.value * 2f * PI.toFloat()
        val w = size.width
        val h = size.height
        val r = max(w, h)
        fun blob(color: Color, cx: Float, cy: Float, radius: Float, alpha: Float) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(color.copy(alpha = alpha), color.copy(alpha = 0f)),
                    center = Offset(cx, cy),
                    radius = radius,
                ),
                radius = radius,
                center = Offset(cx, cy),
            )
        }
        blob(c.gradientDeep, w * (0.18f + 0.12f * cos(t)), h * (0.22f + 0.10f * sin(t)), r * 0.62f, baseAlpha)
        blob(c.accent, w * (0.78f + 0.10f * sin(t * 1f + 1.3f)), h * (0.18f + 0.12f * cos(t + 0.7f)), r * 0.5f, baseAlpha * 0.85f)
        blob(c.gradientDeep, w * (0.55f + 0.16f * cos(t + 2.1f)), h * (0.62f + 0.10f * sin(t + 2.4f)), r * 0.45f, baseAlpha * 0.6f)
    }
}

/**
 * A conic (sweep) signature-gradient ring rotating slowly (14 s) around its content — used on the
 * Home hero card. [thickness] is the visible ring width.
 */
@Composable
fun RotatingGradientRing(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(DeftlyRadius.card),
    thickness: Dp = 2.dp,
    innerColor: Color = Deftly.colors.black,
    content: @Composable BoxScope.() -> Unit,
) {
    val c = Deftly.colors
    val phase = rememberLoopPhase(DeftlyMotion.RING_MS, still = 0.1f)
    val sweep = remember(c.gradient) {
        Brush.sweepGradient(listOf(c.accent, c.gradientDeep, c.accent, c.gradientDeep, c.accent))
    }
    Box(
        modifier
            .clip(shape)
            .drawBehind {
                rotate(phase.value * 360f) {
                    val d = max(size.width, size.height) * 1.5f
                    drawRect(
                        brush = sweep,
                        topLeft = Offset(center.x - d / 2, center.y - d / 2),
                        size = androidx.compose.ui.geometry.Size(d, d),
                    )
                }
            }
            .padding(thickness),
    ) {
        Box(Modifier.matchParentSize().clip(shape).background(innerColor))
        content()
    }
}

/** A "live" dot with ripple rings (recording, scanning). */
@Composable
fun LiveDot(color: Color = Deftly.colors.accent, size: Dp = 10.dp, modifier: Modifier = Modifier) {
    val phase = rememberLoopPhase(1600, still = 0f)
    val reduce = Deftly.reduceMotion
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
    val c = Deftly.colors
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
fun SkeletonBox(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(DeftlyRadius.control)) {
    Box(modifier.clip(shape).shimmer())
}

/** Scanning beam sweeping a camera frame (QR, document). */
@Composable
fun ScanBeam(modifier: Modifier = Modifier, color: Color = Deftly.colors.accent) {
    val phase = rememberLoopPhase(2200, reverse = true, still = 0.5f)
    Canvas(modifier) {
        val y = size.height * (0.08f + 0.84f * phase.value)
        drawRect(
            Brush.verticalGradient(
                listOf(Color.Transparent, color.copy(alpha = 0.28f), Color.Transparent),
                startY = y - 60f,
                endY = y + 6f,
            ),
            topLeft = Offset(0f, y - 60f),
            size = androidx.compose.ui.geometry.Size(size.width, 66f),
        )
        drawLine(
            Brush.horizontalGradient(listOf(Color.Transparent, color, Color.White, color, Color.Transparent)),
            start = Offset(size.width * 0.04f, y),
            end = Offset(size.width * 0.96f, y),
            strokeWidth = 3.dp.toPx(),
        )
    }
}

/** Animated equaliser bars (recording / playback indicator). */
@Composable
fun WaveBars(modifier: Modifier = Modifier, bars: Int = 5, color: Color = Deftly.colors.accent, active: Boolean = true) {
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
