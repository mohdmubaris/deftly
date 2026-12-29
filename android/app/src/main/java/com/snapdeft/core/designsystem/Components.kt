package com.snapdeft.core.designsystem

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.material3.SnackbarHostState
import com.snapdeft.R
import kotlin.math.cos
import kotlin.math.sin

/** App-wide snackbar host (provided at the root, above the bottom bar). */
val LocalSnackbarHostState = staticCompositionLocalOf { SnackbarHostState() }

val PillShape = RoundedCornerShape(percent = 50)

/** Spring press feedback (scale 0.96) for custom clickables. */
@Composable
fun Modifier.pressScale(interaction: MutableInteractionSource, pressedScale: Float = 0.96f): Modifier {
    val pressed by interaction.collectIsPressedAsState()
    val reduce = Snapdeft.reduceMotion
    val s by animateFloatAsState(
        targetValue = if (pressed && !reduce) pressedScale else 1f,
        animationSpec = SnapdeftMotion.spring(reduce),
        label = "press",
    )
    return this.scale(s)
}

/**
 * Primary call to action: pill with the signature gradient slowly panning (8 s), text on accent.
 */
@Composable
fun GradientButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    loading: Boolean = false,
    height: Dp = 56.dp,
) {
    val c = Snapdeft.colors
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier
            .defaultMinSize(minHeight = height)
            .pressScale(interaction)
            .alpha(if (enabled) 1f else 0.45f)
            .animatedSignatureBackground(PillShape)
            .clickable(
                interactionSource = interaction,
                indication = androidx.compose.material3.ripple(color = c.onAccent),
                enabled = enabled && !loading,
                role = Role.Button,
                onClick = onClick,
            )
            .padding(horizontal = 24.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (loading) {
                CircularProgressIndicator(Modifier.size(20.dp), color = c.onAccent, strokeWidth = 2.dp)
            } else if (icon != null) {
                Icon(icon, contentDescription = null, tint = c.onAccent, modifier = Modifier.size(22.dp))
            }
            Text(
                text,
                color = c.onAccent,
                style = MaterialTheme.typography.titleMedium.copy(
                    shadow = androidx.compose.ui.graphics.Shadow(Color.Black.copy(alpha = 0.18f), Offset(0f, 1f), 3f),
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** Secondary action (tonal pill). */
@Composable
fun SecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
) {
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minHeight = 48.dp),
        enabled = enabled,
        shape = PillShape,
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Outlined pill (tertiary). */
@Composable
fun OutlineButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    color: Color = MaterialTheme.colorScheme.onSurface,
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minHeight = 48.dp),
        enabled = enabled,
        shape = PillShape,
        border = BorderStroke(1.dp, Snapdeft.colors.line),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(text, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** A solid content card (cards stay solid; glass is for floating chrome only). */
@Composable
fun SnapdeftCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    shape: Shape = RoundedCornerShape(SnapdeftRadius.card),
    color: Color = MaterialTheme.colorScheme.surface,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val border = BorderStroke(1.dp, Snapdeft.colors.line)
    if (onClick != null) {
        val interaction = remember { MutableInteractionSource() }
        Surface(
            onClick = onClick,
            modifier = modifier.pressScale(interaction, 0.98f),
            shape = shape,
            color = color,
            border = border,
            interactionSource = interaction,
        ) { Column(Modifier.padding(contentPadding), content = content) }
    } else {
        Surface(modifier = modifier, shape = shape, color = color, border = border) {
            Column(Modifier.padding(contentPadding), content = content)
        }
    }
}

@Composable
fun SectionHeader(title: String, modifier: Modifier = Modifier, action: String? = null, onAction: (() -> Unit)? = null) {
    Row(
        modifier.fillMaxWidth().padding(top = 8.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.weight(1f),
        )
        if (action != null && onAction != null) {
            TextButton(onClick = onAction) { Text(action) }
        }
    }
}

/** Rounded-square icon tile painted with the signature gradient (tool icons). */
@Composable
fun GradientIconTile(icon: ImageVector, modifier: Modifier = Modifier, size: Dp = 48.dp, contentDescription: String? = null) {
    val c = Snapdeft.colors
    Box(
        modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.3f))
            .background(Brush.linearGradient(c.gradient, start = Offset.Zero, end = Offset.Infinite)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = contentDescription, tint = c.onAccent, modifier = Modifier.size(size * 0.52f))
    }
}

/** Small tag ("New", "Beta", "Soon"): radius 6, sentence case. */
@Composable
fun Badge(text: String, modifier: Modifier = Modifier, filled: Boolean = true) {
    val c = Snapdeft.colors
    Box(
        modifier
            .clip(RoundedCornerShape(SnapdeftRadius.chip))
            .then(if (filled) Modifier.background(c.accent) else Modifier.border(1.dp, c.accent, RoundedCornerShape(SnapdeftRadius.chip)))
            .padding(horizontal = 6.dp, vertical = 2.dp),
    ) {
        Text(
            text,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
            color = if (filled) c.onAccent else c.accent,
        )
    }
}

/**
 * Standard screen frame for tools and sub-screens: transparent top bar with back arrow (mirrored
 * in RTL) on the paper background.
 */
@Composable
fun ToolScaffold(
    title: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    actions: @Composable RowScope.() -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    floatingActionButton: @Composable () -> Unit = {},
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    if (onBack != null) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = stringResource(R.string.action_back))
                        }
                    }
                },
                actions = actions,
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    scrolledContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                ),
            )
        },
        bottomBar = bottomBar,
        floatingActionButton = floatingActionButton,
        content = content,
    )
}

/** Friendly empty state with an optional action. */
@Composable
fun EmptyState(
    icon: ImageVector,
    title: String,
    body: String? = null,
    modifier: Modifier = Modifier,
    actionText: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Column(
        modifier.fillMaxWidth().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        GradientIconTile(icon, size = 64.dp)
        Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        if (body != null) {
            Text(body, style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2, textAlign = TextAlign.Center)
        }
        if (actionText != null && onAction != null) {
            Spacer(Modifier.height(4.dp))
            GradientButton(actionText, onAction)
        }
    }
}

enum class BannerTone { Info, Success, Warning, Error }

/** Inline message (where a file went, AI limits, errors with a retry). */
@Composable
fun InfoBanner(
    text: String,
    modifier: Modifier = Modifier,
    tone: BannerTone = BannerTone.Info,
    actionText: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val c = Snapdeft.colors
    val (color, icon) = when (tone) {
        BannerTone.Info -> c.accent to Icons.Rounded.Info
        BannerTone.Success -> c.success to Icons.Rounded.CheckCircle
        BannerTone.Warning -> c.warning to Icons.Rounded.WarningAmber
        BannerTone.Error -> c.danger to Icons.Rounded.ErrorOutline
    }
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(SnapdeftRadius.control))
            .background(color.copy(alpha = if (c.dark) 0.16f else 0.10f))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(20.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        if (actionText != null && onAction != null) {
            TextButton(onClick = onAction) { Text(actionText, color = color) }
        }
    }
}

/** Before → after file sizes with the % saved. */
@Composable
fun SizeComparison(beforeBytes: Long, afterBytes: Long, modifier: Modifier = Modifier) {
    val c = Snapdeft.colors
    val saved = com.snapdeft.core.files.FileSize.savedPercent(beforeBytes, afterBytes)
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            com.snapdeft.core.files.FileSize.format(beforeBytes),
            style = MaterialTheme.typography.bodyMedium.merge(NumericStyle),
            color = c.ink2,
        )
        Text("→", color = c.ink2)
        Text(
            com.snapdeft.core.files.FileSize.format(afterBytes),
            style = MaterialTheme.typography.titleMedium.merge(NumericStyle),
        )
        if (saved > 0) {
            Badge(stringResource(R.string.size_saved_percent, saved), filled = false)
        }
    }
}

/**
 * Success moment: check draws on, plus a one-time burst of 8 light-red dots (subtle).
 */
@Composable
fun SuccessBurst(modifier: Modifier = Modifier, size: Dp = 88.dp) {
    val c = Snapdeft.colors
    val reduce = Snapdeft.reduceMotion
    val draw = remember { Animatable(if (reduce) 1f else 0f) }
    val burst = remember { Animatable(if (reduce) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!reduce) {
            draw.animateTo(1f, tween(420))
            burst.animateTo(1f, tween(600))
        }
    }
    Canvas(modifier.size(size)) {
        val r = this.size.minDimension / 2f
        drawCircle(Brush.linearGradient(c.gradient), radius = r * 0.62f)
        val p = draw.value
        val path = androidx.compose.ui.graphics.Path().apply {
            val a = Offset(center.x - r * 0.26f, center.y + r * 0.02f)
            val b = Offset(center.x - r * 0.06f, center.y + r * 0.22f)
            val e = Offset(center.x + r * 0.3f, center.y - r * 0.2f)
            moveTo(a.x, a.y)
            if (p < 0.4f) {
                val k = p / 0.4f
                lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)
            } else {
                lineTo(b.x, b.y)
                val k = (p - 0.4f) / 0.6f
                lineTo(b.x + (e.x - b.x) * k, b.y + (e.y - b.y) * k)
            }
        }
        drawPath(path, c.onAccent, style = Stroke(width = r * 0.1f, cap = StrokeCap.Round))
        if (!reduce && burst.value in 0.01f..0.99f) {
            val q = burst.value
            for (i in 0 until 8) {
                val ang = (i / 8f) * 2f * Math.PI.toFloat()
                val dist = r * (0.7f + 0.3f * q)
                drawCircle(
                    c.spark.copy(alpha = 1f - q),
                    radius = r * 0.06f,
                    center = Offset(center.x + cos(ang) * dist, center.y + sin(ang) * dist),
                )
            }
        }
    }
}

/** Full-screen centred loader overlay used during long on-device work. */
@Composable
fun BusyOverlay(text: String?, modifier: Modifier = Modifier) {
    Box(
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background.copy(alpha = 0.85f))
            .clickable(enabled = true, onClick = {}, indication = null, interactionSource = remember { MutableInteractionSource() }),
        contentAlignment = Alignment.Center,
    ) {
        LoadingState(text)
    }
}

/** Circular icon button with a tinted background (used in result sheets / toolbars). */
@Composable
fun CircleIconButton(icon: ImageVector, contentDescription: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = modifier.size(48.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = contentDescription, modifier = Modifier.size(22.dp))
        }
    }
}
