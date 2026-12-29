package com.snapdeft.core.ui

import android.content.Context
import com.snapdeft.R
import com.snapdeft.core.auth.AuthErrorKind
import com.snapdeft.core.auth.AuthException
import com.snapdeft.core.network.ApiException
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.ceil

/** Maps API failures to short, friendly, localized text (falls back to the server's message). */
fun ApiException.userMessage(context: Context): String = when (code) {
    ApiException.CODE_NETWORK -> context.getString(R.string.error_network)
    ApiException.CODE_NOT_SIGNED_IN, ApiException.CODE_UNAUTHORIZED -> context.getString(R.string.error_sign_in_again)
    ApiException.CODE_AUTH_NOT_CONFIGURED -> context.getString(R.string.auth_not_configured)
    ApiException.CODE_RATE_LIMITED -> {
        val secs = retryAfterSeconds
        if (secs != null && secs > 0) {
            val hours = ceil(secs / 3600.0).toInt().coerceAtLeast(1)
            context.resources.getQuantityString(R.plurals.error_rate_limited_hours, hours, hours)
        } else context.getString(R.string.error_rate_limited)
    }
    ApiException.CODE_PAYLOAD_TOO_LARGE -> context.getString(R.string.error_too_large)
    ApiException.CODE_TOOL_DISABLED -> context.getString(R.string.error_tool_disabled)
    ApiException.CODE_EMAIL_NOT_VERIFIED -> context.getString(R.string.error_email_not_verified)
    ApiException.CODE_PROVIDER_ERROR -> context.getString(R.string.error_provider)
    ApiException.CODE_MAINTENANCE -> context.getString(R.string.error_maintenance)
    ApiException.CODE_PROVIDER_NOT_CONFIGURED, ApiException.CODE_BACKEND_NOT_CONFIGURED ->
        context.getString(R.string.error_unavailable)
    ApiException.CODE_BAD_RESPONSE -> context.getString(R.string.error_generic)
    else -> message.takeIf { it.isNotBlank() && !it.startsWith("Request failed") } ?: context.getString(R.string.error_generic)
}

fun AuthException.userMessage(context: Context): String = context.getString(
    when (kind) {
        AuthErrorKind.NotConfigured -> R.string.auth_not_configured
        AuthErrorKind.Cancelled -> R.string.auth_error_cancelled
        AuthErrorKind.NoGoogleAccount -> R.string.auth_error_no_google
        AuthErrorKind.InvalidCredentials -> R.string.auth_error_invalid
        AuthErrorKind.UserNotFound -> R.string.auth_error_user_not_found
        AuthErrorKind.EmailInUse -> R.string.auth_error_email_in_use
        AuthErrorKind.WeakPassword -> R.string.auth_error_weak_password
        AuthErrorKind.TooManyRequests -> R.string.auth_error_too_many
        AuthErrorKind.Network -> R.string.error_network
        AuthErrorKind.MissingClientId -> R.string.auth_error_missing_client_id
        AuthErrorKind.NoPasskey -> R.string.auth_error_no_passkey
        AuthErrorKind.Unknown -> R.string.error_generic
    },
)

/** Any failure → user text. Never call with [CancellationException]. */
fun Throwable.userMessage(context: Context): String = when (this) {
    is ApiException -> userMessage(context)
    is AuthException -> userMessage(context)
    is OutOfMemoryError -> context.getString(R.string.error_too_big_for_device)
    else -> context.getString(R.string.error_generic)
}
