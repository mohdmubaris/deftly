package com.snapdeft.features.scanner

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LoadingState
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.network.ChatMessage
import com.snapdeft.core.network.PdfChatRequest
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.io.File

/**
 * ✦ Chat with this PDF: text is extracted per page with `[Page N]` markers (OCR on the device when
 * the PDF has no text layer) and sent with the conversation to `/ai/pdf-chat`, which streams back.
 */
@Composable
fun PdfChatScreen(file: File, name: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val nav = LocalAppNavigator.current
    val ai = rememberAiGate()
    val config by AppGraph.config.config.collectAsState()
    var documentText by remember { mutableStateOf<String?>(null) }
    var progress by remember { mutableStateOf<String?>(null) }
    val messages = remember { mutableStateListOf<ChatMessage>() }
    var input by remember { mutableStateOf("") }
    var streaming by remember { mutableStateOf<Job?>(null) }
    val list = rememberLazyListState()
    val ocrProgress = stringResource(R.string.scanner_chat_reading_page)

    LaunchedEffect(file) {
        try {
            var pages = PdfOps.pageTexts(context, file)
            if (pages.all { it.isBlank() }) pages = Ocr.pdfOnDevice(context, file) { n, total -> progress = String.format(ocrProgress, n, total) }
            documentText = PageMarkers.join(pages, maxChars = config.limits.maxPdfChars)
        } catch (c: CancellationException) {
            throw c
        } catch (t: Throwable) {
            documentText = ""
            snackbar.showSnackbar(t.userMessage(context))
        }
    }
    LaunchedEffect(messages.size, messages.lastOrNull()?.content?.length) {
        if (messages.isNotEmpty()) list.animateScrollToItem(messages.lastIndex)
    }

    fun send(text: String) {
        val doc = documentText ?: return
        val q = text.trim()
        if (q.isEmpty() || streaming != null) return
        ai.run(AiFeature.PdfChat) {
            input = ""
            messages.add(ChatMessage(ChatMessage.USER, q.take(4000)))
            val history = messages.takeLast(19).toList()
            messages.add(ChatMessage(ChatMessage.ASSISTANT, ""))
            streaming = scope.launch {
                val sb = StringBuilder()
                try {
                    AppGraph.api.pdfChat(PdfChatRequest(name, doc, history)).collect { chunk ->
                        sb.append(chunk)
                        messages[messages.lastIndex] = ChatMessage(ChatMessage.ASSISTANT, sb.toString())
                    }
                } catch (c: CancellationException) {
                    throw c
                } catch (t: Throwable) {
                    if (sb.isEmpty()) {
                        messages.removeAt(messages.lastIndex)
                        messages.removeAt(messages.lastIndex)
                        input = q
                    }
                    snackbar.showAiFailure(t, context, nav)
                } finally {
                    streaming = null
                }
            }
        }
    }

    ToolScaffold(
        title = stringResource(R.string.scanner_chat),
        onBack = onBack,
        actions = { AiBadge(Modifier.padding(end = 12.dp)) },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).imePadding().navigationBarsPadding()) {
            val doc = documentText
            if (doc == null) {
                LoadingState(progress ?: stringResource(R.string.scanner_reading_text), Modifier.fillMaxWidth().weight(1f).padding(32.dp))
            } else {
                LazyColumn(
                    Modifier.weight(1f).fillMaxWidth(),
                    state = list,
                    contentPadding = PaddingValues(20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item {
                        InfoBanner(
                            if (doc.isBlank()) stringResource(R.string.scanner_chat_no_text) else stringResource(R.string.scanner_chat_intro, name),
                        )
                    }
                    if (messages.isEmpty() && doc.isNotBlank()) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf(R.string.scanner_chat_q1, R.string.scanner_chat_q2, R.string.scanner_chat_q3).forEach { res ->
                                    val q = stringResource(res)
                                    AssistChip(onClick = { send(q) }, label = { Text(q) })
                                }
                            }
                        }
                    }
                    itemsIndexed(messages) { i, m -> Bubble(m, typing = streaming != null && i == messages.lastIndex) }
                    item { Text(stringResource(R.string.scanner_chat_cost), style = MaterialTheme.typography.labelSmall, color = Snapdeft.colors.ink2) }
                }
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = input,
                        onValueChange = { input = it.take(4000) },
                        placeholder = { Text(stringResource(R.string.scanner_chat_hint)) },
                        modifier = Modifier.weight(1f),
                        maxLines = 4,
                        enabled = doc.isNotBlank(),
                    )
                    IconButton(onClick = { send(input) }, enabled = input.isNotBlank() && streaming == null && doc.isNotBlank()) {
                        Icon(Icons.AutoMirrored.Rounded.Send, stringResource(R.string.scanner_chat_send))
                    }
                }
            }
        }
    }
}

@Composable
private fun Bubble(m: ChatMessage, typing: Boolean) {
    val mine = m.role == ChatMessage.USER
    val c = Snapdeft.colors
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Box(
            Modifier.widthIn(max = 320.dp)
                .background(if (mine) c.accent else MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(16.dp))
                .padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            val text = m.content.ifEmpty { if (typing) "…" else "" }
            if (mine) {
                Text(text, color = c.onAccent, style = MaterialTheme.typography.bodyMedium)
            } else {
                Column {
                    SelectionContainer { Text(text, style = MaterialTheme.typography.bodyMedium) }
                    val pages = PageMarkers.citedPages(m.content)
                    if (pages.isNotEmpty()) {
                        Text(
                            stringResource(R.string.scanner_chat_cited, pages.joinToString(", ")),
                            style = MaterialTheme.typography.labelSmall,
                            color = c.ink2,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                    }
                }
            }
        }
    }
}
