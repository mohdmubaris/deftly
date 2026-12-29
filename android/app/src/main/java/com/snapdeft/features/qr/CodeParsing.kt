package com.snapdeft.features.qr

import com.google.mlkit.vision.barcode.common.Barcode

/** What a scanned or generated code contains (stored as [id] in CodeEntity.valueType). */
enum class CodeType(val id: String) {
    Url("url"), Wifi("wifi"), Contact("contact"), Email("email"), Phone("phone"), Sms("sms"), Geo("geo"), Product("product"), Text("text");

    companion object {
        fun fromId(id: String?): CodeType = entries.firstOrNull { it.id == id } ?: Text
    }
}

data class EmailParts(val to: String, val subject: String?, val body: String?)
data class SmsParts(val number: String, val body: String?)
data class ContactParts(val name: String?, val phones: List<String>, val emails: List<String>, val org: String?, val url: String?)

/** Pure text parsing of code payloads (no ML Kit types), so history entries work the same. */
object CodeParser {
    private val LINEAR_FORMATS = setOf("EAN_13", "EAN_8", "UPC_A", "UPC_E")

    fun classify(raw: String, format: String): CodeType {
        val t = raw.trim()
        val lower = t.lowercase()
        return when {
            format in LINEAR_FORMATS && Gtin.isValid(normaliseGtin(t)) -> CodeType.Product
            lower.startsWith("wifi:") -> CodeType.Wifi
            lower.startsWith("begin:vcard") || lower.startsWith("mecard:") -> CodeType.Contact
            lower.startsWith("mailto:") || lower.startsWith("matmsg:") -> CodeType.Email
            lower.startsWith("tel:") -> CodeType.Phone
            lower.startsWith("smsto:") || lower.startsWith("sms:") -> CodeType.Sms
            lower.startsWith("geo:") -> CodeType.Geo
            lower.startsWith("http://") || lower.startsWith("https://") || Regex("""^www\.\S+\.\S+$""").matches(lower) -> CodeType.Url
            Regex("""^\d{8}$|^\d{12,14}$""").matches(t) && Gtin.isValid(t) -> CodeType.Product
            else -> CodeType.Text
        }
    }

    /** UPC-E is expanded by scanners as UPC-A already; pad 12-digit UPC-A to EAN-13 is not needed. */
    fun normaliseGtin(code: String): String = code.filter(Char::isDigit)

    fun url(raw: String): String = raw.trim().let { if (it.startsWith("www.", true)) "https://$it" else it }

    fun email(raw: String): EmailParts {
        val t = raw.trim()
        if (t.startsWith("matmsg:", true)) {
            val f = fields(t.substring(7))
            return EmailParts(f["TO"].orEmpty(), f["SUB"], f["BODY"])
        }
        val rest = t.substringAfter(':')
        val to = rest.substringBefore('?')
        val q = query(rest.substringAfter('?', ""))
        return EmailParts(decode(to), q["subject"], q["body"])
    }

    fun phone(raw: String): String = raw.trim().substringAfter(':').trim()

    fun sms(raw: String): SmsParts {
        val rest = raw.trim().substringAfter(':')
        return if (raw.trim().startsWith("smsto:", true)) {
            SmsParts(rest.substringBefore(':'), rest.substringAfter(':', "").ifBlank { null })
        } else {
            SmsParts(rest.substringBefore('?'), query(rest.substringAfter('?', ""))["body"])
        }
    }

    fun contact(raw: String): ContactParts {
        val t = raw.trim()
        if (t.startsWith("mecard:", true)) {
            val f = fieldsMulti(t.substring(7))
            val name = f["N"]?.firstOrNull()?.split(',')?.reversed()?.joinToString(" ")?.trim()
            return ContactParts(name, f["TEL"].orEmpty(), f["EMAIL"].orEmpty(), f["ORG"]?.firstOrNull(), f["URL"]?.firstOrNull())
        }
        var name: String? = null
        var org: String? = null
        var url: String? = null
        val phones = mutableListOf<String>()
        val emails = mutableListOf<String>()
        t.lines().forEach { line ->
            val key = line.substringBefore(':').substringBefore(';').uppercase()
            val value = line.substringAfter(':', "").trim()
            when (key) {
                "FN" -> name = value
                "N" -> if (name == null) name = value.split(';').filter { it.isNotBlank() }.reversed().joinToString(" ")
                "TEL" -> phones += value
                "EMAIL" -> emails += value
                "ORG" -> org = value.replace(';', ' ').trim()
                "URL" -> url = value
            }
        }
        return ContactParts(name, phones, emails, org, url)
    }

    // MECARD / MATMSG style "K:v;K:v;;" with backslash escapes.
    private fun fieldsMulti(body: String): Map<String, List<String>> {
        val out = mutableMapOf<String, MutableList<String>>()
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
            if (key.isNotBlank()) out.getOrPut(key) { mutableListOf() }.add(sb.toString())
            i = j + 1
            if (i < body.length && body[i] == ';') break
        }
        return out
    }

    private fun fields(body: String): Map<String, String> = fieldsMulti(body).mapValues { it.value.first() }

    private fun query(q: String): Map<String, String> = q.split('&').mapNotNull { p ->
        if ('=' !in p) null else p.substringBefore('=').lowercase() to decode(p.substringAfter('='))
    }.toMap()

    private fun decode(s: String): String = runCatching { java.net.URLDecoder.decode(s, "UTF-8") }.getOrDefault(s)

    /** ML Kit format int → stable name stored in history. */
    fun formatName(format: Int): String = when (format) {
        Barcode.FORMAT_QR_CODE -> "QR_CODE"
        Barcode.FORMAT_EAN_13 -> "EAN_13"
        Barcode.FORMAT_EAN_8 -> "EAN_8"
        Barcode.FORMAT_UPC_A -> "UPC_A"
        Barcode.FORMAT_UPC_E -> "UPC_E"
        Barcode.FORMAT_CODE_128 -> "CODE_128"
        Barcode.FORMAT_CODE_39 -> "CODE_39"
        Barcode.FORMAT_CODE_93 -> "CODE_93"
        Barcode.FORMAT_CODABAR -> "CODABAR"
        Barcode.FORMAT_ITF -> "ITF"
        Barcode.FORMAT_DATA_MATRIX -> "DATA_MATRIX"
        Barcode.FORMAT_PDF417 -> "PDF417"
        Barcode.FORMAT_AZTEC -> "AZTEC"
        else -> "UNKNOWN"
    }

    /** Human label for a stored format name. */
    fun formatLabel(name: String): String = when (name) {
        "QR_CODE" -> "QR"
        "EAN_13" -> "EAN-13"
        "EAN_8" -> "EAN-8"
        "UPC_A" -> "UPC-A"
        "UPC_E" -> "UPC-E"
        "DATA_MATRIX" -> "Data Matrix"
        else -> name.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }
    }
}

/** Payload builders for the generator (Wi-Fi lives in [WifiPayload]). */
object QrBuild {
    private fun esc(v: String) = buildString { v.forEach { c -> if (c in "\\;,:\"") append('\\'); append(c) } }

    fun email(to: String, subject: String, body: String): String = buildString {
        append("mailto:").append(to.trim())
        val q = listOfNotNull(
            subject.takeIf { it.isNotBlank() }?.let { "subject=" + enc(it) },
            body.takeIf { it.isNotBlank() }?.let { "body=" + enc(it) },
        )
        if (q.isNotEmpty()) append('?').append(q.joinToString("&"))
    }

    fun phone(number: String) = "tel:" + number.filter { it.isDigit() || it == '+' }

    fun sms(number: String, body: String) = "SMSTO:" + number.filter { it.isDigit() || it == '+' } + ":" + body

    fun contact(name: String, phone: String, email: String, org: String): String = buildString {
        append("MECARD:N:").append(esc(name)).append(';')
        if (phone.isNotBlank()) append("TEL:").append(esc(phone)).append(';')
        if (email.isNotBlank()) append("EMAIL:").append(esc(email)).append(';')
        if (org.isNotBlank()) append("ORG:").append(esc(org)).append(';')
        append(';')
    }

    fun url(u: String): String = u.trim().let { if (it.contains("://")) it else "https://$it" }

    private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8").replace("+", "%20")
}
