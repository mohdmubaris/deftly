package com.snapdeft.features.compressor

import kotlin.math.floor

/** Video bitrate maths for "Fit under N MB" (e.g. WhatsApp's 16 MB). */
object Bitrate {
    /** Container + metadata overhead we keep in reserve. */
    const val CONTAINER_OVERHEAD = 0.03
    const val MIN_VIDEO_BPS = 150_000L
    const val DEFAULT_AUDIO_BPS = 96_000L

    /**
     * Video bitrate (bits/s) so that video + audio for [durationMs] fit in [targetBytes].
     * Returns null when even [MIN_VIDEO_BPS] would not fit.
     */
    fun videoBitrateFor(targetBytes: Long, durationMs: Long, audioBps: Long = DEFAULT_AUDIO_BPS): Long? {
        require(targetBytes > 0 && durationMs > 0)
        val seconds = durationMs / 1000.0
        val usableBits = targetBytes * 8.0 * (1.0 - CONTAINER_OVERHEAD)
        val video = floor(usableBits / seconds - audioBps).toLong()
        return video.takeIf { it >= MIN_VIDEO_BPS }
    }

    /** Estimated output size in bytes for a given total bitrate and duration. */
    fun estimatedBytes(videoBps: Long, audioBps: Long, durationMs: Long): Long =
        ((videoBps + audioBps) * (durationMs / 1000.0) / 8.0 / (1.0 - CONTAINER_OVERHEAD)).toLong()

    /** Quality presets as a fraction of the source bitrate. */
    fun presetBitrate(sourceBps: Long, quality: Quality): Long = maxOf(MIN_VIDEO_BPS, (sourceBps * quality.factor).toLong())

    enum class Quality(val factor: Double) { High(0.7), Balanced(0.45), Small(0.25) }
}
