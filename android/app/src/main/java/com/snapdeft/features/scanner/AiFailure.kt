package com.snapdeft.features.scanner

import android.content.Context
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import com.snapdeft.R
import com.snapdeft.core.nav.AppNavigator
import com.snapdeft.core.network.ApiException
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.CancellationException

/**
 * Shows a friendly snackbar for a failed AI call. Out of AI credits (`rate_limited`) or a plan
 * gate (`forbidden`) offers "See plans" (More → Plans). Shared by scanner, QR and recorder.
 */
suspend fun SnackbarHostState.showAiFailure(error: Throwable, context: Context, nav: AppNavigator) {
    if (error is CancellationException) throw error
    val upsell = error is ApiException &&
        (error.code == ApiException.CODE_RATE_LIMITED || error.code == ApiException.CODE_FORBIDDEN)
    val text = if (upsell) context.getString(R.string.scanner_ai_out_of_credits) else error.userMessage(context)
    val result = showSnackbar(
        message = text,
        actionLabel = if (upsell) context.getString(R.string.scanner_see_plans) else null,
        duration = if (upsell) SnackbarDuration.Long else SnackbarDuration.Short,
    )
    if (result == SnackbarResult.ActionPerformed) nav.openSettings("plans")
}
