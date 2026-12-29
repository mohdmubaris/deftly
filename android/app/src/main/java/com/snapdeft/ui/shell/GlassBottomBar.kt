package com.snapdeft.ui.shell

import android.os.Build
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftMotion
import com.snapdeft.core.designsystem.PillShape
import com.snapdeft.core.designsystem.animatedSignatureBackground
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Backdrop blur for floating chrome (API 31+): the content area records itself into a
 * [GraphicsLayer]; the same draw pass then paints a blurred copy of the region under the bar,
 * clipped to the bar's shape. The bar itself draws the translucent glass tint on top.
 */
@Stable
class GlassBackdrop(internal val content: GraphicsLayer, internal val blur: GraphicsLayer) {
    internal var barBounds by mutableStateOf<Rect?>(null)
    internal var contentOrigin by mutableStateOf(Offset.Zero)
    internal var cornerPx by mutableStateOf(0f)
}

@Composable
fun rememberGlassBackdrop(): GlassBackdrop {
    val content = rememberGraphicsLayer()
    val blur = rememberGraphicsLayer()
    return remember(content, blur) { GlassBackdrop(content, blur) }
}

/** Apply to the screen content container (below the floating bar). */
fun Modifier.glassBackdropSource(backdrop: GlassBackdrop, enabled: Boolean): Modifier = this
    .onGloballyPositioned { backdrop.contentOrigin = it.boundsInRoot().topLeft }
    .drawWithContent {
        if (!enabled || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            drawContent()
            return@drawWithContent
        }
        val content = backdrop.content
        content.record { this@drawWithContent.drawContent() }
        drawLayer(content)
        val bar = backdrop.barBounds ?: return@drawWithContent
        val origin = backdrop.contentOrigin
        val local = bar.translate(-origin.x, -origin.y)
        val pad = 24f
        val w = ceil(local.width + pad * 2).toInt().coerceAtLeast(1)
        val h = ceil(local.height + pad * 2).toInt().coerceAtLeast(1)
        val blur = backdrop.blur
        blur.renderEffect = BlurEffect(36f, 36f, TileMode.Clamp)
        blur.record(IntSize(w, h)) {
            translate(-(local.left - pad), -(local.top - pad)) { drawLayer(content) }
        }
        blur.topLeft = androidx.compose.ui.unit.IntOffset((local.left - pad).roundToInt(), (local.top - pad).roundToInt())
        val clip = Path().apply {
            addRoundRect(RoundRect(local, CornerRadius(backdrop.cornerPx, backdrop.cornerPx)))
        }
        clipPath(clip) { drawLayer(blur) }
    }

data class BarItem(val route: String, val label: String, val icon: ImageVector, val selectedIcon: ImageVector)

/**
 * Floating, translucent (blurred on Android 12+) bottom bar: Home · Tools · Library · More. The
 * selected tab sits on a sliding signature-gradient pill.
 */
@Composable
fun GlassBottomBar(
    items: List<BarItem>,
    selectedRoute: String?,
    onSelect: (BarItem) -> Unit,
    backdrop: GlassBackdrop,
    modifier: Modifier = Modifier,
) {
    val c = Snapdeft.colors
    val density = LocalDensity.current
    val shape = PillShape
    val selectedIndex = items.indexOfFirst { it.route == selectedRoute }.coerceAtLeast(0)
    Box(
        modifier
            .fillMaxWidth()
            .height(68.dp)
            .onGloballyPositioned {
                backdrop.barBounds = it.boundsInRoot()
                backdrop.cornerPx = with(density) { 34.dp.toPx() }
            }
            .clip(shape)
            .background(c.glass)
            .border(1.dp, c.glassStroke, shape)
            .padding(6.dp),
    ) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val itemWidth = maxWidth / items.size
            val indicatorX by animateDpAsState(
                targetValue = itemWidth * selectedIndex,
                animationSpec = SnapdeftMotion.spring(Snapdeft.reduceMotion),
                label = "indicator",
            )
            Box(
                Modifier
                    .offset(x = indicatorX)
                    .width(itemWidth)
                    .fillMaxHeight()
                    .animatedSignatureBackground(PillShape),
            )
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.SpaceEvenly) {
                items.forEachIndexed { index, item ->
                    val selected = index == selectedIndex
                    Column(
                        Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(PillShape)
                            .selectable(
                                selected = selected,
                                onClick = { onSelect(item) },
                                role = Role.Tab,
                                interactionSource = remember { MutableInteractionSource() },
                                indication = androidx.compose.material3.ripple(),
                            ),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        val tint = if (selected) c.onAccent else MaterialTheme.colorScheme.onSurfaceVariant
                        Icon(
                            if (selected) item.selectedIcon else item.icon,
                            contentDescription = null,
                            tint = tint,
                            modifier = Modifier.size(22.dp),
                        )
                        Text(
                            item.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = tint,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
            }
        }
    }
}
