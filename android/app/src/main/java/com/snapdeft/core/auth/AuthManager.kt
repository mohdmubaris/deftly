package com.snapdeft.core.auth

import android.app.Activity
import android.content.Context
import com.snapdeft.BuildConfig
import com.snapdeft.core.network.ApiException
import com.snapdeft.core.network.TokenProvider
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await

data class AuthUser(
    val uid: String,
    val email: String?,
    val displayName: String?,
    val photoUrl: String?,
    val emailVerified: Boolean,
    val providers: List<String>,
) {
    val usesPassword: Boolean get() = "password" in providers
    val firstName: String? get() = displayName?.trim()?.split(" ")?.firstOrNull()?.takeIf { it.isNotBlank() }
}

sealed interface AuthState {
    /** No google-services.json in this build — sign-in isn't available, tools still work. */
    data object NotConfigured : AuthState
    data object SignedOut : AuthState
    data class SignedIn(val user: AuthUser) : AuthState
}

/** User-facing auth failure categories (mapped to localized strings in the UI). */
enum class AuthErrorKind {
    NotConfigured, Cancelled, NoGoogleAccount, InvalidCredentials, UserNotFound, EmailInUse,
    WeakPassword, TooManyRequests, Network, MissingClientId, NoPasskey, Unknown,
}

class AuthException(val kind: AuthErrorKind, message: String? = null, cause: Throwable? = null) :
    Exception(message ?: kind.name, cause)

/**
 * Optional Firebase Auth. Every call is guarded: when Firebase isn't configured the state is
 * [AuthState.NotConfigured] and actions throw [AuthErrorKind.NotConfigured].
 */
class AuthManager(private val context: Context) : TokenProvider {

    val isConfigured: Boolean
        get() = FirebaseApp.getApps(context).isNotEmpty()

    private val _state = MutableStateFlow<AuthState>(AuthState.NotConfigured)
    val state: StateFlow<AuthState> = _state.asStateFlow()

    private val auth: FirebaseAuth?
        get() = if (isConfigured) FirebaseAuth.getInstance() else null

    init {
        val a = auth
        if (a == null) {
            _state.value = AuthState.NotConfigured
        } else {
            _state.value = a.currentUser.toState()
            a.addAuthStateListener { fa -> _state.value = fa.currentUser.toState() }
            a.addIdTokenListener(FirebaseAuth.IdTokenListener { fa -> _state.value = fa.currentUser.toState() })
        }
    }

    val currentUser: AuthUser? get() = (state.value as? AuthState.SignedIn)?.user

    private fun FirebaseUser?.toState(): AuthState =
        if (this == null) AuthState.SignedOut else AuthState.SignedIn(toAuthUser())

    private fun FirebaseUser.toAuthUser() = AuthUser(
        uid = uid,
        email = email,
        displayName = displayName,
        photoUrl = photoUrl?.toString(),
        emailVerified = isEmailVerified,
        providers = providerData.map { it.providerId }.filter { it != "firebase" },
    )

    private fun requireAuth(): FirebaseAuth = auth ?: throw AuthException(AuthErrorKind.NotConfigured)

    // ---- TokenProvider -------------------------------------------------------------------------

    override suspend fun idToken(forceRefresh: Boolean): String? {
        val a = auth ?: throw ApiException(ApiException.CODE_AUTH_NOT_CONFIGURED, "Sign-in isn't configured yet")
        val user = a.currentUser ?: return null
        return try {
            user.getIdToken(forceRefresh).await().token
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is FirebaseNetworkException) {
                throw ApiException(ApiException.CODE_NETWORK, "No connection", cause = e)
            }
            throw ApiException(ApiException.CODE_UNAUTHORIZED, e.message ?: "Session expired", 401, cause = e)
        }
    }

    // ---- Google (Credential Manager) -----------------------------------------------------------

    /** Web OAuth client id: BuildConfig override, else the one google-services generates. */
    fun googleWebClientId(): String? {
        BuildConfig.GOOGLE_WEB_CLIENT_ID.takeIf { it.isNotBlank() }?.let { return it }
        @Suppress("DiscouragedApi")
        val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        return if (resId != 0) context.getString(resId).takeIf { it.isNotBlank() } else null
    }

    suspend fun signInWithGoogle(activity: Activity) {
        val a = requireAuth()
        val clientId = googleWebClientId() ?: throw AuthException(AuthErrorKind.MissingClientId)
        val option = GetSignInWithGoogleOption.Builder(clientId).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val credential = try {
            CredentialManager.create(activity).getCredential(activity, request).credential
        } catch (e: GetCredentialCancellationException) {
            throw AuthException(AuthErrorKind.Cancelled, cause = e)
        } catch (e: NoCredentialException) {
            throw AuthException(AuthErrorKind.NoGoogleAccount, cause = e)
        } catch (e: GetCredentialException) {
            throw AuthException(AuthErrorKind.Unknown, e.message, e)
        }
        if (credential !is CustomCredential ||
            credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) throw AuthException(AuthErrorKind.Unknown, "Unexpected credential type")
        val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
        runFirebase { a.signInWithCredential(GoogleAuthProvider.getCredential(idToken, null)).await() }
    }

    // ---- Apple (Firebase OAuth web flow) -------------------------------------------------------

    suspend fun signInWithApple(activity: Activity) {
        val a = requireAuth()
        val provider = OAuthProvider.newBuilder("apple.com")
            .setScopes(listOf("email", "name"))
            .addCustomParameter("locale", java.util.Locale.getDefault().language)
            .build()
        runFirebase {
            val pending = a.pendingAuthResult
            if (pending != null) pending.await() else a.startActivityForSignInWithProvider(activity, provider).await()
        }
    }

    // ---- Email / password ----------------------------------------------------------------------

    /** Signs in with a server-minted Firebase custom token (passkey login). */
    suspend fun signInWithCustomToken(token: String) {
        val a = requireAuth()
        runFirebase { a.signInWithCustomToken(token).await() }
    }

    suspend fun signInWithEmail(email: String, password: String) {
        val a = requireAuth()
        runFirebase { a.signInWithEmailAndPassword(email.trim(), password).await() }
    }

    suspend fun signUpWithEmail(email: String, password: String, name: String?) {
        val a = requireAuth()
        runFirebase {
            val result = a.createUserWithEmailAndPassword(email.trim(), password).await()
            val user = result.user
            if (user != null) {
                if (!name.isNullOrBlank()) {
                    user.updateProfile(
                        com.google.firebase.auth.UserProfileChangeRequest.Builder().setDisplayName(name.trim()).build(),
                    ).await()
                }
                user.sendEmailVerification().await()
                user.reload().await()
                _state.value = a.currentUser.toState()
            }
        }
    }

    suspend fun sendPasswordReset(email: String) {
        val a = requireAuth()
        runFirebase { a.sendPasswordResetEmail(email.trim()).await() }
    }

    suspend fun sendVerificationEmail() {
        val user = requireAuth().currentUser ?: return
        runFirebase { user.sendEmailVerification().await() }
    }

    /** Email accounts: re-authenticates with the current password, then sets a new one. */
    suspend fun changePassword(currentPassword: String, newPassword: String) {
        val user = requireAuth().currentUser ?: throw AuthException(AuthErrorKind.UserNotFound)
        val email = user.email ?: throw AuthException(AuthErrorKind.UserNotFound)
        runFirebase {
            user.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(email, currentPassword)).await()
            user.updatePassword(newPassword).await()
        }
    }

    /** Reloads the user (e.g. after they tapped the verification link). */
    suspend fun reload() {
        val a = auth ?: return
        val user = a.currentUser ?: return
        runCatching { user.reload().await() }
        _state.value = a.currentUser.toState()
    }

    suspend fun signOut() {
        auth?.signOut()
        runCatching { CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest()) }
        _state.value = if (isConfigured) AuthState.SignedOut else AuthState.NotConfigured
    }

    private suspend fun <T> runFirebase(block: suspend () -> T): T = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: AuthException) {
        throw e
    } catch (e: FirebaseAuthWeakPasswordException) {
        throw AuthException(AuthErrorKind.WeakPassword, e.reason, e)
    } catch (e: FirebaseAuthUserCollisionException) {
        throw AuthException(AuthErrorKind.EmailInUse, e.message, e)
    } catch (e: FirebaseAuthInvalidUserException) {
        throw AuthException(AuthErrorKind.UserNotFound, e.message, e)
    } catch (e: FirebaseAuthInvalidCredentialsException) {
        throw AuthException(AuthErrorKind.InvalidCredentials, e.message, e)
    } catch (e: FirebaseTooManyRequestsException) {
        throw AuthException(AuthErrorKind.TooManyRequests, e.message, e)
    } catch (e: FirebaseNetworkException) {
        throw AuthException(AuthErrorKind.Network, e.message, e)
    } catch (e: Exception) {
        val cancelled = e.message?.contains("cancel", ignoreCase = true) == true
        throw AuthException(if (cancelled) AuthErrorKind.Cancelled else AuthErrorKind.Unknown, e.message, e)
    }
}
