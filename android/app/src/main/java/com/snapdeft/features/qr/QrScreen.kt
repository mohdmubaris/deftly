package com.snapdeft.features.qr

import android.Manifest
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.FlashOff
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.TextFields
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.data.CodeEntity
import com.snapdeft.core.designsystem.CardShape
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LoadingState
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.ScanBeam
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.network.BarcodeLookupResponse
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.FileSaver
import com.snapdeft.core.ui.MediaKind
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.hasPermission
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberMediaPicker
import com.snapdeft.core.ui.rememberPermissionRequester
import com.snapdeft.features.scanner.showAiFailure
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.FileOutputStream
import java.text.DateFormat
import java.text.NumberFormat
import java.util.Currency
import java.util.Date

private enum class QrTab(val label: Int) { Scan(R.string.qr_tab_scan), Create(R.string.qr_tab_create), History(R.string.qr_tab_history) }

private fun CodeType.icon(): ImageVector = when (this) {
    CodeType.Url -> Icons.Rounded.Link
    CodeType.Wifi -> Icons.Rounded.Wifi
    CodeType.Contact -> Icons.Rounded.Contacts
    CodeType.Email -> Icons.Rounded.Email
    CodeType.Phone -> Icons.Rounded.Phone
    CodeType.Sms -> Icons.Rounded.Sms
    CodeType.Geo -> Icons.Rounded.LocationOn
    CodeType.Product -> Icons.Rounded.Sell
    CodeType.Text -> Icons.Rounded.TextFields
}

private fun CodeType.label(): Int = when (this) {
    CodeType.Url -> R.string.qr_type_url
    CodeType.Wifi -> R.string.qr_type_wifi
    CodeType.Contact -> R.string.qr_type_contact
    CodeType.Email -> R.string.qr_type_email
    CodeType.Phone -> R.string.qr_type_phone
    CodeType.Sms -> R.string.qr_type_sms
    CodeType.Geo -> R.string.qr_type_geo
    CodeType.Product -> R.string.qr_type_product
    CodeType.Text -> R.string.qr_type_text
}

/** One readable line for lists and the sheet title (never shows a Wi-Fi password). */
private fun CodeEntity.headline(): String = when (CodeType.fromId(valueType)) {
    CodeType.Wifi -> WifiPayload.parse(content)?.ssid ?: content
    CodeType.Contact -> CodeParser.contact(content).let { it.name ?: it.phones.firstOrNull() ?: content }
    CodeType.Email -> CodeParser.email(content).to
    CodeType.Phone -> CodeParser.phone(content)
    CodeType.Sms -> CodeParser.sms(content).number
    else -> content
}

private fun FoundCode.toEntity() = CodeEntity(content = raw, format = format, valueType = CodeParser.classify(raw, format).id)

/**
 * QR & barcode: live camera scanning, codes in photos, a QR generator and a searchable history.
 * Everything runs on the device; only "Check price" asks the server (with the number, no image).
 */
@Composable
fun QrScreen(action: String?, onBack: () -> Unit) {
    val context = LocalContext.current
    val haptics = LocalHaptics.current
    val snackbar = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable {
        mutableStateOf(
            when (ToolActions.name(action)) {
                ToolActions.GENERATE -> QrTab.Create
                ToolActions.CODE -> QrTab.History
                else -> QrTab.Scan
            },
        )
    }
    var openId by rememberSaveable { mutableStateOf<Long?>(null) }
    var reading by remember { mutableStateOf(false) }
    val codes by AppGraph.library.codes.collectAsState(initial = emptyList())
    val noCodes = stringResource(R.string.qr_none_in_image)
    val cantRead = stringResource(R.string.error_cant_read_file)

    fun readImages(uris: List<Uri>) {
        scope.launch {
            reading = true
            try {
                val found = uris.take(30).flatMap { Barcodes.fromImage(context, it) }.distinct()
                if (found.isEmpty()) {
                    snackbar.showSnackbar(noCodes)
                } else {
                    haptics.success()
                    val ids = found.map { AppGraph.library.addCode(it.toEntity()) }
                    if (ids.size == 1) openId = ids.first() else tab = QrTab.History
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                snackbar.showSnackbar(cantRead)
            } finally {
                reading = false
            }
        }
    }

    val imagePicker = rememberMediaPicker(MediaKind.Images, multiple = true) { readImages(it) }
    LaunchedEffect(Unit) {
        val handed = AppGraph.inbox.takeFiles(ToolId.Qr)
        if (handed.isNotEmpty()) readImages(handed)
        if (ToolActions.name(action) == ToolActions.CODE) openId = ToolActions.argument(action)?.toLongOrNull()
    }

    ToolScaffold(
        title = stringResource(R.string.tool_qr),
        onBack = onBack,
        actions = {
            IconButton(onClick = { imagePicker.pick() }) { Icon(Icons.Rounded.Image, stringResource(R.string.qr_from_photo)) }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(Modifier.padding(horizontal = 20.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QrTab.entries.forEach { t ->
                    FilterChip(selected = tab == t, onClick = { haptics.tick(); tab = t }, label = { Text(stringResource(t.label)) })
                }
            }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (tab) {
                    QrTab.Scan -> ScanTab(
                        paused = openId != null || reading,
                        onFound = { found ->
                            if (openId == null) scope.launch {
                                haptics.capture()
                                // Pointing at the same code again re-opens it instead of filling the history.
                                val known = codes.firstOrNull { !it.generated && it.content == found.raw }
                                openId = known?.id ?: AppGraph.library.addCode(found.toEntity())
                            }
                        },
                        onPhoto = { imagePicker.pick() },
                    )
                    QrTab.Create -> CreateTab()
                    QrTab.History -> HistoryTab(codes) { openId = it.id }
                }
                if (reading) Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background.copy(alpha = 0.85f)), contentAlignment = Alignment.Center) {
                    LoadingState(stringResource(R.string.qr_reading_photo))
                }
            }
        }
    }

    codes.firstOrNull { it.id == openId }?.let { code -> CodeSheet(code) { openId = null } }
}

// ---------------------------------------------------------------- Scan

@Composable
private fun ScanTab(paused: Boolean, onFound: (FoundCode) -> Unit, onPhoto: () -> Unit) {
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(context.hasPermission(Manifest.permission.CAMERA)) }
    var torch by remember { mutableStateOf(false) }
    val camera = rememberPermissionRequester(
        Manifest.permission.CAMERA, R.string.permission_camera_title, R.string.permission_camera_body, Icons.Rounded.CameraAlt,
    )
    if (!allowed) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            EmptyState(Icons.Rounded.QrCode2, stringResource(R.string.qr_empty_title), stringResource(R.string.qr_empty_body))
            GradientButton(stringResource(R.string.qr_open_camera), { camera.request { allowed = true } }, Modifier.fillMaxWidth(), icon = Icons.Rounded.CameraAlt)
            OutlineButton(stringResource(R.string.qr_from_photo), onPhoto, Modifier.fillMaxWidth(), icon = Icons.Rounded.Image)
        }
        return
    }
    Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth().clip(CardShape).background(Color.Black)) {
            BarcodeCamera(paused = paused, torch = torch, onFound = onFound, modifier = Modifier.fillMaxSize())
            Box(Modifier.align(Alignment.Center).fillMaxWidth(0.7f).aspectRatio(1f).border(2.dp, Color.White, CardShape).clip(CardShape)) {
                if (!paused) ScanBeam(Modifier.fillMaxSize())
            }
            IconButton(
                onClick = { torch = !torch },
                modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp).size(48.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.55f)),
            ) {
                Icon(
                    if (torch) Icons.Rounded.FlashOn else Icons.Rounded.FlashOff,
                    stringResource(if (torch) R.string.qr_torch_off else R.string.qr_torch_on),
                    tint = Color.White,
                )
            }
        }
        Text(stringResource(R.string.qr_scan_hint), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
    }
}

// ---------------------------------------------------------------- Create

private val creatable = listOf(CodeType.Url, CodeType.Text, CodeType.Wifi, CodeType.Contact, CodeType.Email, CodeType.Phone, CodeType.Sms)

/** Dark ink colours only, so every generated code stays readable by scanners. */
private val inks = listOf(0xFF1C1A17, 0xFF8E1526, 0xFF1D3F9E, 0xFF0B5A52, 0xFF4B2694, 0xFF7A3206)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CreateTab() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val saver = rememberFileSaver(ToolId.Qr)
    var type by rememberSaveable { mutableStateOf(CodeType.Url) }
    var a by rememberSaveable { mutableStateOf("") }
    var b by rememberSaveable { mutableStateOf("") }
    var c by rememberSaveable { mutableStateOf("") }
    var d by rememberSaveable { mutableStateOf("") }
    var hidden by rememberSaveable { mutableStateOf(false) }
    var security by rememberSaveable { mutableStateOf(WifiPayload.Security.WPA) }
    var ink by rememberSaveable { mutableIntStateOf(0) }

    val payload = if (a.isBlank()) "" else when (type) {
        CodeType.Url -> QrBuild.url(a)
        CodeType.Wifi -> WifiPayload.build(a, b, security, hidden)
        CodeType.Contact -> QrBuild.contact(a, b, c, d)
        CodeType.Email -> QrBuild.email(a, b, c)
        CodeType.Phone -> QrBuild.phone(a)
        CodeType.Sms -> QrBuild.sms(a, b)
        else -> a
    }
    val bitmap by produceState<Bitmap?>(null, payload, ink) {
        delay(120)
        value = if (payload.isEmpty()) null else withContext(Dispatchers.Default) {
            runCatching { QrRender.bitmap(payload, 640, inks[ink].toInt()) }.getOrNull()
        }
    }

    fun export(share: Boolean) {
        scope.launch {
            val item = qrFile(context, payload, inks[ink].toInt()) ?: return@launch
            AppGraph.library.addCode(CodeEntity(content = payload, format = "QR_CODE", valueType = type.id, generated = true))
            if (share) saver.share(listOf(item)) else saver.save(item)
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 20.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            creatable.forEach { t ->
                FilterChip(
                    selected = type == t,
                    onClick = { type = t; a = ""; b = ""; c = ""; d = "" },
                    label = { Text(stringResource(t.label())) },
                    leadingIcon = { Icon(t.icon(), null, Modifier.size(18.dp)) },
                )
            }
        }
        when (type) {
            CodeType.Url -> Field(a, { a = it }, R.string.qr_field_url, KeyboardType.Uri)
            CodeType.Wifi -> {
                Field(a, { a = it }, R.string.qr_field_ssid)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WifiPayload.Security.entries.forEach { s ->
                        FilterChip(security == s, { security = s }, { Text(if (s == WifiPayload.Security.None) stringResource(R.string.qr_wifi_open) else s.name) })
                    }
                }
                if (security != WifiPayload.Security.None) Field(b, { b = it }, R.string.qr_field_password)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.qr_wifi_hidden), Modifier.weight(1f))
                    Switch(hidden, { hidden = it })
                }
            }
            CodeType.Contact -> {
                Field(a, { a = it }, R.string.qr_field_name)
                Field(b, { b = it }, R.string.qr_type_phone, KeyboardType.Phone)
                Field(c, { c = it }, R.string.qr_type_email, KeyboardType.Email)
                Field(d, { d = it }, R.string.qr_field_company)
            }
            CodeType.Email -> {
                Field(a, { a = it }, R.string.qr_type_email, KeyboardType.Email)
                Field(b, { b = it }, R.string.qr_field_subject)
                Field(c, { c = it }, R.string.qr_field_message, lines = 3)
            }
            CodeType.Phone -> Field(a, { a = it }, R.string.qr_type_phone, KeyboardType.Phone)
            CodeType.Sms -> {
                Field(a, { a = it }, R.string.qr_type_phone, KeyboardType.Phone)
                Field(b, { b = it }, R.string.qr_field_message, lines = 3)
            }
            else -> Field(a, { a = it }, R.string.qr_type_text, lines = 4)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            inks.forEachIndexed { i, value ->
                val name = stringResource(R.string.qr_colour_n, i + 1)
                Box(
                    Modifier.size(44.dp).semantics { contentDescription = name }.clip(CircleShape)
                        .border(if (ink == i) 2.dp else 0.dp, if (ink == i) Snapdeft.colors.accent else Color.Transparent, CircleShape)
                        .clickable { ink = i }.padding(6.dp).clip(CircleShape).background(Color(value)),
                )
            }
        }
        Box(
            Modifier.align(Alignment.CenterHorizontally).fillMaxWidth(0.75f).aspectRatio(1f).clip(CardShape).background(Color.White).border(1.dp, Snapdeft.colors.line, CardShape),
            contentAlignment = Alignment.Center,
        ) {
            val shown = bitmap
            when {
                shown != null -> Image(shown.asImageBitmap(), stringResource(R.string.qr_preview), Modifier.fillMaxSize().padding(12.dp))
                payload.isEmpty() -> Icon(Icons.Rounded.QrCode2, null, Modifier.size(72.dp), tint = Color(0xFFCFC9BF))
            }
        }
        if (payload.length > MAX_QR_CHARS) InfoBanner(stringResource(R.string.qr_too_long))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            GradientButton(stringResource(R.string.action_save), { export(false) }, Modifier.weight(1f), enabled = bitmap != null, height = 48.dp)
            OutlineButton(stringResource(R.string.action_share), { export(true) }, Modifier.weight(1f), enabled = bitmap != null)
        }
    }
}

private const val MAX_QR_CHARS = 2000

private suspend fun qrFile(context: Context, payload: String, ink: Int = 0xFF1C1A17.toInt()): SaveItem? = withContext(Dispatchers.IO) {
    runCatching {
        val file = AppGraph.files.newWorkFile("qr", "png")
        val bmp = QrRender.bitmap(payload, 1024, ink)
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        SaveItem(file, AppGraph.files.suggestedName(context.getString(R.string.qr_file_prefix), "png"), "image/png")
    }.getOrNull()
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, label: Int, keyboard: KeyboardType = KeyboardType.Text, lines: Int = 1) {
    OutlinedTextField(
        value, onChange, Modifier.fillMaxWidth(), label = { Text(stringResource(label)) },
        singleLine = lines == 1, minLines = lines, keyboardOptions = KeyboardOptions(keyboardType = keyboard), shape = RoundedCornerShape(12.dp),
    )
}

// ---------------------------------------------------------------- History

@Composable
private fun HistoryTab(codes: List<CodeEntity>, onOpen: (CodeEntity) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    var starred by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    if (codes.isEmpty()) {
        EmptyState(Icons.Rounded.History, stringResource(R.string.qr_history_empty_title), stringResource(R.string.qr_history_empty_body))
        return
    }
    val shown = codes.filter { c ->
        (!starred || c.favourite) && (query.isBlank() || c.content.contains(query, true) || c.note.orEmpty().contains(query, true))
    }
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Field(query, { query = it }, R.string.action_search)
            FilterChip(starred, { starred = !starred }, { Text(stringResource(R.string.qr_starred)) }, leadingIcon = { Icon(Icons.Rounded.Star, null, Modifier.size(18.dp)) })
        }
        if (shown.isEmpty()) item { Text(stringResource(R.string.qr_no_matches), color = Snapdeft.colors.ink2, modifier = Modifier.padding(vertical = 24.dp)) }
        items(shown, key = { it.id }) { code ->
            val type = CodeType.fromId(code.valueType)
            SnapdeftCard(Modifier.fillMaxWidth().animateItem(), onClick = { onOpen(code) }) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    IconTile(type.icon(), size = 40.dp)
                    Column(Modifier.weight(1f)) {
                        Text(code.headline(), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            listOfNotNull(
                                stringResource(type.label()),
                                if (code.generated) stringResource(R.string.qr_created) else CodeParser.formatLabel(code.format),
                                DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(code.createdAt)),
                            ).joinToString(" · "),
                            style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                    IconButton(onClick = { scope.launch { AppGraph.library.setCodeFavourite(code.id, !code.favourite) } }) {
                        Icon(if (code.favourite) Icons.Rounded.Star else Icons.Rounded.StarBorder, stringResource(R.string.qr_starred), tint = if (code.favourite) Snapdeft.colors.accent else Snapdeft.colors.ink2)
                    }
                }
            }
        }
        item { Box(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) }
    }
}

// ---------------------------------------------------------------- Result sheet

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CodeSheet(code: CodeEntity, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val nav = LocalAppNavigator.current
    val snackbar = LocalSnackbarHostState.current
    val saver: FileSaver = rememberFileSaver(ToolId.Qr)
    val gate = rememberAiGate()
    val type = CodeType.fromId(code.valueType)
    var note by remember(code.id) { mutableStateOf(code.note.orEmpty()) }
    var lookup by remember(code.id) { mutableStateOf<BarcodeLookupResponse?>(null) }
    var loading by remember(code.id) { mutableStateOf(false) }
    val copied = stringResource(R.string.action_copied)
    val noApp = stringResource(R.string.error_no_app_to_open)
    val wifiCopied = stringResource(R.string.qr_wifi_copied)

    fun act(ok: Boolean) { if (!ok) scope.launch { snackbar.showSnackbar(noApp) } }

    ModalBottomSheet(
        onDismissRequest = {
            if (note != code.note.orEmpty()) AppGraph.appScope.launch { AppGraph.library.setCodeNote(code.id, note) }
            onClose()
        },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    ) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconTile(type.icon())
                Column(Modifier.weight(1f)) {
                    Text(stringResource(type.label()), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    Text(code.headline(), style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            SelectionContainer {
                Text(code.content, style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2, maxLines = 8, overflow = TextOverflow.Ellipsis)
            }
            if (type == CodeType.Url) InfoBanner(stringResource(R.string.qr_link_caution, Uri.parse(CodeParser.url(code.content)).host.orEmpty()))

            val primary: Pair<Int, () -> Unit>? = when (type) {
                CodeType.Url -> R.string.qr_open_link to { act(QrActions.open(context, CodeParser.url(code.content))) }
                CodeType.Wifi -> R.string.qr_join_wifi to {
                    when (WifiPayload.parse(code.content)?.let { QrActions.joinWifi(context, it) }) {
                        WifiJoin.CopiedPassword -> scope.launch { snackbar.showSnackbar(wifiCopied) }
                        WifiJoin.Failed, null -> act(false)
                        else -> Unit
                    }
                }
                CodeType.Contact -> R.string.qr_add_contact to { act(QrActions.addContact(context, CodeParser.contact(code.content))) }
                CodeType.Email -> R.string.qr_write_email to { act(QrActions.email(context, CodeParser.email(code.content))) }
                CodeType.Phone -> R.string.qr_call to { act(QrActions.dial(context, CodeParser.phone(code.content))) }
                CodeType.Sms -> R.string.qr_write_sms to { act(QrActions.sms(context, CodeParser.sms(code.content))) }
                CodeType.Geo -> R.string.qr_open_map to { act(QrActions.map(context, code.content)) }
                CodeType.Product -> R.string.qr_check_price to {
                    gate.run(AiFeature.PriceCheck) {
                        scope.launch {
                            loading = true
                            try {
                                lookup = AppGraph.api.barcodeLookup(CodeParser.normaliseGtin(code.content))
                            } catch (e: Throwable) {
                                snackbar.showAiFailure(e, context, nav)
                            } finally {
                                loading = false
                            }
                        }
                    }
                }
                CodeType.Text -> R.string.qr_search_web to { act(QrActions.searchWeb(context, code.content)) }
            }
            primary?.let { (label, run) -> GradientButton(stringResource(label), run, Modifier.fillMaxWidth(), loading = loading, height = 48.dp) }
            lookup?.let { PriceResult(it) { url -> act(QrActions.open(context, url)) } }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlineButton(stringResource(R.string.action_copy), { QrActions.copy(context, code.content); scope.launch { snackbar.showSnackbar(copied) } }, Modifier.weight(1f))
                OutlineButton(stringResource(R.string.action_share), { act(QrActions.share(context, code.content)) }, Modifier.weight(1f))
            }
            if (code.content.length <= MAX_QR_CHARS) {
                TextButton(onClick = { scope.launch { qrFile(context, code.content)?.let { saver.save(it) } } }) { Text(stringResource(R.string.qr_save_image)) }
            }
            Field(note, { note = it }, R.string.qr_note)
            TextButton(onClick = { AppGraph.appScope.launch { AppGraph.library.deleteCode(code.id) }; onClose() }) {
                Icon(Icons.Rounded.Delete, null, Modifier.size(18.dp), tint = Snapdeft.colors.danger)
                Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger, modifier = Modifier.padding(start = 8.dp))
            }
        }
    }
}

@Composable
private fun PriceResult(result: BarcodeLookupResponse, onOpen: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        result.product?.name?.let { Text(listOfNotNull(result.product.brand, it).joinToString(" · "), style = MaterialTheme.typography.titleSmall) }
        if (result.offers.isEmpty()) Text(stringResource(R.string.qr_no_prices), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
        result.offers.take(8).forEach { offer ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, Snapdeft.colors.line, RoundedCornerShape(12.dp))
                    .clickable(enabled = isWeb(offer.url)) { offer.url?.let(onOpen) }.padding(12.dp),
            ) {
                Text(offer.store, Modifier.weight(1f))
                offer.price?.let { Text(money(it, offer.currency), style = MaterialTheme.typography.titleSmall) }
            }
        }
        result.searchLinks.filter { isWeb(it.url) }.forEach { link -> TextButton(onClick = { onOpen(link.url) }) { Text(link.store) } }
    }
}

/** Offers come from third parties: only ever open web pages from them. */
private fun isWeb(url: String?): Boolean = url != null && (url.startsWith("https://") || url.startsWith("http://"))

private fun money(value: Double, currency: String?): String = runCatching {
    NumberFormat.getCurrencyInstance().apply { this.currency = Currency.getInstance(currency) }.format(value)
}.getOrDefault(listOfNotNull(currency, NumberFormat.getInstance().format(value)).joinToString(" "))
