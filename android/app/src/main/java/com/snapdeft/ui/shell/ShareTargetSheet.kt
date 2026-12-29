package com.snapdeft.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.CardShape
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.tools.Tools

private data class ShareAction(val tool: ToolId, val label: Int, val action: String?, val ai: Boolean = false)

/** "Send to Snapdeft": choose what to do with files shared from another app. */
@Composable
fun ShareTargetSheet() {
    val pending by AppGraph.inbox.pendingShare.collectAsState()
    val share = pending ?: return
    val nav = LocalAppNavigator.current
    val mime = share.mime.orEmpty()
    val actions = buildList {
        when {
            mime.startsWith("image/") -> {
                add(ShareAction(ToolId.Scanner, R.string.share_make_pdf, ToolActions.IMAGES_TO_PDF))
                add(ShareAction(ToolId.Background, R.string.share_remove_bg, null))
                add(ShareAction(ToolId.Compressor, R.string.share_compress, null))
                add(ShareAction(ToolId.Converter, R.string.share_convert, null))
                add(ShareAction(ToolId.Qr, R.string.share_scan_codes, ToolActions.SCAN_IMAGE))
            }
            mime == "application/pdf" -> {
                add(ShareAction(ToolId.PdfEditor, R.string.tool_pdf_editor, null))
                add(ShareAction(ToolId.Scanner, R.string.share_pdf_tools, ToolActions.PDF))
                add(ShareAction(ToolId.Compressor, R.string.share_compress, null))
            }
            mime.startsWith("video/") -> add(ShareAction(ToolId.Compressor, R.string.share_compress, null))
            mime.startsWith("audio/") -> {
                add(ShareAction(ToolId.Recorder, R.string.share_transcribe, ToolActions.TRANSCRIBE, ai = true))
            }
        }
    }
    ModalBottomSheet(onDismissRequest = { AppGraph.inbox.clearShare() }) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.share_title), style = MaterialTheme.typography.titleLarge)
            Text(pluralStringResource(R.plurals.share_subtitle, share.uris.size, share.uris.size), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
            if (actions.isEmpty()) InfoBanner(stringResource(R.string.share_unsupported))
            actions.forEach { a ->
                val info = Tools.info(a.tool)
                Surface(
                    onClick = {
                        AppGraph.inbox.clearShare()
                        nav.openToolWith(a.tool, share.uris, a.action)
                    },
                    shape = CardShape,
                    color = MaterialTheme.colorScheme.surface,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Snapdeft.colors.line),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        IconTile(info.icon, com.snapdeft.core.designsystem.toolColor(info), size = 40.dp)
                        Text(stringResource(a.label), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        if (a.ai) AiBadge()
                    }
                }
            }
        }
    }
}
