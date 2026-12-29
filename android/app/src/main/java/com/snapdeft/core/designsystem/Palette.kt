package com.snapdeft.core.designsystem

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Brand tokens from DESIGN-v3 (warm paper neutrals + one accent) as plain ARGB longs so the mapping logic stays
 * pure and unit-testable on the JVM. Compose converts them with `Color(long)`.
 */
object BrandTokens {
    const val RED = 0xFFC8283A
    const val RED_DARK = 0xFFD63A4B
    const val RED_DEEP = 0xFF8C1C29
    const val RED_LIGHT = 0xFFFF8A92
    const val BLACK = 0xFF1C1A17
    const val WHITE = 0xFFFFFFFF

    object Light {
        const val INK = 0xFF1C1A17
        const val INK2 = 0xFF57524B
        const val MUTED = 0xFF78726A
        const val PAPER = 0xFFF7F5F1
        const val SURFACE = 0xFFFFFFFF
        const val RAISED = 0xFFF0EDE8
        /** Hairline: ink @ 9% on paper. */
        const val LINE = 0xFFE3E0DB
        const val SPARK = 0xFFC8283A
        const val SUCCESS = 0xFF0F9F74
        const val WARNING = 0xFFB87800
        const val DANGER = 0xFFD81D36
    }

    object Dark {
        const val INK = 0xFFEEEAE4
        const val INK2 = 0xFFA9A39A
        const val MUTED = 0xFF8A847B
        const val PAPER = 0xFF141312
        const val SURFACE = 0xFF1B1A18
        const val RAISED = 0xFF252321
        /** Hairline: ink @ 8% on page. */
        const val LINE = 0xFF2E2C29
        const val SPARK = 0xFFD63A4B
        const val SUCCESS = 0xFF3DD9A4
        const val WARNING = 0xFFFFC24D
        const val DANGER = 0xFFFF5468
    }

    /** Text on an accent turns near-black above this WCAG relative luminance. */
    const val ON_ACCENT_LUMINANCE_THRESHOLD = 0.42

    /** DESIGN.md v2: the signature gradient is accent → accent mixed 50% with black (no light red). */
    const val RED_DARK_DEEP = 0xFF8E0E1C
    const val GRADIENT_DEEP_MIX = 0.5f
    const val GRADIENT_LIGHT_MIX = 0.5f
}

/** The 9 user-selectable presets — same ids and order on every platform. */
enum class AccentPreset(val id: String, val hex: Long) {
    Crimson("crimson", 0xFFC8283A),
    Ruby("ruby", 0xFF9E1830),
    Coral("coral", 0xFFC43C3C),
    Sunset("sunset", 0xFFB9480F),
    Amber("amber", 0xFF8F5D00),
    Mint("mint", 0xFF0B7A5A),
    Ocean("ocean", 0xFF0B62C4),
    Iris("iris", 0xFF4C3FD6),
    Graphite("graphite", 0xFF3F444C);

    companion object {
        val Default = Crimson
        fun fromId(id: String?): AccentPreset? = entries.firstOrNull { it.id == id }
    }
}

/**
 * What the user picked in Appearance: a preset id, `custom` (with [customHex]) or Android's
 * `dynamic` (Material You, Android 12+). Unknown ids fall back to Crimson.
 */
data class AccentChoice(val id: String = AccentPreset.Default.id, val customHex: String? = null) {
    val isCustom: Boolean get() = id == CUSTOM
    val isDynamic: Boolean get() = id == DYNAMIC
    val preset: AccentPreset? get() = AccentPreset.fromId(id)

    companion object {
        const val CUSTOM = "custom"
        const val DYNAMIC = "dynamic"
        val Default = AccentChoice()

        /** Normalises a stored id (e.g. from a newer client) to something this build knows. */
        fun of(id: String?, customHex: String?): AccentChoice = when {
            id == CUSTOM && ColorMath.parseHex(customHex) != null -> AccentChoice(CUSTOM, ColorMath.normalizeHex(customHex))
            id == DYNAMIC -> AccentChoice(DYNAMIC, ColorMath.normalizeHex(customHex))
            AccentPreset.fromId(id) != null -> AccentChoice(id!!, ColorMath.normalizeHex(customHex))
            else -> AccentChoice(AccentPreset.Default.id, ColorMath.normalizeHex(customHex))
        }
    }
}

/** Everything derived from one accent in one appearance. All values are ARGB. */
data class AccentColors(
    /** The accent as shown in the UI (dark mode lifts it slightly). */
    val accent: Long,
    /** White, or near-black when the accent is light (luminance > 0.42). */
    val onAccent: Long,
    /** Gradient start: accent mixed with black. */
    val deep: Long,
    /** Gradient end: accent mixed with white. */
    val light: Long,
)

object AccentMapper {

    /** The seed hex for a choice (dynamic resolves to brand red; the theme swaps in Material You). */
    fun seed(choice: AccentChoice): Long = when {
        choice.isCustom -> ColorMath.parseHex(choice.customHex) ?: BrandTokens.RED
        else -> choice.preset?.hex ?: BrandTokens.RED
    }

    /**
     * The accent used on screen. Brand red has a specified dark variant (#FF3B52); other presets
     * and custom colours are lifted towards white in dark mode only when they're too dim to read
     * on near-black surfaces.
     */
    fun displayAccent(seed: Long, dark: Boolean): Long {
        if (!dark) return seed or 0xFF000000
        if ((seed and 0xFFFFFF) == (BrandTokens.RED and 0xFFFFFF)) return BrandTokens.RED_DARK
        val lum = ColorMath.luminance(seed)
        return when {
            lum < 0.06 -> ColorMath.blend(seed, BrandTokens.WHITE, 0.28f)
            lum < 0.12 -> ColorMath.blend(seed, BrandTokens.WHITE, 0.14f)
            else -> seed or 0xFF000000
        }
    }

    fun onAccent(accent: Long): Long =
        if (ColorMath.luminance(accent) > BrandTokens.ON_ACCENT_LUMINANCE_THRESHOLD) BrandTokens.BLACK else BrandTokens.WHITE

    fun gradientDeep(accent: Long): Long = when (accent and 0xFFFFFF) {
        BrandTokens.RED and 0xFFFFFF -> BrandTokens.RED_DEEP
        BrandTokens.RED_DARK and 0xFFFFFF -> BrandTokens.RED_DARK_DEEP
        else -> ColorMath.blend(accent, 0xFF000000, BrandTokens.GRADIENT_DEEP_MIX)
    }
    fun gradientLight(accent: Long): Long = ColorMath.blend(accent, BrandTokens.WHITE, BrandTokens.GRADIENT_LIGHT_MIX)

    fun colors(seed: Long, dark: Boolean): AccentColors {
        val accent = displayAccent(seed, dark)
        return AccentColors(
            accent = accent,
            onAccent = onAccent(accent),
            deep = gradientDeep(accent),
            light = gradientLight(accent),
        )
    }

    fun colors(choice: AccentChoice, dark: Boolean): AccentColors = colors(seed(choice), dark)
}

/** A full Material colour set for one accent + appearance. All values are ARGB. */
data class SchemeColors(
    val primary: Long,
    val onPrimary: Long,
    val primaryContainer: Long,
    val onPrimaryContainer: Long,
    val secondary: Long,
    val onSecondary: Long,
    val secondaryContainer: Long,
    val onSecondaryContainer: Long,
    val tertiary: Long,
    val onTertiary: Long,
    val tertiaryContainer: Long,
    val onTertiaryContainer: Long,
    val background: Long,
    val onBackground: Long,
    val surface: Long,
    val onSurface: Long,
    val surfaceVariant: Long,
    val onSurfaceVariant: Long,
    val outline: Long,
    val outlineVariant: Long,
    val error: Long,
    val onError: Long,
    val errorContainer: Long,
    val onErrorContainer: Long,
    val surfaceContainerLowest: Long,
    val surfaceContainerLow: Long,
    val surfaceContainer: Long,
    val surfaceContainerHigh: Long,
    val surfaceContainerHighest: Long,
    val inverseSurface: Long,
    val inverseOnSurface: Long,
    val inversePrimary: Long,
)

object SchemeMapper {

    fun scheme(seed: Long, dark: Boolean): SchemeColors {
        val a = AccentMapper.colors(seed, dark)
        return if (dark) dark(a) else light(a)
    }

    private fun light(a: AccentColors): SchemeColors {
        val t = BrandTokens.Light
        val secondary = a.deep
        return SchemeColors(
            primary = a.accent,
            onPrimary = a.onAccent,
            primaryContainer = ColorMath.blend(t.SURFACE, a.accent, 0.14f),
            onPrimaryContainer = ColorMath.blend(a.accent, t.INK, 0.55f),
            secondary = secondary,
            onSecondary = AccentMapper.onAccent(secondary),
            secondaryContainer = ColorMath.blend(t.SURFACE, a.accent, 0.08f),
            onSecondaryContainer = ColorMath.blend(a.accent, t.INK, 0.6f),
            tertiary = ColorMath.blend(a.accent, t.INK, 0.25f),
            onTertiary = BrandTokens.WHITE,
            tertiaryContainer = ColorMath.blend(t.SURFACE, a.accent, 0.1f),
            onTertiaryContainer = t.INK,
            background = t.PAPER,
            onBackground = t.INK,
            surface = t.SURFACE,
            onSurface = t.INK,
            surfaceVariant = 0xFFF1EFEF,
            onSurfaceVariant = t.INK2,
            outline = ColorMath.blend(t.LINE, t.INK2, 0.45f),
            outlineVariant = t.LINE,
            error = t.DANGER,
            onError = BrandTokens.WHITE,
            errorContainer = ColorMath.blend(t.SURFACE, t.DANGER, 0.12f),
            onErrorContainer = ColorMath.blend(t.DANGER, t.INK, 0.4f),
            surfaceContainerLowest = 0xFFFFFFFF,
            surfaceContainerLow = 0xFFFBFAFA,
            surfaceContainer = ColorMath.blend(0xFFF4F2F2, a.accent, 0.015f),
            surfaceContainerHigh = ColorMath.blend(0xFFEFEDED, a.accent, 0.02f),
            surfaceContainerHighest = ColorMath.blend(0xFFE9E6E6, a.accent, 0.025f),
            inverseSurface = BrandTokens.BLACK,
            inverseOnSurface = BrandTokens.Dark.INK,
            inversePrimary = AccentMapper.displayAccent(a.accent, dark = true),
        )
    }

    private fun dark(a: AccentColors): SchemeColors {
        val t = BrandTokens.Dark
        val secondary = ColorMath.blend(a.accent, BrandTokens.WHITE, 0.15f)
        return SchemeColors(
            primary = a.accent,
            onPrimary = a.onAccent,
            primaryContainer = ColorMath.blend(t.SURFACE, a.accent, 0.26f),
            onPrimaryContainer = ColorMath.blend(a.accent, BrandTokens.WHITE, 0.7f),
            secondary = secondary,
            onSecondary = AccentMapper.onAccent(secondary),
            secondaryContainer = ColorMath.blend(t.SURFACE, a.accent, 0.16f),
            onSecondaryContainer = ColorMath.blend(a.accent, BrandTokens.WHITE, 0.75f),
            tertiary = ColorMath.blend(a.accent, BrandTokens.WHITE, 0.2f),
            onTertiary = BrandTokens.BLACK,
            tertiaryContainer = ColorMath.blend(t.SURFACE, a.deep, 0.5f),
            onTertiaryContainer = t.INK,
            background = t.PAPER,
            onBackground = t.INK,
            surface = t.SURFACE,
            onSurface = t.INK,
            surfaceVariant = 0xFF1C1B1D,
            onSurfaceVariant = t.INK2,
            outline = ColorMath.blend(t.LINE, t.INK2, 0.4f),
            outlineVariant = t.LINE,
            error = t.DANGER,
            onError = BrandTokens.BLACK,
            errorContainer = ColorMath.blend(t.SURFACE, t.DANGER, 0.22f),
            onErrorContainer = ColorMath.blend(t.DANGER, BrandTokens.WHITE, 0.6f),
            surfaceContainerLowest = 0xFF0A0A0B,
            surfaceContainerLow = 0xFF0F0F10,
            surfaceContainer = ColorMath.blend(0xFF161617, a.accent, 0.02f),
            surfaceContainerHigh = ColorMath.blend(0xFF1D1C1E, a.accent, 0.03f),
            surfaceContainerHighest = ColorMath.blend(0xFF252426, a.accent, 0.035f),
            inverseSurface = BrandTokens.Light.PAPER,
            inverseOnSurface = BrandTokens.Light.INK,
            inversePrimary = ColorMath.blend(a.accent, 0xFF000000, 0.2f),
        )
    }
}

/** Small, dependency-free colour helpers (sRGB, ARGB longs). */
object ColorMath {
    fun alpha(c: Long): Int = ((c shr 24) and 0xFF).toInt()
    fun red(c: Long): Int = ((c shr 16) and 0xFF).toInt()
    fun green(c: Long): Int = ((c shr 8) and 0xFF).toInt()
    fun blue(c: Long): Int = (c and 0xFF).toInt()

    fun argb(a: Int, r: Int, g: Int, b: Int): Long =
        ((a.toLong() and 0xFF) shl 24) or ((r.toLong() and 0xFF) shl 16) or
            ((g.toLong() and 0xFF) shl 8) or (b.toLong() and 0xFF)

    /** Linear blend from [from] (t = 0) to [to] (t = 1). */
    fun blend(from: Long, to: Long, t: Float): Long {
        val k = t.coerceIn(0f, 1f)
        fun mix(a: Int, b: Int) = (a + (b - a) * k).roundToInt().coerceIn(0, 255)
        return argb(
            mix(alpha(from), alpha(to)),
            mix(red(from), red(to)),
            mix(green(from), green(to)),
            mix(blue(from), blue(to)),
        )
    }

    /** WCAG 2.x relative luminance (0 = black, 1 = white). */
    fun luminance(c: Long): Double {
        fun ch(v: Int): Double {
            val s = v / 255.0
            return if (s <= 0.03928) s / 12.92 else ((s + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * ch(red(c)) + 0.7152 * ch(green(c)) + 0.0722 * ch(blue(c))
    }

    fun contrast(a: Long, b: Long): Double {
        val la = luminance(a)
        val lb = luminance(b)
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }

    fun withAlpha(c: Long, alpha: Float): Long =
        argb((alpha.coerceIn(0f, 1f) * 255).roundToInt(), red(c), green(c), blue(c))

    /** "#RRGGBB" (upper-case, no alpha). */
    fun toHex(c: Long): String = "#%06X".format(c and 0xFFFFFF)

    /** Parses "#RGB", "#RRGGBB", "RRGGBB" or "#AARRGGBB" (alpha ignored) → opaque ARGB, or null. */
    fun parseHex(text: String?): Long? {
        val s = text?.trim()?.removePrefix("#") ?: return null
        if (s.any { it !in '0'..'9' && it.lowercaseChar() !in 'a'..'f' }) return null
        val rgb = when (s.length) {
            3 -> s.map { "$it$it" }.joinToString("")
            6 -> s
            8 -> s.substring(2)
            else -> return null
        }
        return rgb.toLong(16) or 0xFF000000
    }

    fun normalizeHex(text: String?): String? = parseHex(text)?.let(::toHex)

    // ---- HSV (for the custom colour picker) ------------------------------------------------

    /** [h] 0..360, [s] and [v] 0..1 → opaque ARGB. */
    fun hsvToColor(h: Float, s: Float, v: Float): Long {
        val hh = ((h % 360f) + 360f) % 360f
        val ss = s.coerceIn(0f, 1f)
        val vv = v.coerceIn(0f, 1f)
        val c = vv * ss
        val x = c * (1 - abs((hh / 60f) % 2 - 1))
        val m = vv - c
        val (r1, g1, b1) = when {
            hh < 60 -> Triple(c, x, 0f)
            hh < 120 -> Triple(x, c, 0f)
            hh < 180 -> Triple(0f, c, x)
            hh < 240 -> Triple(0f, x, c)
            hh < 300 -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        fun ch(f: Float) = ((f + m) * 255f).roundToInt().coerceIn(0, 255)
        return argb(255, ch(r1), ch(g1), ch(b1))
    }

    /** ARGB → floatArrayOf(h 0..360, s 0..1, v 0..1). */
    fun colorToHsv(c: Long): FloatArray {
        val r = red(c) / 255f
        val g = green(c) / 255f
        val b = blue(c) / 255f
        val mx = maxOf(r, g, b)
        val mn = minOf(r, g, b)
        val d = mx - mn
        val h = when {
            d == 0f -> 0f
            mx == r -> 60f * (((g - b) / d) % 6f)
            mx == g -> 60f * (((b - r) / d) + 2f)
            else -> 60f * (((r - g) / d) + 4f)
        }.let { if (it < 0f) it + 360f else it }
        val s = if (mx == 0f) 0f else d / mx
        return floatArrayOf(h, s, mx)
    }
}
