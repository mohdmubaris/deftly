package com.snapdeft.core.designsystem

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Logo geometry (BRAND.md S path, DESIGN.md v2 sparkles) on a 1024-unit canvas. */
object LogoGeometry {
    const val CANVAS = 1024f
    const val S_PATH =
        "M632 312H409A147 147 0 0 0 409 606H555A39 39 0 0 1 555 684H302Q274 684 274 712V764Q274 792 302 792H555A147 147 0 0 0 555 498H409A39 39 0 0 1 409 420H632Q660 420 660 392V340Q660 312 632 312Z"

    /** Big 4-point sparkle at the S's top-right, and a smaller one beside it. */
    val SPARKLE_BIG = Triple(772f, 246f, 142f)
    val SPARKLE_SMALL = Triple(884f, 420f, 56f)

    val sPath: Path by lazy { PathParser().parsePathString(S_PATH).toPath() }

    /** A 4-point star (concave sides) centred at (cx, cy) with outer radius r. */
    fun sparkle(cx: Float, cy: Float, r: Float): Path = Path().apply {
        val k = r * 0.14f
        moveTo(cx, cy - r)
        quadraticTo(cx + k, cy - k, cx + r, cy)
        quadraticTo(cx + k, cy + k, cx, cy + r)
        quadraticTo(cx - k, cy + k, cx - r, cy)
        quadraticTo(cx - k, cy - k, cx, cy - r)
        close()
    }
}

/**
 * Draws the v2 mark (white S + sparkles) fitted into the DrawScope. [twinkle] scales the sparkles
 * (loader / splash); [markScale] scales the whole mark.
 */
fun DrawScope.drawSnapdeftMark(color: Color, twinkle: Float = 1f, padding: Float = 0f, markScale: Float = 1f) {
    val side = size.minDimension - padding * 2
    val k = side / LogoGeometry.CANVAS * markScale
    val left = (size.width - LogoGeometry.CANVAS * k) / 2f
    val top = (size.height - LogoGeometry.CANVAS * k) / 2f
    translate(left, top) {
        scale(k, k, pivot = Offset.Zero) {
            drawPath(LogoGeometry.sPath, color)
            val (bx, by, br) = LogoGeometry.SPARKLE_BIG
            val (sx, sy, sr) = LogoGeometry.SPARKLE_SMALL
            drawPath(LogoGeometry.sparkle(bx, by, br * twinkle), color)
            drawPath(LogoGeometry.sparkle(sx, sy, sr * (2f - twinkle).coerceIn(0.6f, 1.2f)), color)
        }
    }
}

/** The Snapdeft logo v2: red → dark-red gradient tile, white S, white sparkles. */
@Composable
fun SnapdeftLogo(
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
    tile: Boolean = true,
    markColor: Color = if (tile) Color.White else Snapdeft.colors.accent,
) {
    val c = Snapdeft.colors
    Canvas(modifier.size(size).semantics { contentDescription = "Snapdeft" }) {
        if (tile) {
            drawRoundRect(
                brush = Brush.linearGradient(c.gradient, start = Offset.Zero, end = Offset(this.size.width, this.size.height)),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(this.size.minDimension * 0.225f),
            )
            drawSnapdeftMark(markColor, padding = this.size.minDimension * 0.08f)
        } else {
            drawSnapdeftMark(markColor)
        }
    }
}

/**
 * The Snapdeft loader: the mark's sparkles twinkle while an arc painted with the signature gradient
 * orbits the S.
 */
@Composable
fun LensLoader(modifier: Modifier = Modifier, size: Dp = 56.dp, dColor: Color = Snapdeft.colors.accent) {
    val c = Snapdeft.colors
    val reduce = Snapdeft.reduceMotion
    val pulse = if (reduce) remember { mutableFloatStateOf(1f) } else rememberInfiniteTransition(label = "sparkle").animateFloat(
        initialValue = 0.7f,
        targetValue = 1.1f,
        animationSpec = infiniteRepeatable(tween(700, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "twinkle",
    )
    val orbit = rememberLoopPhase(1300, still = 0.1f)
    val arcBrush = remember(c.accent) { androidx.compose.ui.graphics.SolidColor(c.accent) }
    Canvas(modifier.size(size).semantics { contentDescription = "Loading" }) {
        val stroke = this.size.minDimension * 0.07f
        val inset = stroke / 2f
        rotate(orbit.value * 360f) {
            drawArc(
                brush = arcBrush,
                startAngle = 0f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = Size(this.size.width - stroke, this.size.height - stroke),
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
        }
        drawSnapdeftMark(dColor, twinkle = pulse.value, padding = this.size.minDimension * 0.16f)
    }
}

/** Centered loader with an optional caption. */
@Composable
fun LoadingState(text: String? = null, modifier: Modifier = Modifier) {
    Column(
        modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
    ) {
        LensLoader()
        if (text != null) {
            Text(text, style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
        }
    }
}

/** A circular progress ring painted with the signature gradient. [progress] 0..1. */
@Composable
fun GradientProgressRing(progress: Float, modifier: Modifier = Modifier, size: Dp = 120.dp, strokeWidth: Dp = 10.dp) {
    val c = Snapdeft.colors
    val brush = remember(c.accent) { androidx.compose.ui.graphics.SolidColor(c.accent) }
    Canvas(modifier.size(size)) {
        val stroke = strokeWidth.toPx()
        val inset = stroke / 2f
        val arcSize = Size(this.size.width - stroke, this.size.height - stroke)
        drawArc(
            color = c.line,
            startAngle = 0f, sweepAngle = 360f, useCenter = false,
            topLeft = Offset(inset, inset), size = arcSize,
            style = Stroke(width = stroke),
        )
        rotate(-90f) {
            drawArc(
                brush = brush,
                startAngle = 0f, sweepAngle = 360f * progress.coerceIn(0f, 1f), useCenter = false,
                topLeft = Offset(inset, inset), size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
        }
    }
}
