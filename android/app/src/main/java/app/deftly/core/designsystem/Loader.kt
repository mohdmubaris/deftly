package app.deftly.core.designsystem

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
import androidx.compose.ui.graphics.PathFillType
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

/** Logo geometry (BRAND.md D path, DESIGN.md v2 sparkles) on a 1024-unit canvas. */
object LogoGeometry {
    const val CANVAS = 1024f
    const val D_PATH =
        "M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272Z" +
            "M418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z"

    /** Big 4-point sparkle at the D's top-right, and a smaller one beside it. */
    val SPARKLE_BIG = Triple(742f, 262f, 112f)
    val SPARKLE_SMALL = Triple(858f, 392f, 52f)

    val dPath: Path by lazy {
        PathParser().parsePathString(D_PATH).toPath().apply { fillType = PathFillType.EvenOdd }
    }

    /** A 4-point star (concave sides) centred at (cx, cy) with outer radius r. */
    fun sparkle(cx: Float, cy: Float, r: Float): Path = Path().apply {
        val k = r * 0.18f
        moveTo(cx, cy - r)
        quadraticTo(cx + k, cy - k, cx + r, cy)
        quadraticTo(cx + k, cy + k, cx, cy + r)
        quadraticTo(cx - k, cy + k, cx - r, cy)
        quadraticTo(cx - k, cy - k, cx, cy - r)
        close()
    }
}

/**
 * Draws the v2 mark (white D + sparkles) fitted into the DrawScope. [twinkle] scales the sparkles
 * (loader / splash); [markScale] scales the whole mark.
 */
fun DrawScope.drawDeftlyMark(color: Color, twinkle: Float = 1f, padding: Float = 0f, markScale: Float = 1f) {
    val side = size.minDimension - padding * 2
    val k = side / LogoGeometry.CANVAS * markScale
    val left = (size.width - LogoGeometry.CANVAS * k) / 2f
    val top = (size.height - LogoGeometry.CANVAS * k) / 2f
    translate(left, top) {
        scale(k, k, pivot = Offset.Zero) {
            drawPath(LogoGeometry.dPath, color)
            val (bx, by, br) = LogoGeometry.SPARKLE_BIG
            val (sx, sy, sr) = LogoGeometry.SPARKLE_SMALL
            drawPath(LogoGeometry.sparkle(bx, by, br * twinkle), color)
            drawPath(LogoGeometry.sparkle(sx, sy, sr * (2f - twinkle).coerceIn(0.6f, 1.2f)), color)
        }
    }
}

/** The Deftly logo v2: red → dark-red gradient tile, white D, white sparkles. */
@Composable
fun DeftlyLogo(
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
    tile: Boolean = true,
    markColor: Color = if (tile) Color.White else Deftly.colors.accent,
) {
    val c = Deftly.colors
    Canvas(modifier.size(size).semantics { contentDescription = "Deftly" }) {
        if (tile) {
            drawRoundRect(
                brush = Brush.linearGradient(c.gradient, start = Offset.Zero, end = Offset(this.size.width, this.size.height)),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(this.size.minDimension * 0.225f),
            )
            drawDeftlyMark(markColor, padding = this.size.minDimension * 0.08f)
        } else {
            drawDeftlyMark(markColor)
        }
    }
}

/**
 * The Deftly loader: the mark's sparkles twinkle while an arc painted with the signature gradient
 * orbits the D.
 */
@Composable
fun LensLoader(modifier: Modifier = Modifier, size: Dp = 56.dp, dColor: Color = Deftly.colors.accent) {
    val c = Deftly.colors
    val reduce = Deftly.reduceMotion
    val pulse = if (reduce) remember { mutableFloatStateOf(1f) } else rememberInfiniteTransition(label = "sparkle").animateFloat(
        initialValue = 0.7f,
        targetValue = 1.1f,
        animationSpec = infiniteRepeatable(tween(700, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "twinkle",
    )
    val orbit = rememberLoopPhase(1300, still = 0.1f)
    val arcBrush = remember(c.gradient) { Brush.sweepGradient(listOf(c.gradientDeep, c.accent, c.gradientDeep)) }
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
        drawDeftlyMark(dColor, twinkle = pulse.value, padding = this.size.minDimension * 0.16f)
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
            Text(text, style = MaterialTheme.typography.bodyMedium, color = Deftly.colors.ink2)
        }
    }
}

/** A circular progress ring painted with the signature gradient. [progress] 0..1. */
@Composable
fun GradientProgressRing(progress: Float, modifier: Modifier = Modifier, size: Dp = 120.dp, strokeWidth: Dp = 10.dp) {
    val c = Deftly.colors
    val brush = remember(c.gradient) { Brush.sweepGradient(listOf(c.accent, c.gradientDeep, c.accent)) }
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
