package com.snapdeft.features.qr

/** Builders for QR payloads with correct escaping. */
object WifiPayload {
    enum class Security(val token: String) { WPA("WPA"), WEP("WEP"), None("nopass") }

    /** Escapes `\ ; , : "` per the ZXing / Android Wi-Fi QR spec. */
    fun escape(value: String): String = buildString {
        value.forEach { c ->
            if (c == '\\' || c == ';' || c == ',' || c == ':' || c == '"') append('\\')
            append(c)
        }
    }

    fun build(ssid: String, password: String?, security: Security, hidden: Boolean = false): String = buildString {
        append("WIFI:")
        append("T:").append(security.token).append(';')
        append("S:").append(escape(ssid)).append(';')
        if (security != Security.None && !password.isNullOrEmpty()) append("P:").append(escape(password)).append(';')
        if (hidden) append("H:true;")
        append(';')
    }

    data class Parsed(val ssid: String, val password: String?, val security: Security, val hidden: Boolean)

    /** Parses a `WIFI:` payload (handles escapes). Returns null if it isn't one. */
    fun parse(text: String): Parsed? {
        if (!text.startsWith("WIFI:", ignoreCase = true)) return null
        val fields = mutableMapOf<String, String>()
        val body = text.substring(5)
        var i = 0
        while (i < body.length) {
            val colon = body.indexOf(':', i)
            if (colon < 0) break
            val key = body.substring(i, colon).uppercase()
            val sb = StringBuilder()
            var j = colon + 1
            while (j < body.length && body[j] != ';') {
                if (body[j] == '\\' && j + 1 < body.length) { sb.append(body[j + 1]); j += 2 } else { sb.append(body[j]); j++ }
            }
            if (key.isNotEmpty()) fields[key] = sb.toString()
            i = j + 1
            if (i < body.length && body[i] == ';') break
        }
        val ssid = fields["S"] ?: return null
        val sec = when (fields["T"]?.uppercase()) {
            "WEP" -> Security.WEP
            "WPA", "WPA2", "WPA3", "SAE" -> Security.WPA
            else -> if (fields["P"].isNullOrEmpty()) Security.None else Security.WPA
        }
        return Parsed(ssid, fields["P"]?.takeIf { it.isNotEmpty() }, sec, fields["H"].equals("true", true))
    }
}

/** EAN-13 / EAN-8 / UPC-A check digits (GS1 mod-10). */
object Gtin {
    fun checkDigit(digitsWithoutCheck: String): Int {
        require(digitsWithoutCheck.all(Char::isDigit) && digitsWithoutCheck.isNotEmpty())
        var sum = 0
        // Weights 3,1,3,1… from the right-most data digit.
        digitsWithoutCheck.reversed().forEachIndexed { i, c -> sum += (c - '0') * if (i % 2 == 0) 3 else 1 }
        return (10 - sum % 10) % 10
    }

    fun isValid(code: String): Boolean {
        if (code.length !in setOf(8, 12, 13, 14) || !code.all(Char::isDigit)) return false
        return checkDigit(code.dropLast(1)) == code.last() - '0'
    }

    /** Is it a product code worth a price check? */
    fun isProduct(code: String): Boolean = isValid(code)
}
