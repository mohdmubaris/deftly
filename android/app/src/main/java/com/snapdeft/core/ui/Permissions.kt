package com.snapdeft.core.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.StringRes
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.snapdeft.R

/** Requests a runtime permission in context: rationale first, then the system prompt, then Settings. */
class PermissionRequester internal constructor(
    private val isGranted: () -> Boolean,
    private val start: (onGranted: () -> Unit) -> Unit,
) {
    val granted: Boolean get() = isGranted()

    /** Runs [onGranted] now if granted; otherwise explains why and asks. */
    fun request(onGranted: () -> Unit) {
        if (isGranted()) onGranted() else start(onGranted)
    }
}

fun Context.findActivity(): Activity? {
    var c: Context? = this
    while (c is ContextWrapper) {
        if (c is Activity) return c
        c = c.baseContext
    }
    return null
}

fun Context.hasPermission(permission: String): Boolean =
    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

fun Context.openAppSettings() {
    startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
}

/**
 * @param permission e.g. `Manifest.permission.CAMERA`
 * @param rationaleTitle / rationaleBody shown before the system prompt (why Snapdeft needs it).
 * @param onDenied called when the user declines (so the screen can show a fallback).
 */
@Composable
fun rememberPermissionRequester(
    permission: String,
    @StringRes rationaleTitle: Int,
    @StringRes rationaleBody: Int,
    icon: ImageVector? = null,
    onDenied: () -> Unit = {},
): PermissionRequester {
    val context = LocalContext.current
    var pending by remember { mutableStateOf<(() -> Unit)?>(null) }
    var showRationale by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    val denied by rememberUpdatedState(onDenied)

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val cb = pending
        pending = null
        if (ok) {
            cb?.invoke()
        } else {
            val activity = context.findActivity()
            val permanently = activity != null && !ActivityCompat.shouldShowRequestPermissionRationale(activity, permission)
            if (permanently) showSettings = true
            denied()
        }
    }

    if (showRationale) {
        AlertDialog(
            onDismissRequest = { showRationale = false; pending = null; denied() },
            icon = icon?.let { { Icon(it, contentDescription = null) } },
            title = { Text(stringResource(rationaleTitle)) },
            text = { Text(stringResource(rationaleBody)) },
            confirmButton = {
                TextButton(onClick = { showRationale = false; launcher.launch(permission) }) {
                    Text(stringResource(R.string.action_continue))
                }
            },
            dismissButton = {
                TextButton(onClick = { showRationale = false; pending = null; denied() }) {
                    Text(stringResource(R.string.action_not_now))
                }
            },
        )
    }
    if (showSettings) {
        AlertDialog(
            onDismissRequest = { showSettings = false },
            title = { Text(stringResource(rationaleTitle)) },
            text = { Text(stringResource(R.string.permission_open_settings_body)) },
            confirmButton = {
                TextButton(onClick = { showSettings = false; context.openAppSettings() }) {
                    Text(stringResource(R.string.action_open_settings))
                }
            },
            dismissButton = {
                TextButton(onClick = { showSettings = false }) { Text(stringResource(R.string.action_cancel)) }
            },
        )
    }

    return remember(permission) {
        PermissionRequester(
            isGranted = { context.hasPermission(permission) },
            start = { cb ->
                pending = cb
                showRationale = true
            },
        )
    }
}
