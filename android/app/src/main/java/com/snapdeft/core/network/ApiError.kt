package com.snapdeft.core.network

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * A failed API call. [code] is one of the documented codes in docs/API.md (`invalid_request`,
 * `unauthorized`, `rate_limited`, …) or a client-side one: `network_error`, `not_signed_in`,
 * `auth_not_configured`, `bad_response`, `http_<status>`.
 */
class ApiException(
    val code: String,
    override val message: String,
    val httpStatus: Int = 0,
    val retryAfterSeconds: Long? = null,
    cause: Throwable? = null,
) : Exception(message, cause) {

    /** True when the user should be nudged to sign in (again). */
    val needsSignIn: Boolean get() = code == CODE_UNAUTHORIZED || code == CODE_NOT_SIGNED_IN

    companion object {
        const val CODE_INVALID_REQUEST = "invalid_request"
        const val CODE_UNAUTHORIZED = "unauthorized"
        const val CODE_FORBIDDEN = "forbidden"
        const val CODE_TOOL_DISABLED = "tool_disabled"
        const val CODE_EMAIL_NOT_VERIFIED = "email_not_verified"
        const val CODE_NOT_FOUND = "not_found"
        const val CODE_PAYLOAD_TOO_LARGE = "payload_too_large"
        const val CODE_RATE_LIMITED = "rate_limited"
        const val CODE_PROVIDER_ERROR = "provider_error"
        const val CODE_PROVIDER_NOT_CONFIGURED = "provider_not_configured"
        const val CODE_MAINTENANCE = "maintenance"
        const val CODE_BACKEND_NOT_CONFIGURED = "backend_not_configured"

        // Client-side codes
        const val CODE_NETWORK = "network_error"
        const val CODE_NOT_SIGNED_IN = "not_signed_in"
        const val CODE_AUTH_NOT_CONFIGURED = "auth_not_configured"
        const val CODE_BAD_RESPONSE = "bad_response"
    }
}

object ApiErrorParser {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    /**
     * Parses the documented error envelope `{ "error": { "code": "…", "message": "…" } }`.
     * Falls back gracefully for HTML error pages, empty bodies and odd shapes so callers always
     * get a usable [ApiException].
     */
    fun parse(httpStatus: Int, body: String?, retryAfterHeader: String? = null): ApiException {
        val retryAfter = retryAfterHeader?.trim()?.toLongOrNull()
        val fallbackCode = defaultCodeFor(httpStatus)
        val fallbackMessage = "Request failed (HTTP $httpStatus)"
        if (body.isNullOrBlank()) {
            return ApiException(fallbackCode, fallbackMessage, httpStatus, retryAfter)
        }
        val root = runCatching { json.parseToJsonElement(body) as? JsonObject }.getOrNull()
            ?: return ApiException(fallbackCode, fallbackMessage, httpStatus, retryAfter)
        val error = runCatching { root["error"]?.jsonObject }.getOrNull()
        val code = error?.get("code")?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
            ?.takeIf { it.isNotBlank() }
            ?: fallbackCode
        val message = error?.get("message")?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
            ?.takeIf { it.isNotBlank() }
            ?: fallbackMessage
        return ApiException(code, message, httpStatus, retryAfter)
    }

    fun defaultCodeFor(httpStatus: Int): String = when (httpStatus) {
        400 -> ApiException.CODE_INVALID_REQUEST
        401 -> ApiException.CODE_UNAUTHORIZED
        403 -> ApiException.CODE_FORBIDDEN
        404 -> ApiException.CODE_NOT_FOUND
        413 -> ApiException.CODE_PAYLOAD_TOO_LARGE
        429 -> ApiException.CODE_RATE_LIMITED
        502 -> ApiException.CODE_PROVIDER_ERROR
        503 -> ApiException.CODE_PROVIDER_NOT_CONFIGURED
        else -> "http_$httpStatus"
    }
}
