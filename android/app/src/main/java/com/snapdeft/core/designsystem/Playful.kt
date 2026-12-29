package com.snapdeft.core.designsystem

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.snapdeft.R
import com.snapdeft.core.network.Promo
import com.snapdeft.core.tools.ToolInfo
import kotlinx.coroutines.delay

/** Card radius (16) and banner/panel radius (20) from design v3. */
val CardShape = RoundedCornerShape(SnapdeftRadius.card)
val BannerShape = RoundedCornerShape(SnapdeftRadius.sheet)

/** A flat solid tile with a white line icon (tool tiles, friendly headers). No emoji in UI. */
@Composable
fun IconTile(icon: ImageVector, color: Color = Snapdeft.colors.accent, modifier: Modifier = Modifier, size: Dp = 44.dp) {
    Box(
        modifier.size(size).clip(RoundedCornerShape(SnapdeftRadius.control)).background(color),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(size * 0.52f))
    }
}

fun toolColor(tool: ToolInfo): Color = Color(tool.color)

/** Every AI feature shows the sparkle + "AI" in the accent colour (design v3). */
@Composable
fun AiBadge(modifier: Modifier = Modifier, showText: Boolean = true) {
    val c = Snapdeft.colors
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        Icon(Icons.Rounded.AutoAwesome, contentDescription = stringResource(R.string.ai_badge_cd), tint = c.accent, modifier = Modifier.size(15.dp))
        if (showText) {
            Text(stringResource(R.string.ai_badge), style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold), color = c.accent)
        }
    }
}

/** A label followed by the AI marker. */
@Composable
fun AiLabel(text: String, modifier: Modifier = Modifier, style: TextStyle = MaterialTheme.typography.titleMedium) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(text, style = style, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
        AiBadge()
    }
}

/** Tool card: hairline card, flat colour tile with a white icon, title (and description). */
@Composable
fun ToolCard(
    tool: ToolInfo,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    badge: String? = null,
    @Suppress("UNUSED_PARAMETER") index: Int = 0,
) {
    val interaction = remember { MutableInteractionSource() }
    Surface(
        onClick = onClick,
        shape = CardShape,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, Snapdeft.colors.line),
        interactionSource = interaction,
        modifier = modifier.fillMaxWidth().pressScale(interaction, 0.98f),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                IconTile(tool.icon, toolColor(tool))
                Spacer(Modifier.weight(1f))
                if (badge != null) Badge(badge, filled = false)
            }
            Text(
                stringResource(tool.name),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (subtitle != null) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

// ---------------------------------------------------------------- Promo banners

/** Banner art kinds (mirrors web banner-art.tsx). */
enum class BannerKind { Doc, Plan, Compress, Cutout, Qr, Notes }

object BannerArtMap {
    fun kind(emoji: String?): BannerKind = when (emoji?.lowercase()) {
        "robot", "page", "memo", "sparkles" -> BannerKind.Doc
        "gem", "crown", "cool" -> BannerKind.Plan
        "rocket", "clamp" -> BannerKind.Compress
        "starstruck", "scissors", "camera" -> BannerKind.Cutout
        "phone" -> BannerKind.Qr
        "notepad", "alarm", "mic" -> BannerKind.Notes
        else -> BannerKind.Doc
    }
}

/**
 * Dashboard promo carousel (`/config` → `promos`): rounded 20 cards, swipeable, auto-advance 6 s.
 * `red` = accent fill, `dark` = ink fill, pastel tones = plain card with a hairline.
 */
@Composable
fun PromoCarousel(promos: List<Promo>, onOpen: (Promo) -> Unit, modifier: Modifier = Modifier) {
    if (promos.isEmpty()) return
    val c = Snapdeft.colors
    val pager = rememberPagerState { promos.size }
    val reduce = Snapdeft.reduceMotion
    val dragged by pager.interactionSource.collectIsDraggedAsState()
    if (!reduce && promos.size > 1) {
        LaunchedEffect(pager, dragged) {
            if (dragged) return@LaunchedEffect
            while (true) {
                delay(6_000)
                pager.animateScrollToPage((pager.currentPage + 1) % promos.size)
            }
        }
    }
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        HorizontalPager(pager, contentPadding = PaddingValues(horizontal = 20.dp), pageSpacing = 12.dp, modifier = Modifier.fillMaxWidth()) { i ->
            val promo = promos[i]
            val (bg, fg, inverted) = when (promo.tone) {
                "red" -> Triple(c.accent, c.onAccent, true)
                "dark" -> Triple(if (c.dark) BrandTokens.Dark.RAISED.let(::Color) else c.ink, if (c.dark) c.ink else Color.White, true)
                else -> Triple(MaterialTheme.colorScheme.surface, MaterialTheme.colorScheme.onSurface, false)
            }
            Surface(
                onClick = { onOpen(promo) },
                shape = BannerShape,
                color = bg,
                border = if (inverted) null else BorderStroke(1.dp, c.line),
                modifier = Modifier.fillMaxWidth().height(156.dp),
            ) {
                Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(promo.title, style = MaterialTheme.typography.titleMedium, color = fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (promo.subtitle.isNotBlank()) {
                            Text(promo.subtitle, style = MaterialTheme.typography.bodySmall, color = fg.copy(alpha = 0.8f), maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        if (promo.cta.isNotBlank()) {
                            Text(
                                promo.cta,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (inverted) bg else c.onAccent,
                                modifier = Modifier.padding(top = 6.dp).clip(RoundedCornerShape(SnapdeftRadius.control))
                                    .background(if (inverted) fg else c.accent).padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                        }
                    }
                    BannerArt(BannerArtMap.kind(promo.emoji), inverted, Modifier.width(112.dp).fillMaxHeight())
                }
            }
        }
        if (promos.size > 1) {
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(promos.size) { i ->
                    Box(
                        Modifier.height(6.dp).width(if (i == pager.currentPage) 16.dp else 6.dp).clip(PillShape)
                            .background(if (i == pager.currentPage) c.accent else c.line),
                    )
                }
            }
        }
    }
}

/** Small product moments drawn in code: flat, neutral, one accent. */
@Composable
fun BannerArt(kind: BannerKind, inverted: Boolean, modifier: Modifier = Modifier) {
    val c = Snapdeft.colors
    val sheet = if (inverted) Color.White.copy(alpha = 0.95f) else MaterialTheme.colorScheme.background
    val ink = Color(BrandTokens.Light.INK)
    val line = if (inverted) ink.copy(alpha = 0.12f) else c.line
    val accent = c.accent
    val phase = rememberLoopPhase(2_400, still = 0.6f)
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val r = CornerRadius(10.dp.toPx())
        fun card(x: Float, y: Float, cw: Float, ch: Float) = drawRoundRect(sheet, Offset(x, y), Size(cw, ch), r)
        fun bar(x: Float, y: Float, bw: Float, color: Color = line, bh: Float = 5.dp.toPx()) =
            drawRoundRect(color, Offset(x, y), Size(bw, bh), CornerRadius(bh / 2))
        when (kind) {
            BannerKind.Doc -> {
                card(0f, h * 0.05f, w * 0.86f, h * 0.9f)
                listOf(0.7f, 0.56f, 0.64f, 0.4f).forEachIndexed { i, f -> bar(w * 0.1f, h * (0.18f + i * 0.11f), w * f) }
                // Answer bubble with a page citation.
                drawRoundRect(accent, Offset(w * 0.3f, h * 0.64f), Size(w * 0.68f, h * 0.24f), r)
                bar(w * 0.36f, h * 0.73f, w * 0.44f * (0.4f + 0.6f * phase.value), Color.White.copy(alpha = 0.85f))
            }
            BannerKind.Plan -> {
                card(0f, h * 0.15f, w, h * 0.7f)
                bar(w * 0.1f, h * 0.3f, w * 0.5f)
                val track = Offset(w * 0.1f, h * 0.55f)
                drawRoundRect(line, track, Size(w * 0.8f, 8.dp.toPx()), CornerRadius(4.dp.toPx()))
                drawRoundRect(accent, track, Size(w * 0.8f * (0.25f + 0.5f * phase.value), 8.dp.toPx()), CornerRadius(4.dp.toPx()))
                drawSparkle(Offset(w * 0.82f, h * 0.32f), 8.dp.toPx(), accent)
            }
            BannerKind.Compress -> {
                card(0f, h * 0.1f, w, h * 0.8f)
                val big = w * 0.72f
                bar(w * 0.1f, h * 0.35f, big, line, 10.dp.toPx())
                bar(w * 0.1f, h * 0.58f, big * (0.12f + 0.25f * (1f - phase.value)), accent, 10.dp.toPx())
            }
            BannerKind.Cutout -> {
                val cell = 8.dp.toPx()
                val left = w * 0.04f
                val top = h * 0.08f
                val cw = w * 0.92f
                val ch = h * 0.84f
                drawRoundRect(sheet, Offset(left, top), Size(cw, ch), r)
                var y = top
                var row = 0
                while (y < top + ch - 0.5f) {
                    var x = left + if (row % 2 == 0) 0f else cell
                    while (x < left + cw - 0.5f) {
                        drawRect(line, Offset(x, y), Size(minOf(cell, left + cw - x), minOf(cell, top + ch - y)))
                        x += cell * 2
                    }
                    y += cell; row++
                }
                drawCircle(accent, radius = w * 0.18f, center = Offset(w * 0.5f, h * 0.42f))
                drawRoundRect(accent, Offset(w * 0.26f, h * 0.6f), Size(w * 0.48f, h * 0.3f), CornerRadius(w * 0.2f))
            }
            BannerKind.Qr -> {
                card(w * 0.08f, h * 0.06f, w * 0.84f, h * 0.88f)
                val n = 9
                val q = minOf(w * 0.64f, h * 0.7f) / n
                val ox = (w - q * n) / 2
                val oy = (h - q * n) / 2
                for (yy in 0 until n) for (xx in 0 until n) {
                    val finder = (xx < 3 && yy < 3) || (xx > 5 && yy < 3) || (xx < 3 && yy > 5)
                    val on = if (finder) !(xx % 6 == 1 && yy % 6 == 1) else (xx * 7 + yy * 3) % 5 < 2
                    if (on) drawRect(ink, Offset(ox + xx * q, oy + yy * q), Size(q, q))
                }
                val scanY = oy + q * n * phase.value
                drawRect(accent, Offset(ox - 4f, scanY), Size(q * n + 8f, 2.dp.toPx()))
            }
            BannerKind.Notes -> {
                card(0f, h * 0.05f, w, h * 0.9f)
                repeat(3) { i ->
                    val y = h * (0.22f + i * 0.24f)
                    val box = 12.dp.toPx()
                    if (i == 0) drawRoundRect(accent, Offset(w * 0.08f, y), Size(box, box), CornerRadius(3.dp.toPx()))
                    else drawRoundRect(line, Offset(w * 0.08f, y), Size(box, box), CornerRadius(3.dp.toPx()), style = Stroke(1.5.dp.toPx()))
                    bar(w * 0.08f + box + 8.dp.toPx(), y + box / 2 - 2.5.dp.toPx(), w * (0.6f - i * 0.08f))
                }
            }
        }
    }
}

/** 4-point sparkle (the AI hint) drawn flat. */
fun DrawScope.drawSparkle(center: Offset, r: Float, color: Color) {
    drawPath(LogoGeometry.sparkle(center.x, center.y, r), color)
}

@Suppress("unused")
private val keepEasing = FastOutSlowInEasing

@Suppress("unused")
private fun Modifier.hairline(color: Color) = border(1.dp, color, CardShape)
