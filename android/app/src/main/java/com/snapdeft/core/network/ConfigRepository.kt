package com.snapdeft.core.network

import com.snapdeft.core.settings.SettingsRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json

/**
 * `GET /api/v1/config`, cached for an hour in DataStore. Offline (or before the first fetch) the
 * app uses [RemoteConfig.Defaults] so every on-device tool keeps working.
 */
class ConfigRepository(
    private val api: ApiClient,
    private val settings: SettingsRepository,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; isLenient = true }
    private val _config = MutableStateFlow(RemoteConfig.Defaults)
    val config: StateFlow<RemoteConfig> = _config.asStateFlow()
    private val mutex = Mutex()
    private var loadedCache = false

    /** Loads the cache, then refreshes from the network if it's older than [MAX_AGE_MS]. */
    suspend fun refresh(force: Boolean = false) = mutex.withLock {
        val (cachedJson, fetchedAt) = settings.cachedConfig()
        if (!loadedCache) {
            loadedCache = true
            cachedJson?.let { raw ->
                runCatching { json.decodeFromString(RemoteConfig.serializer(), raw) }.getOrNull()?.let { _config.value = it }
            }
        }
        val stale = clock() - fetchedAt > MAX_AGE_MS
        if (!force && !stale) return@withLock
        runCatching { api.config() }.onSuccess { (cfg, raw) ->
            _config.value = cfg
            settings.cacheConfig(raw, clock())
        }
    }

    companion object {
        const val MAX_AGE_MS = 60 * 60 * 1000L
    }
}
