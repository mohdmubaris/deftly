package com.snapdeft.ui.more

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.LoadingState
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.network.PasskeyInfo
import com.snapdeft.core.ui.findActivity
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.launch

/** More → Account → Passkeys: list, add (Credential Manager) and remove. */
@Composable
fun PasskeysScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    var keys by remember { mutableStateOf<List<PasskeyInfo>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<PasskeyInfo?>(null) }
    val added = stringResource(R.string.passkeys_added)
    val removed = stringResource(R.string.passkeys_removed)

    suspend fun reload() {
        keys = runCatching { AppGraph.passkeys.list() }.getOrElse { snackbar.showSnackbar(it.userMessage(context)); emptyList() }
    }
    LaunchedEffect(Unit) { reload() }

    ToolScaffold(stringResource(R.string.passkeys_title), onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(stringResource(R.string.passkeys_desc), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
            val list = keys
            when {
                list == null -> LoadingState()
                list.isEmpty() -> Text(stringResource(R.string.passkeys_empty), style = MaterialTheme.typography.bodyMedium)
                else -> SettingsGroup(null) {
                    list.forEachIndexed { i, k ->
                        if (i > 0) SettingsDivider()
                        SettingsRow(
                            k.name.ifBlank { k.id.take(8) },
                            subtitle = listOfNotNull(k.createdAt.take(10), if (k.backedUp) stringResource(R.string.passkeys_synced) else null).joinToString(" · "),
                            icon = Icons.Rounded.Key,
                            trailing = { IconButton(onClick = { removing = k }) { Icon(Icons.Rounded.Delete, stringResource(R.string.action_delete)) } },
                        )
                    }
                }
            }
            GradientButton(stringResource(R.string.passkeys_add), {
                val activity = context.findActivity() ?: return@GradientButton
                busy = true
                scope.launch {
                    runCatching { AppGraph.passkeys.register(activity) }
                        .onSuccess { snackbar.showSnackbar(added); reload() }
                        .onFailure { snackbar.showSnackbar(it.userMessage(context)) }
                    busy = false
                }
            }, Modifier.fillMaxWidth(), loading = busy)
        }
    }
    removing?.let { k ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text(stringResource(R.string.passkeys_remove_title)) },
            text = { Text(k.name) },
            confirmButton = {
                TextButton(onClick = {
                    removing = null
                    scope.launch {
                        runCatching { AppGraph.passkeys.remove(k.id) }
                            .onSuccess { snackbar.showSnackbar(removed); reload() }
                            .onFailure { snackbar.showSnackbar(it.userMessage(context)) }
                    }
                }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { removing = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}
