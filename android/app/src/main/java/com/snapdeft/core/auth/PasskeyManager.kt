package com.snapdeft.core.auth

import android.app.Activity
import android.os.Build
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.snapdeft.core.network.ApiClient
import com.snapdeft.core.network.PasskeyInfo

/**
 * Passkeys through Credential Manager against the web's WebAuthn endpoints (docs/API.md).
 * The server must list this app's origin in PASSKEY_ANDROID_ORIGINS
 * (`android:apk-key-hash:<base64url SHA-256 of the signing cert>`), and the site serves
 * `/.well-known/assetlinks.json` for `com.snapdeft`.
 */
class PasskeyManager(private val auth: AuthManager, private val api: ApiClient) {

    /** Sign in: options → system passkey sheet → verify → Firebase custom token. */
    suspend fun signIn(activity: Activity) {
        if (!auth.isConfigured) throw AuthException(AuthErrorKind.NotConfigured)
        val start = api.passkeyLoginOptions()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetPublicKeyCredentialOption(start.options.toString()))
            .build()
        val result = try {
            CredentialManager.create(activity).getCredential(activity, request)
        } catch (e: GetCredentialCancellationException) {
            throw AuthException(AuthErrorKind.Cancelled, cause = e)
        } catch (e: NoCredentialException) {
            throw AuthException(AuthErrorKind.NoPasskey, cause = e)
        }
        val credential = result.credential as? PublicKeyCredential ?: throw AuthException(AuthErrorKind.Unknown)
        val verified = api.passkeyLoginVerify(start.challengeId, credential.authenticationResponseJson)
        val token = verified.customToken ?: throw AuthException(AuthErrorKind.Unknown, "Passkey sign-in isn't available on this server")
        auth.signInWithCustomToken(token)
    }

    /** Adds a passkey to the signed-in account. Returns its display name. */
    suspend fun register(activity: Activity): String {
        val options = api.passkeyRegisterOptions()
        val response = try {
            CredentialManager.create(activity).createCredential(activity, CreatePublicKeyCredentialRequest(options))
        } catch (e: CreateCredentialCancellationException) {
            throw AuthException(AuthErrorKind.Cancelled, cause = e)
        }
        val json = (response as? CreatePublicKeyCredentialResponse)?.registrationResponseJson ?: throw AuthException(AuthErrorKind.Unknown)
        return api.passkeyRegisterVerify(json, "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}").name
    }

    suspend fun list(): List<PasskeyInfo> = api.passkeys().passkeys

    suspend fun remove(id: String) { api.deletePasskey(id) }
}
