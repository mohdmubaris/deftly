package com.snapdeft.features.qr

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSuggestion
import android.os.Build
import android.provider.ContactsContract
import android.provider.Settings
import androidx.core.content.ContextCompat

/** Outcome of a Wi-Fi join attempt, for the snackbar text. */
enum class WifiJoin { SystemSheet, Suggested, CopiedPassword, Failed }

/** Intents for the result sheet's smart actions. All return false when no app can handle them. */
object QrActions {
    private fun start(context: Context, intent: Intent): Boolean = runCatching {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    }.getOrDefault(false)

    fun open(context: Context, url: String) = start(context, Intent(Intent.ACTION_VIEW, Uri.parse(url)))

    fun searchWeb(context: Context, text: String) =
        start(context, Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(text))))

    fun dial(context: Context, number: String) = start(context, Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))))

    fun email(context: Context, parts: EmailParts): Boolean {
        val i = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + parts.to)).apply {
            parts.subject?.let { putExtra(Intent.EXTRA_SUBJECT, it) }
            parts.body?.let { putExtra(Intent.EXTRA_TEXT, it) }
        }
        return start(context, i)
    }

    fun sms(context: Context, parts: SmsParts): Boolean {
        val i = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(parts.number))).apply {
            parts.body?.let { putExtra("sms_body", it) }
        }
        return start(context, i)
    }

    fun map(context: Context, geo: String) = start(context, Intent(Intent.ACTION_VIEW, Uri.parse(geo)))

    fun addContact(context: Context, c: ContactParts): Boolean {
        val i = Intent(ContactsContract.Intents.Insert.ACTION).apply {
            type = ContactsContract.RawContacts.CONTENT_TYPE
            c.name?.let { putExtra(ContactsContract.Intents.Insert.NAME, it) }
            c.phones.getOrNull(0)?.let { putExtra(ContactsContract.Intents.Insert.PHONE, it) }
            c.phones.getOrNull(1)?.let { putExtra(ContactsContract.Intents.Insert.SECONDARY_PHONE, it) }
            c.emails.getOrNull(0)?.let { putExtra(ContactsContract.Intents.Insert.EMAIL, it) }
            c.org?.let { putExtra(ContactsContract.Intents.Insert.COMPANY, it) }
        }
        return start(context, i)
    }

    fun share(context: Context, text: String) = start(
        context,
        Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null),
    )

    fun copy(context: Context, text: String, label: String = "Snapdeft") {
        ContextCompat.getSystemService(context, ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText(label, text))
    }

    /**
     * Joins a Wi-Fi network: Android 11+ shows the system "Save network?" sheet; Android 10 adds a
     * suggestion; older versions (and WEP) copy the password and open Wi-Fi settings.
     */
    fun joinWifi(context: Context, wifi: WifiPayload.Parsed): WifiJoin {
        val suggestion = if (Build.VERSION.SDK_INT >= 29 && wifi.security != WifiPayload.Security.WEP) {
            WifiNetworkSuggestion.Builder().setSsid(wifi.ssid).setIsHiddenSsid(wifi.hidden).apply {
                if (wifi.security == WifiPayload.Security.WPA && !wifi.password.isNullOrEmpty()) setWpa2Passphrase(wifi.password)
            }.build()
        } else null
        if (suggestion != null && Build.VERSION.SDK_INT >= 30) {
            val i = Intent(Settings.ACTION_WIFI_ADD_NETWORKS).putParcelableArrayListExtra(Settings.EXTRA_WIFI_NETWORK_LIST, arrayListOf(suggestion))
            if (start(context, i)) return WifiJoin.SystemSheet
        }
        if (suggestion != null && Build.VERSION.SDK_INT == 29) {
            val wm = ContextCompat.getSystemService(context.applicationContext, WifiManager::class.java)
            val status = runCatching { wm?.addNetworkSuggestions(listOf(suggestion)) }.getOrNull()
            if (status == WifiManager.STATUS_NETWORK_SUGGESTIONS_SUCCESS) return WifiJoin.Suggested
        }
        wifi.password?.let { copy(context, it, "Wi-Fi") }
        return if (start(context, Intent(Settings.ACTION_WIFI_SETTINGS))) WifiJoin.CopiedPassword else WifiJoin.Failed
    }
}
