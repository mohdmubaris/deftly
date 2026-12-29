package com.snapdeft.core.network

import java.io.File
import java.io.IOException
import java.util.Base64
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.serializer
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

/**
 * Supplies a Firebase ID token. Returns null when signed out; throws [ApiException] with
 * [ApiException.CODE_AUTH_NOT_CONFIGURED] when Firebase isn't set up in this build.
 */
fun interface TokenProvider {
    suspend fun idToken(forceRefresh: Boolean): String?
}

/**
 * The Snapdeft HTTP API (docs/API.md). Files are only ever uploaded by the explicit AI calls below.
 */
class ApiClient(
    baseUrl: String,
    private val tokenProvider: TokenProvider,
    private val appVersion: String,
    private val osVersion: String,
    client: OkHttpClient? = null,
) {
    private val base: HttpUrl = baseUrl.trimEnd('/').toHttpUrl()

    val http: OkHttpClient = client ?: OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(150, TimeUnit.SECONDS)
        .writeTimeout(150, TimeUnit.SECONDS)
        .callTimeout(0, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    @PublishedApi
    internal val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
        isLenient = true
        coerceInputValues = true
    }

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    // ---- Public -----------------------------------------------------------------------------

    /** Returns the parsed config plus its raw JSON (cached by [ConfigRepository]). */
    suspend fun config(): Pair<RemoteConfig, String> {
        val body = execute(get("api/v1/config"), auth = false) { it.bodyString() }
        return decode(RemoteConfig.serializer(), body) to body
    }

    // ---- Account 🔒 ---------------------------------------------------------------------------

    suspend fun me(): Me = executeJson(get("api/v1/me"), Me.serializer())

    suspend fun reminders(): BoardReminderList = executeJson(get("api/v1/reminders"), BoardReminderList.serializer())

    suspend fun deleteMe(): OkResponse = executeJson(
        request("api/v1/me").delete().build(), OkResponse.serializer(),
    )

    suspend fun registerDevice(token: String, locale: String): OkResponse = executeJson(
        post("api/v1/devices", DeviceRegistration(token, "android", locale, appVersion)),
        OkResponse.serializer(),
    )

    suspend fun unregisterDevice(token: String): OkResponse = executeJson(
        request("api/v1/devices").delete(encode(DeviceToken(token))).build(),
        OkResponse.serializer(),
    )

    // ---- Passkeys (WebAuthn via Credential Manager) --------------------------------------------

    /** Public: `{ challengeId, options }`; `options` goes to GetPublicKeyCredentialOption as JSON. */
    suspend fun passkeyLoginOptions(): PasskeyLoginOptions = execute(
        request("api/v1/passkeys/login/options").post("{}".toRequestBody(jsonMedia)).build(), auth = false,
    ) { decode(PasskeyLoginOptions.serializer(), it.bodyString()) }

    /** Public: verifies the assertion and returns a Firebase custom token. */
    suspend fun passkeyLoginVerify(challengeId: String, responseJson: String): PasskeyLoginResult {
        val body = buildJsonObject {
            put("challengeId", challengeId)
            put("response", json.parseToJsonElement(responseJson))
        }.toString().toRequestBody(jsonMedia)
        return execute(request("api/v1/passkeys/login/verify").post(body).build(), auth = false) {
            decode(PasskeyLoginResult.serializer(), it.bodyString())
        }
    }

    /** 🔒 Registration options JSON for CreatePublicKeyCredentialRequest. */
    suspend fun passkeyRegisterOptions(): String = execute(
        request("api/v1/passkeys/register/options").post("{}".toRequestBody(jsonMedia)).build(), auth = true,
    ) { it.bodyString() }

    /** 🔒 Stores the new passkey; [name] labels it (e.g. the device model). */
    suspend fun passkeyRegisterVerify(responseJson: String, name: String?): PasskeyRegistered {
        val body = buildJsonObject {
            put("response", json.parseToJsonElement(responseJson))
            if (name != null) put("name", name)
        }.toString().toRequestBody(jsonMedia)
        return executeJson(request("api/v1/passkeys/register/verify").post(body).build(), PasskeyRegistered.serializer())
    }

    suspend fun passkeys(): PasskeyList = executeJson(get("api/v1/passkeys"), PasskeyList.serializer())

    suspend fun deletePasskey(id: String): OkResponse = executeJson(
        baseRequest(base.newBuilder().addPathSegments("api/v1/passkeys").addQueryParameter("id", id).build()).delete().build(),
        OkResponse.serializer(),
    )

    // ---- AI 🔒 --------------------------------------------------------------------------------

    /**
     * Streams the answer text of `POST /api/v1/ai/pdf-chat` chunk by chunk (UTF-8 safe — multi-byte
     * Arabic characters split across network chunks are decoded correctly).
     */
    fun pdfChat(request: PdfChatRequest): Flow<String> = flow {
        val response = executeRaw(post("api/v1/ai/pdf-chat", request), auth = true)
        response.use { res ->
            val reader = res.body?.charStream() ?: throw ApiException(
                ApiException.CODE_BAD_RESPONSE, "Empty response", res.code,
            )
            val buf = CharArray(512)
            while (true) {
                currentCoroutineContext().ensureActive()
                val n = try {
                    reader.read(buf)
                } catch (e: IOException) {
                    throw ApiException(ApiException.CODE_NETWORK, e.message ?: "Connection lost", 0, cause = e)
                }
                if (n < 0) break
                if (n > 0) emit(String(buf, 0, n))
            }
        }
    }.flowOn(Dispatchers.IO)

    suspend fun ocr(imageBytes: ByteArray, mediaType: String, languages: List<String> = listOf("ar", "en")): OcrResponse =
        executeJson(
            post("api/v1/ai/ocr", OcrRequest(Base64.getEncoder().encodeToString(imageBytes), mediaType, languages)),
            OcrResponse.serializer(),
        )

    suspend fun formFill(fields: List<FormField>, profile: Map<String, String>): FormFillResponse =
        executeJson(post("api/v1/ai/form-fill", FormFillRequest(fields, profile)), FormFillResponse.serializer())

    /** Uploads an audio file (m4a/mp3/wav/webm/ogg/mp4) as multipart `audio`. */
    suspend fun transcribe(
        audio: File,
        mimeType: String = "audio/mp4",
        language: String = "auto",
        diarize: Boolean = true,
        durationSec: Int? = null,
    ): TranscribeResponse {
        val body = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("audio", audio.name, audio.asRequestBody(mimeType.toMediaType()))
            .addFormDataPart("language", language)
            .addFormDataPart("diarize", diarize.toString())
            .apply { if (durationSec != null) addFormDataPart("durationSec", durationSec.toString()) }
            .build()
        return executeJson(request("api/v1/ai/transcribe").post(body).build(), TranscribeResponse.serializer())
    }

    /** ✦ Voice → to-dos: `POST /ai/tasks {text, timeZone, now, locale}` (1 AI credit). */
    suspend fun aiTasks(text: String): AiTasksResponse =
        executeJson(post("api/v1/ai/tasks", AiTasksRequest(text, java.util.TimeZone.getDefault().id, java.time.Instant.now().toString(), Locale.getDefault().language.takeIf { it.length in 2..3 })), AiTasksResponse.serializer())

    /** 🔒 Play purchase verification: `POST /billing/google/verify {productId, purchaseToken}`. */
    suspend fun verifyGooglePurchase(productId: String, purchaseToken: String): BillingVerifyResponse =
        executeJson(post("api/v1/billing/google/verify", BillingVerifyRequest(productId, purchaseToken)), BillingVerifyResponse.serializer())

    /** Anonymous usage event (`POST /collect`); never throws and never carries the sign-in token. */
    suspend fun collect(sid: String, event: CollectEvent) {
        runCatching { execute(post("api/v1/collect", CollectRequest(sid, listOf(event), appVersion = appVersion.take(20))), auth = false) { } }
    }

    /**
     * Escape hatch for endpoints without a typed wrapper: POSTs [jsonBody] and returns the raw
     * response body. [auth] adds the Firebase bearer token.
     */
    suspend fun postRaw(path: String, jsonBody: String, auth: Boolean = true): String = execute(
        request(path.removePrefix("/")).post(jsonBody.toRequestBody(jsonMedia)).build(), auth = auth,
    ) { it.bodyString() }

    /** Multipart variant of [postRaw]. */
    suspend fun postMultipartRaw(path: String, body: MultipartBody, auth: Boolean = true): Response = withContext(Dispatchers.IO) {
        executeRaw(request(path.removePrefix("/")).post(body).build(), auth)
    }

    suspend fun summarize(request: SummarizeRequest): SummarizeResponse =
        executeJson(post("api/v1/ai/summarize", request), SummarizeResponse.serializer())

    /** Returns decoded PNG bytes of the generated background. */
    suspend fun generateBackground(request: GenerateBackgroundRequest): ByteArray {
        val res = executeJson(post("api/v1/ai/generate-background", request), GenerateBackgroundResponse.serializer())
        return runCatching { Base64.getDecoder().decode(res.image.substringAfter("base64,")) }
            .getOrElse { throw ApiException(ApiException.CODE_BAD_RESPONSE, "Couldn't read the generated image", 200, cause = it) }
    }

    /** Server-side background removal fallback. Returns transparent PNG bytes. */
    suspend fun removeBackground(image: File, mimeType: String): ByteArray {
        val body = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("image", image.name, image.asRequestBody(mimeType.toMediaType()))
            .build()
        return execute(request("api/v1/ai/remove-background").post(body).build(), auth = true) {
            it.body?.bytes() ?: ByteArray(0)
        }
    }

    // ---- Barcode ------------------------------------------------------------------------------

    /** Price check. Sends the bearer token when signed in (needed when a paid provider is used). */
    suspend fun barcodeLookup(code: String): BarcodeLookupResponse {
        val url = base.newBuilder().addPathSegments("api/v1/barcode/lookup")
            .addQueryParameter("code", code).build()
        return execute(baseRequest(url).get().build(), auth = true, authOptional = true) {
            decode(BarcodeLookupResponse.serializer(), it.bodyString())
        }
    }

    // ---- Plumbing -----------------------------------------------------------------------------

    private fun request(path: String): Request.Builder = baseRequest(base.newBuilder().addPathSegments(path).build())

    private fun baseRequest(url: HttpUrl): Request.Builder = Request.Builder()
        .url(url)
        .header("User-Agent", "Snapdeft-Android/$appVersion (Android $osVersion)")
        .header("Accept-Language", Locale.getDefault().toLanguageTag())

    private fun get(path: String): Request = request(path).get().build()

    private inline fun <reified T> post(path: String, body: T): Request =
        request(path).post(encode(body)).build()

    private inline fun <reified T> encode(body: T): RequestBody =
        json.encodeToString(serializer<T>(), body).toRequestBody(jsonMedia)

    private fun <T> decode(serializer: KSerializer<T>, body: String): T = try {
        json.decodeFromString(serializer, body)
    } catch (e: Exception) {
        throw ApiException(ApiException.CODE_BAD_RESPONSE, "Unexpected response from server", 200, cause = e)
    }

    private suspend fun <T> executeJson(request: Request, serializer: KSerializer<T>): T =
        execute(request, auth = true) { decode(serializer, it.bodyString()) }

    private suspend fun <T> execute(
        request: Request,
        auth: Boolean,
        authOptional: Boolean = false,
        read: (Response) -> T,
    ): T = withContext(Dispatchers.IO) {
        executeRaw(request, auth, authOptional).use { read(it) }
    }

    /** Sends the request, retrying once with a refreshed token on 401. Non-2xx → [ApiException]. */
    private suspend fun executeRaw(request: Request, auth: Boolean, authOptional: Boolean = false): Response {
        var response = send(request, auth, authOptional, forceRefresh = false)
        if (response.code == 401 && auth) {
            response.close()
            response = send(request, auth, authOptional, forceRefresh = true)
        }
        if (!response.isSuccessful) {
            val body = runCatching { response.body?.string() }.getOrNull()
            val retryAfter = response.header("Retry-After")
            val code = response.code
            response.close()
            throw ApiErrorParser.parse(code, body, retryAfter)
        }
        // Counted once per finished request: "summarize", "ocr", "remove-background"...
        request.url.encodedPath.substringAfter("/api/v1/ai/", "").takeIf { it.isNotEmpty() }?.let(Analytics::aiUse)
        return response
    }

    private suspend fun send(request: Request, auth: Boolean, authOptional: Boolean, forceRefresh: Boolean): Response {
        val finalRequest = if (auth) {
            val token = try {
                tokenProvider.idToken(forceRefresh)
            } catch (e: ApiException) {
                if (authOptional) null else throw e
            }
            when {
                token != null -> request.newBuilder().header("Authorization", "Bearer $token").build()
                authOptional -> request
                else -> throw ApiException(ApiException.CODE_NOT_SIGNED_IN, "Sign in to use this feature")
            }
        } else request
        return try {
            http.newCall(finalRequest).await()
        } catch (e: IOException) {
            throw ApiException(ApiException.CODE_NETWORK, e.message ?: "No connection", 0, cause = e)
        }
    }

    private fun Response.bodyString(): String = body?.string().orEmpty()
}

/** Suspends on an OkHttp call, cancelling it when the coroutine is cancelled. */
suspend fun Call.await(): Response = suspendCancellableCoroutine { cont ->
    enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) {
            if (!cont.isCancelled) cont.resumeWithException(e)
        }

        override fun onResponse(call: Call, response: Response) {
            cont.resume(response) { _, _, _ -> response.close() }
        }
    })
    cont.invokeOnCancellation { runCatching { cancel() } }
}
