package com.snapdeft.core.haptics

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView

/**
 * Haptics per docs/BRAND.md:
 * | Toggle / picker change | CLOCK_TICK / SEGMENT_TICK |
 * | Code detected / capture | CONFIRM |
 * | Task finished / saved   | CONFIRM |
 * | Error / limit reached   | REJECT  |
 * | Record start/stop       | LONG_PRESS |
 * Users can turn haptics off in Settings (on by default).
 */
class Haptics(private val view: View?, private val enabled: () -> Boolean) {

    private fun perform(constant: Int) {
        if (!enabled()) return
        view?.performHapticFeedback(constant)
    }

    /** Toggle / picker / segmented change. */
    fun tick() = perform(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) HapticFeedbackConstants.SEGMENT_TICK
        else HapticFeedbackConstants.CLOCK_TICK,
    )

    /** Code detected, photo captured. */
    fun capture() = confirm()

    /** Task finished / file saved. */
    fun success() = confirm()

    fun confirm() = perform(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM
        else HapticFeedbackConstants.VIRTUAL_KEY,
    )

    /** Error / quota reached. */
    fun error() = perform(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.REJECT
        else HapticFeedbackConstants.LONG_PRESS,
    )

    /** Recording start / stop. */
    fun heavy() = perform(HapticFeedbackConstants.LONG_PRESS)

    companion object {
        val None = Haptics(null) { false }
    }
}

val LocalHaptics = staticCompositionLocalOf { Haptics.None }

@Composable
fun rememberHaptics(enabled: Boolean): Haptics {
    val view = LocalView.current
    val enabledState = rememberUpdatedState(enabled)
    return remember(view) { Haptics(view) { enabledState.value } }
}
