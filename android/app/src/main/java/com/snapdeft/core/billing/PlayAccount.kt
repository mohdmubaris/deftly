package com.snapdeft.core.billing

import java.security.MessageDigest

/**
 * The account id attached to a Google Play purchase. It must equal `appAccountTokenFor(uid)` on the
 * server, which rejects purchases that belong to someone else. A test pins the shared value.
 */
fun playAccountId(uid: String): String {
    val h = MessageDigest.getInstance("SHA-256").digest("snapdeft-app-account:$uid".toByteArray())
    h[6] = ((h[6].toInt() and 0x0F) or 0x50).toByte()
    h[8] = ((h[8].toInt() and 0x3F) or 0x80).toByte()
    val x = h.take(16).joinToString("") { "%02x".format(java.util.Locale.ROOT, it.toInt() and 0xFF) }
    return listOf(x.substring(0, 8), x.substring(8, 12), x.substring(12, 16), x.substring(16, 20), x.substring(20)).joinToString("-")
}
