package com.snapdeft.core.designsystem

import android.animation.ValueAnimator
import android.os.Build
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class Appearance(val id: String) {
    System("system"), Light("light"), Dark("dark");

    companion object {
        fun fromId(id: String?): Appearance = entries.firstOrNull { it.id == id } ?: System
    }
}

/** Brand colours Material's ColorScheme has no slot for. */
@Immutable
data class SnapdeftColors(
    val dark: Boolean,
    val accent: Color,
    val onAccent: Color,
    /** Signature gradient start (accent mixed with black). */
    val gradientDeep: Color,
    /** Signature gradient end (accent mixed with white). */
    val gradientLight: Color,
    val spark: Color,
    val black: Color,
    val success: Color,
    val warning: Color,
    val danger: Color,
    val ink: Color,
    val ink2: Color,
    val paper: Color,
    val surface: Color,
    val line: Color,
    /** Floating chrome fill: `surface` at 72% (more opaque where blur isn't available). */
    val glass: Color,
    /** 1px inner highlight on glass. */
    val glassStroke: Color,
    /** Soft accent-tinted shadow colour (never pure black). */
    val shadow: Color,
) {
    /** Design v3 is flat: "gradient" stays for API compatibility but is a single solid accent. */
    val gradient: List<Color> get() = listOf(accent, accent)
}

val LocalSnapdeftColors = staticCompositionLocalOf { snapdeftColors(dark = false, accent = Color(BrandTokens.RED)) }

/** True when the user (system "Remove animations" or the in-app toggle) asked for reduced motion. */
val LocalReduceMotion = staticCompositionLocalOf { false }

fun snapdeftColors(dark: Boolean, accent: Color): SnapdeftColors {
    val a = accent.toArgb().toLong() and 0xFFFFFFFFL
    val onAccent = Color(AccentMapper.onAccent(a))
    val deep = Color(AccentMapper.gradientDeep(a))
    val light = Color(AccentMapper.gradientLight(a))
    val glassAlpha = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) 0.72f else 0.92f
    return if (dark) {
        SnapdeftColors(
            dark = true, accent = accent, onAccent = onAccent, gradientDeep = deep, gradientLight = light,
            spark = Color(BrandTokens.Dark.SPARK),
            black = Color(BrandTokens.BLACK),
            success = Color(BrandTokens.Dark.SUCCESS),
            warning = Color(BrandTokens.Dark.WARNING),
            danger = Color(BrandTokens.Dark.DANGER),
            ink = Color(BrandTokens.Dark.INK),
            ink2 = Color(BrandTokens.Dark.INK2),
            paper = Color(BrandTokens.Dark.PAPER),
            surface = Color(BrandTokens.Dark.SURFACE),
            line = Color(BrandTokens.Dark.LINE),
            glass = Color(BrandTokens.Dark.SURFACE).copy(alpha = glassAlpha),
            glassStroke = Color.White.copy(alpha = 0.08f),
            shadow = Color.Black.copy(alpha = 0.32f),
        )
    } else {
        SnapdeftColors(
            dark = false, accent = accent, onAccent = onAccent, gradientDeep = deep, gradientLight = light,
            spark = Color(BrandTokens.Light.SPARK),
            black = Color(BrandTokens.BLACK),
            success = Color(BrandTokens.Light.SUCCESS),
            warning = Color(BrandTokens.Light.WARNING),
            danger = Color(BrandTokens.Light.DANGER),
            ink = Color(BrandTokens.Light.INK),
            ink2 = Color(BrandTokens.Light.INK2),
            paper = Color(BrandTokens.Light.PAPER),
            surface = Color(BrandTokens.Light.SURFACE),
            line = Color(BrandTokens.Light.LINE),
            glass = Color(BrandTokens.Light.SURFACE).copy(alpha = glassAlpha),
            glassStroke = Color.White.copy(alpha = 0.65f),
            shadow = Color.Black.copy(alpha = 0.08f),
        )
    }
}

fun SchemeColors.toColorScheme(dark: Boolean): ColorScheme {
    val base = if (dark) darkColorScheme() else lightColorScheme()
    return base.copy(
        primary = Color(primary),
        onPrimary = Color(onPrimary),
        primaryContainer = Color(primaryContainer),
        onPrimaryContainer = Color(onPrimaryContainer),
        inversePrimary = Color(inversePrimary),
        secondary = Color(secondary),
        onSecondary = Color(onSecondary),
        secondaryContainer = Color(secondaryContainer),
        onSecondaryContainer = Color(onSecondaryContainer),
        tertiary = Color(tertiary),
        onTertiary = Color(onTertiary),
        tertiaryContainer = Color(tertiaryContainer),
        onTertiaryContainer = Color(onTertiaryContainer),
        background = Color(background),
        onBackground = Color(onBackground),
        surface = Color(surface),
        onSurface = Color(onSurface),
        surfaceVariant = Color(surfaceVariant),
        onSurfaceVariant = Color(onSurfaceVariant),
        surfaceTint = Color(primary),
        inverseSurface = Color(inverseSurface),
        inverseOnSurface = Color(inverseOnSurface),
        error = Color(error),
        onError = Color(onError),
        errorContainer = Color(errorContainer),
        onErrorContainer = Color(onErrorContainer),
        outline = Color(outline),
        outlineVariant = Color(outlineVariant),
        surfaceBright = Color(surfaceContainerLowest),
        surfaceDim = Color(surfaceContainerHighest),
        surfaceContainerLowest = Color(surfaceContainerLowest),
        surfaceContainerLow = Color(surfaceContainerLow),
        surfaceContainer = Color(surfaceContainer),
        surfaceContainerHigh = Color(surfaceContainerHigh),
        surfaceContainerHighest = Color(surfaceContainerHighest),
    )
}

/** Radii: 10 chips · 16 controls · 24 cards · 32 sheets · full pills. */
val SnapdeftShapes = Shapes(
    extraSmall = RoundedCornerShape(14.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(24.dp),
    large = RoundedCornerShape(28.dp),
    extraLarge = RoundedCornerShape(32.dp),
)

object SnapdeftRadius {
    /** Design v3: 8 tags · 14 controls · 24 cards · 28 panels/banners. */
    val chip = 8.dp
    val control = 14.dp
    val card = 24.dp
    val sheet = 28.dp
}

/** Material 3 type scale tuned to BRAND.md (Display 40/34 · Title 28 · Headline 22 · Body 16 · Caption 13 · Micro 11). */
val SnapdeftTypography: Typography = Typography().let { t ->
    t.copy(
        displayLarge = t.displayLarge.copy(fontSize = 40.sp, lineHeight = 46.sp, letterSpacing = (-1.0).sp, fontWeight = FontWeight.SemiBold),
        displayMedium = t.displayMedium.copy(fontSize = 34.sp, lineHeight = 40.sp, letterSpacing = (-0.8).sp, fontWeight = FontWeight.SemiBold),
        displaySmall = t.displaySmall.copy(fontSize = 30.sp, lineHeight = 36.sp, letterSpacing = (-0.6).sp, fontWeight = FontWeight.SemiBold),
        headlineLarge = t.headlineLarge.copy(fontSize = 28.sp, lineHeight = 34.sp, letterSpacing = (-0.5).sp, fontWeight = FontWeight.SemiBold),
        headlineMedium = t.headlineMedium.copy(fontSize = 24.sp, lineHeight = 30.sp, letterSpacing = (-0.3).sp, fontWeight = FontWeight.SemiBold),
        headlineSmall = t.headlineSmall.copy(fontSize = 22.sp, lineHeight = 28.sp, letterSpacing = (-0.2).sp, fontWeight = FontWeight.SemiBold),
        titleLarge = t.titleLarge.copy(fontWeight = FontWeight.SemiBold),
        titleMedium = t.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        bodyLarge = t.bodyLarge.copy(fontSize = 16.sp, lineHeight = 24.sp),
        bodySmall = t.bodySmall.copy(fontSize = 13.sp, lineHeight = 18.sp),
        labelSmall = t.labelSmall.copy(fontSize = 11.sp, lineHeight = 14.sp),
    )
}

/** Tabular figures for timers, sizes and counters. */
val NumericStyle = TextStyle(fontFeatureSettings = "tnum")

object SnapdeftMotion {
    const val MICRO = 120
    const val STANDARD = 220
    const val EMPHASISED = 380

    /** Calm loops (BRAND.md). */
    const val AURORA_MS = 20_000
    const val GRADIENT_PAN_MS = 8_000
    const val RING_MS = 14_000
    const val FLOAT_MS = 6_000

    /** Springs everywhere: Compose `spring(dampingRatio = 0.8f)`. Snaps when motion is reduced. */
    fun <T> spring(reduceMotion: Boolean = false, stiffness: Float = Spring.StiffnessMediumLow): FiniteAnimationSpec<T> =
        if (reduceMotion) snap() else spring(dampingRatio = 0.8f, stiffness = stiffness)
}

/**
 * Material 3 1.4's MotionScheme API is internal, so Snapdeft's springs (damping 0.8, snapping under
 * Reduce Motion) are applied via [SnapdeftMotion.spring] in our own components instead.
 */

fun systemAnimationsDisabled(): Boolean = !ValueAnimator.areAnimatorsEnabled()

@Composable
fun isDarkTheme(appearance: Appearance): Boolean = when (appearance) {
    Appearance.System -> isSystemInDarkTheme()
    Appearance.Light -> false
    Appearance.Dark -> true
}

@Composable
fun SnapdeftTheme(
    accent: AccentChoice = AccentChoice.Default,
    appearance: Appearance = Appearance.System,
    reduceMotion: Boolean = false,
    content: @Composable () -> Unit,
) {
    val dark = isDarkTheme(appearance)
    val context = LocalContext.current
    val scheme = remember(accent, dark) {
        if (accent.isDynamic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val dyn = if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
            // Keep Snapdeft's near-black / paper surfaces so the brand still reads.
            val brand = SchemeMapper.scheme(dyn.primary.toArgb().toLong() and 0xFFFFFFFFL, dark).toColorScheme(dark)
            brand.copy(
                primary = dyn.primary, onPrimary = dyn.onPrimary,
                primaryContainer = dyn.primaryContainer, onPrimaryContainer = dyn.onPrimaryContainer,
                secondary = dyn.secondary, onSecondary = dyn.onSecondary,
                secondaryContainer = dyn.secondaryContainer, onSecondaryContainer = dyn.onSecondaryContainer,
                tertiary = dyn.tertiary, onTertiary = dyn.onTertiary,
            )
        } else {
            SchemeMapper.scheme(AccentMapper.seed(accent), dark).toColorScheme(dark)
        }
    }
    val extras = remember(scheme, dark) { snapdeftColors(dark, scheme.primary) }
    val reduce = reduceMotion || remember { systemAnimationsDisabled() }

    MaterialTheme(
        colorScheme = scheme,
        shapes = SnapdeftShapes,
        typography = SnapdeftTypography,
    ) {
        CompositionLocalProvider(
            LocalSnapdeftColors provides extras,
            LocalReduceMotion provides reduce,
            content = content,
        )
    }
}

object Snapdeft {
    val colors: SnapdeftColors
        @Composable @ReadOnlyComposable get() = LocalSnapdeftColors.current
    val reduceMotion: Boolean
        @Composable @ReadOnlyComposable get() = LocalReduceMotion.current
}
