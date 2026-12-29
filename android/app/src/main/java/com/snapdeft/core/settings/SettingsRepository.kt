package com.snapdeft.core.settings

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.snapdeft.core.designsystem.AccentChoice
import com.snapdeft.core.designsystem.Appearance
import com.snapdeft.core.designsystem.ColorMath
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

/** Where a finished file goes by default. */
enum class SaveLocation(val id: String) {
    /** Show the "Save to…" sheet every time (default). */
    Ask("ask"),
    /** Keep inside Snapdeft's private storage (visible in Library). */
    AppStorage("app"),
    /** Gallery for images/videos, Downloads for documents, Music for audio. */
    Shared("shared");

    companion object {
        fun fromId(id: String?): SaveLocation = entries.firstOrNull { it.id == id } ?: Ask
    }
}

/**
 * The local "My details" profile used to auto-fill PDF forms. It lives only in DataStore on this
 * device and is sent to the API only for an explicit `/ai/form-fill` call.
 */
data class UserProfile(
    val fullName: String = "",
    val email: String = "",
    val phone: String = "",
    val address: String = "",
    val city: String = "",
    val country: String = "",
    val nationality: String = "",
    val dateOfBirth: String = "",
    val company: String = "",
    val jobTitle: String = "",
) {
    /** Non-blank fields keyed exactly like the API `profile` object. */
    fun toApiMap(): Map<String, String> = buildMap {
        if (fullName.isNotBlank()) put("fullName", fullName.trim())
        if (email.isNotBlank()) put("email", email.trim())
        if (phone.isNotBlank()) put("phone", phone.trim())
        if (address.isNotBlank()) put("address", address.trim())
        if (city.isNotBlank()) put("city", city.trim())
        if (country.isNotBlank()) put("country", country.trim())
        if (nationality.isNotBlank()) put("nationality", nationality.trim())
        if (dateOfBirth.isNotBlank()) put("dateOfBirth", dateOfBirth.trim())
        if (company.isNotBlank()) put("company", company.trim())
        if (jobTitle.isNotBlank()) put("jobTitle", jobTitle.trim())
    }

    val isEmpty: Boolean get() = toApiMap().isEmpty()
}

data class AppSettings(
    val accent: AccentChoice = AccentChoice.Default,
    val appearance: Appearance = Appearance.System,
    val haptics: Boolean = true,
    val appLock: Boolean = false,
    val saveLocation: SaveLocation = SaveLocation.Ask,
    val onboardingDone: Boolean = false,
    val reduceMotion: Boolean = false,
    val taskNotifications: Boolean = true,
    val announcements: Boolean = true,
    val notificationsAsked: Boolean = false,
    val usageStats: Boolean = true,
    val profile: UserProfile = UserProfile(),
)

private val Context.settingsStore: DataStore<Preferences> by preferencesDataStore(name = "snapdeft_settings")

class SettingsRepository(private val context: Context) {

    private object Keys {
        val accent = stringPreferencesKey("accent")
        val accentCustom = stringPreferencesKey("accent_custom")
        val appearance = stringPreferencesKey("appearance")
        val haptics = booleanPreferencesKey("haptics")
        val appLock = booleanPreferencesKey("app_lock")
        val saveLocation = stringPreferencesKey("save_location")
        val onboardingDone = booleanPreferencesKey("onboarding_done")
        val reduceMotion = booleanPreferencesKey("reduce_motion")
        val taskNotifications = booleanPreferencesKey("task_notifications")
        val announcements = booleanPreferencesKey("announcements")
        val notificationsAsked = booleanPreferencesKey("notifications_asked")
        val usageStats = booleanPreferencesKey("usage_stats")
        val pFullName = stringPreferencesKey("profile_full_name")
        val pEmail = stringPreferencesKey("profile_email")
        val pPhone = stringPreferencesKey("profile_phone")
        val pAddress = stringPreferencesKey("profile_address")
        val pCity = stringPreferencesKey("profile_city")
        val pCountry = stringPreferencesKey("profile_country")
        val pNationality = stringPreferencesKey("profile_nationality")
        val pDob = stringPreferencesKey("profile_dob")
        val pCompany = stringPreferencesKey("profile_company")
        val pJobTitle = stringPreferencesKey("profile_job_title")
        val configJson = stringPreferencesKey("remote_config_json")
        val configFetchedAt = longPreferencesKey("remote_config_fetched_at")
        val registeredPushToken = stringPreferencesKey("registered_push_token")
    }

    private val store get() = context.settingsStore

    val settings: Flow<AppSettings> = store.data.map { p ->
        AppSettings(
            accent = AccentChoice.of(p[Keys.accent], p[Keys.accentCustom]),
            appearance = Appearance.fromId(p[Keys.appearance]),
            haptics = p[Keys.haptics] ?: true,
            appLock = p[Keys.appLock] ?: false,
            saveLocation = SaveLocation.fromId(p[Keys.saveLocation]),
            onboardingDone = p[Keys.onboardingDone] ?: false,
            reduceMotion = p[Keys.reduceMotion] ?: false,
            taskNotifications = p[Keys.taskNotifications] ?: true,
            announcements = p[Keys.announcements] ?: true,
            notificationsAsked = p[Keys.notificationsAsked] ?: false,
            usageStats = p[Keys.usageStats] ?: true,
            profile = UserProfile(
                fullName = p[Keys.pFullName].orEmpty(),
                email = p[Keys.pEmail].orEmpty(),
                phone = p[Keys.pPhone].orEmpty(),
                address = p[Keys.pAddress].orEmpty(),
                city = p[Keys.pCity].orEmpty(),
                country = p[Keys.pCountry].orEmpty(),
                nationality = p[Keys.pNationality].orEmpty(),
                dateOfBirth = p[Keys.pDob].orEmpty(),
                company = p[Keys.pCompany].orEmpty(),
                jobTitle = p[Keys.pJobTitle].orEmpty(),
            ),
        )
    }.distinctUntilChanged()

    suspend fun current(): AppSettings = settings.first()

    /** Selects a preset id, `custom` or `dynamic`. The custom hex is kept even when not selected. */
    suspend fun setAccent(id: String) = store.edit { it[Keys.accent] = id }

    /** Stores "Your colour" (as #RRGGBB) and selects it. */
    suspend fun setCustomAccent(hex: String) {
        val normalized = ColorMath.normalizeHex(hex) ?: return
        store.edit {
            it[Keys.accentCustom] = normalized
            it[Keys.accent] = AccentChoice.CUSTOM
        }
    }

    suspend fun setAppearance(appearance: Appearance) = store.edit { it[Keys.appearance] = appearance.id }
    suspend fun setHaptics(enabled: Boolean) = store.edit { it[Keys.haptics] = enabled }
    suspend fun setAppLock(enabled: Boolean) = store.edit { it[Keys.appLock] = enabled }
    suspend fun setSaveLocation(location: SaveLocation) = store.edit { it[Keys.saveLocation] = location.id }
    suspend fun setOnboardingDone(done: Boolean) = store.edit { it[Keys.onboardingDone] = done }
    suspend fun setReduceMotion(enabled: Boolean) = store.edit { it[Keys.reduceMotion] = enabled }
    suspend fun setTaskNotifications(enabled: Boolean) = store.edit { it[Keys.taskNotifications] = enabled }
    suspend fun setAnnouncements(enabled: Boolean) = store.edit { it[Keys.announcements] = enabled }
    suspend fun setNotificationsAsked(asked: Boolean) = store.edit { it[Keys.notificationsAsked] = asked }

    suspend fun setUsageStats(enabled: Boolean) = store.edit { it[Keys.usageStats] = enabled }

    suspend fun setProfile(profile: UserProfile) = store.edit {
        it[Keys.pFullName] = profile.fullName
        it[Keys.pEmail] = profile.email
        it[Keys.pPhone] = profile.phone
        it[Keys.pAddress] = profile.address
        it[Keys.pCity] = profile.city
        it[Keys.pCountry] = profile.country
        it[Keys.pNationality] = profile.nationality
        it[Keys.pDob] = profile.dateOfBirth
        it[Keys.pCompany] = profile.company
        it[Keys.pJobTitle] = profile.jobTitle
    }

    // --- Remote config cache -------------------------------------------------------------

    suspend fun cachedConfig(): Pair<String?, Long> {
        val p = store.data.first()
        return p[Keys.configJson] to (p[Keys.configFetchedAt] ?: 0L)
    }

    suspend fun cacheConfig(json: String, fetchedAt: Long) = store.edit {
        it[Keys.configJson] = json
        it[Keys.configFetchedAt] = fetchedAt
    }

    // --- Push registration bookkeeping ---------------------------------------------------

    suspend fun registeredPushToken(): String? = store.data.first()[Keys.registeredPushToken]
    suspend fun setRegisteredPushToken(token: String?) = store.edit {
        if (token == null) it.remove(Keys.registeredPushToken) else it[Keys.registeredPushToken] = token
    }

    // --- Smart presets remembered per tool ------------------------------------------------

    /** Read a remembered per-tool preference, e.g. `toolPref("compressor", "preset")`. */
    fun toolPref(tool: String, key: String): Flow<String?> =
        store.data.map { it[stringPreferencesKey("tool_${tool}_$key")] }.distinctUntilChanged()

    suspend fun toolPrefNow(tool: String, key: String): String? = toolPref(tool, key).first()

    suspend fun setToolPref(tool: String, key: String, value: String?) = store.edit {
        val k = stringPreferencesKey("tool_${tool}_$key")
        if (value == null) it.remove(k) else it[k] = value
    }

    /** Wipes account-linked local state after sign-out / account deletion (files stay). */
    suspend fun clearAccountState() = store.edit { it.remove(Keys.registeredPushToken) }

    /** "Delete all data on this device": everything except having seen onboarding. */
    suspend fun clearAll() = store.edit {
        it.clear()
        it[Keys.onboardingDone] = true
    }
}
