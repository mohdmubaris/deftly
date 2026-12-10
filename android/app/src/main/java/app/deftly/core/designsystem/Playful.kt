package app.deftly.core.designsystem

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.deftly.R
import app.deftly.core.network.Promo
import app.deftly.core.tools.ToolInfo
import kotlin.math.PI
import kotlin.math.sin

val CardShape = RoundedCornerShape(28.dp)

/** Fluent Emoji 3D drawables (MIT, microsoft/fluentui-emoji), keyed like web/src/lib/emoji.ts. */
object Emoji {
    @DrawableRes
    fun forKey(key: String?): Int = when (key?.lowercase()) {
        "page", "scanner" -> R.drawable.emoji_page
        "phone", "qr" -> R.drawable.emoji_phone
        "scissors", "background" -> R.drawable.emoji_scissors
        "clamp", "compressor" -> R.drawable.emoji_clamp
        "mic", "recorder" -> R.drawable.emoji_mic
        "camera", "converter" -> R.drawable.emoji_camera
        "wave" -> R.drawable.emoji_wave
        "party" -> R.drawable.emoji_party
        "lock" -> R.drawable.emoji_lock
        "gem" -> R.drawable.emoji_gem
        "rocket" -> R.drawable.emoji_rocket
        "robot" -> R.drawable.emoji_robot
        "cool" -> R.drawable.emoji_cool
        "starstruck" -> R.drawable.emoji_starstruck
        "shield" -> R.drawable.emoji_shield
        "laptop" -> R.drawable.emoji_laptop
        "sweat" -> R.drawable.emoji_sweat
        "crown" -> R.drawable.emoji_crown
        else -> R.drawable.emoji_sparkles
    }
}

/** A 3D emoji with an optional gentle float loop (6 s). */
@Composable
fun Emoji3D(@DrawableRes res: Int, modifier: Modifier = Modifier, size: Dp = 64.dp, float: Boolean = true, delay: Float = 0f) {
    val phase = rememberLoopPhase(DeftlyMotion.FLOAT_MS, still = 0.25f)
    Image(
        painterResource(res),
        contentDescription = null,
        modifier = modifier
            .size(size)
            .graphicsLayer {
                if (float) {
                    val t = ((phase.value + delay) % 1f) * 2f * PI.toFloat()
                    translationY = sin(t) * size.toPx() * 0.06f
                    rotationZ = sin(t + 0.6f) * 3f
                }
            },
    )
}

/**
 * Every AI feature shows the 4-point sparkle + "AI" in the red gradient (DESIGN.md "AI marker").
 */
@Composable
fun AiBadge(modifier: Modifier = Modifier, showText: Boolean = true) {
    val c = Deftly.colors
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        Icon(Icons.Rounded.AutoAwesome, contentDescription = stringResource(R.string.ai_badge_cd), tint = c.accent, modifier = Modifier.size(16.dp))
        if (showText) {
            Text(
                stringResource(R.string.ai_badge),
                style = MaterialTheme.typography.labelMedium.copy(
                    brush = Brush.linearGradient(c.gradient),
                    fontWeight = FontWeight.ExtraBold,
                ),
            )
        }
    }
}

/** A label followed by the AI marker, e.g. "Chat with this PDF ✦AI". */
@Composable
fun AiLabel(text: String, modifier: Modifier = Modifier, style: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.titleMedium) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(text, style = style, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
        AiBadge()
    }
}

@Composable
fun pastelFor(tool: ToolInfo): Color = Color(if (Deftly.colors.dark) tool.pastelDark else tool.pastelLight)

/**
 * Big soft pastel tool card: 3D emoji overflowing the top-right corner with a float loop, bold
 * title bottom-left (DESIGN.md). Two per row on phones.
 */
@Composable
fun ToolCard(
    tool: ToolInfo,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    badge: String? = null,
    index: Int = 0,
) {
    val interaction = remember { MutableInteractionSource() }
    Box(modifier.padding(top = 14.dp)) {
        Surface(
            onClick = onClick,
            shape = CardShape,
            color = pastelFor(tool),
            interactionSource = interaction,
            modifier = Modifier.fillMaxWidth().aspectRatio(if (subtitle != null) 0.92f else 1.08f).pressScale(interaction, 0.97f),
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.Bottom) {
                if (badge != null) {
                    Badge(badge)
                    Spacer(Modifier.height(6.dp))
                }
                Spacer(Modifier.weight(1f))
                Text(
                    stringResource(tool.name),
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subtitle != null) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = Deftly.colors.ink2,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
        Emoji3D(
            tool.emoji,
            size = 76.dp,
            delay = index * 0.17f,
            modifier = Modifier.align(Alignment.TopEnd).offset(x = 6.dp, y = (-14).dp),
        )
    }
}

/** Vivid promo tones (dashboard `tone`): gradient stops + whether text is light. */
data class PromoTone(val stops: List<Color>, val lightText: Boolean)

fun promoTone(tone: String, accentGradient: List<Color>): PromoTone = when (tone) {
    "dark" -> PromoTone(listOf(Color(0xFF26262B), Color(0xFF0B0B0C)), true)
    "lavender" -> PromoTone(listOf(Color(0xFF8B7BFF), Color(0xFF4B3BCF)), true)
    "mint" -> PromoTone(listOf(Color(0xFF2FCB8E), Color(0xFF0E7C57)), true)
    "peach" -> PromoTone(listOf(Color(0xFFFF9A6B), Color(0xFFD9542B)), true)
    "sky" -> PromoTone(listOf(Color(0xFF5AA8FF), Color(0xFF1E5FD1)), true)
    "butter" -> PromoTone(listOf(Color(0xFFFFD84D), Color(0xFFF0A500)), false)
    else -> PromoTone(accentGradient, true)
}

/**
 * Auto-advancing promo carousel (`/config` → `promos`): rounded 28dp vivid cards, a 3D emoji
 * spilling out on the right with a bob/wiggle loop, title, subtitle and a CTA chip.
 */
@Composable
fun PromoCarousel(promos: List<Promo>, onOpen: (Promo) -> Unit, modifier: Modifier = Modifier) {
    if (promos.isEmpty()) return
    val c = Deftly.colors
    val pager = rememberPagerState { promos.size }
    val reduce = Deftly.reduceMotion
    val dragged by pager.interactionSource.collectIsDraggedAsState()
    if (!reduce && promos.size > 1) {
        LaunchedEffect(pager, dragged) {
            if (dragged) return@LaunchedEffect
            while (true) {
                delay(5_000)
                pager.animateScrollToPage((pager.currentPage + 1) % promos.size)
            }
        }
    }
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        HorizontalPager(
            pager,
            contentPadding = PaddingValues(horizontal = 20.dp),
            pageSpacing = 12.dp,
            modifier = Modifier.fillMaxWidth(),
        ) { i ->
            val promo = promos[i]
            val tone = promoTone(promo.tone, c.gradient)
            val fg = if (tone.lightText) Color.White else c.black
            Box(Modifier.fillMaxWidth().padding(top = 16.dp)) {
                Surface(onClick = { onOpen(promo) }, shape = CardShape, color = Color.Transparent, modifier = Modifier.fillMaxWidth().height(148.dp)) {
                    Box(Modifier.background(Brush.linearGradient(tone.stops, start = Offset.Zero, end = Offset.Infinite)).padding(18.dp)) {
                        Column(Modifier.fillMaxWidth(0.64f).align(Alignment.CenterStart), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(promo.title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold), color = fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            if (promo.subtitle.isNotBlank()) {
                                Text(promo.subtitle, style = MaterialTheme.typography.bodySmall, color = fg.copy(alpha = 0.88f), maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            if (promo.cta.isNotBlank()) {
                                Text(
                                    promo.cta,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (tone.lightText) c.black else Color.White,
                                    modifier = Modifier.padding(top = 4.dp).clip(PillShape)
                                        .background(if (tone.lightText) Color.White else c.black).padding(horizontal = 12.dp, vertical = 5.dp),
                                )
                            }
                        }
                    }
                }
                WigglingEmoji(Emoji.forKey(promo.emoji), Modifier.align(Alignment.TopEnd).offset(x = (-6).dp, y = (-14).dp), delay = i * 0.3f)
            }
        }
        if (promos.size > 1) {
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(promos.size) { i ->
                    Box(
                        Modifier.height(6.dp).width(if (i == pager.currentPage) 18.dp else 6.dp).clip(PillShape)
                            .background(if (i == pager.currentPage) c.accent else c.line),
                    )
                }
            }
        }
    }
}

/** Big 3D emoji with a bob + wiggle loop (still under Reduce Motion). */
@Composable
private fun WigglingEmoji(@DrawableRes res: Int, modifier: Modifier, delay: Float) {
    val phase = rememberLoopPhase(3_200, still = 0.25f)
    Image(
        painterResource(res),
        contentDescription = null,
        modifier = modifier.size(112.dp).graphicsLayer {
            val t = ((phase.value + delay) % 1f) * 2f * PI.toFloat()
            translationY = sin(t) * 6.dp.toPx()
            rotationZ = sin(t * 2f) * 6f
        },
    )
}
