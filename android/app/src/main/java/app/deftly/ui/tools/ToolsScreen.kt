package app.deftly.ui.tools

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.deftly.AppGraph
import app.deftly.R
import app.deftly.core.designsystem.Deftly
import app.deftly.core.designsystem.EmptyState
import app.deftly.core.designsystem.ToolCard
import app.deftly.core.designsystem.ToolScaffold
import app.deftly.core.nav.LocalAppNavigator
import app.deftly.core.tools.ToolId
import app.deftly.core.tools.Tools
import app.deftly.features.background.BackgroundScreen
import app.deftly.features.compressor.CompressorScreen
import app.deftly.features.converter.ConverterScreen
import app.deftly.features.qr.QrScreen
import app.deftly.features.recorder.RecorderScreen
import app.deftly.features.scanner.ScannerScreen
import app.deftly.ui.shell.LocalBottomBarPadding

@Composable
fun badgeLabel(badge: String?): String? = when (badge) {
    "new" -> stringResource(R.string.badge_new)
    "beta" -> stringResource(R.string.badge_beta)
    "soon" -> stringResource(R.string.badge_soon)
    else -> null
}

/** Tools tab: pastel cards with descriptions and remote-config badges; disabled tools are hidden. */
@Composable
fun ToolsScreen() {
    val config by AppGraph.config.config.collectAsState()
    val nav = LocalAppNavigator.current
    val bottom = LocalBottomBarPadding.current
    val tools = Tools.all.filter { config.isToolEnabled(it.id.id) }
    LazyVerticalGrid(
        columns = GridCells.Adaptive(160.dp),
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = bottom.calculateBottomPadding() + 16.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.padding(bottom = 8.dp)) {
                Text(stringResource(R.string.tools_title), style = MaterialTheme.typography.displaySmall)
                Text(stringResource(R.string.tools_subtitle), style = MaterialTheme.typography.bodyMedium, color = Deftly.colors.ink2)
            }
        }
        itemsIndexed(tools, key = { _, t -> t.id.id }) { i, tool ->
            ToolCard(
                tool = tool,
                subtitle = stringResource(tool.description),
                badge = badgeLabel(config.tool(tool.id.id).badge),
                index = i,
                onClick = { nav.openTool(tool.id) },
            )
        }
    }
}

/** Resolves a tool route to its feature screen (respecting remote config). */
@Composable
fun ToolHost(toolId: String?, action: String?, onBack: () -> Unit) {
    val tool = ToolId.fromId(toolId)
    val config by AppGraph.config.config.collectAsState()
    if (tool == null || !config.isToolEnabled(tool.id)) {
        ToolScaffold(title = stringResource(R.string.tools_title), onBack = onBack) { p ->
            EmptyState(Icons.Rounded.Block, stringResource(R.string.error_tool_disabled), modifier = Modifier.padding(p))
        }
        return
    }
    when (tool) {
        ToolId.Scanner -> ScannerScreen(action, onBack)
        ToolId.Qr -> QrScreen(action, onBack)
        ToolId.Background -> BackgroundScreen(action, onBack)
        ToolId.Compressor -> CompressorScreen(action, onBack)
        ToolId.Recorder -> RecorderScreen(action, onBack)
        ToolId.Converter -> ConverterScreen(action, onBack)
        ToolId.Notes -> app.deftly.features.notes.NotesScreen(action, onBack)
        ToolId.PdfEditor -> app.deftly.features.pdfeditor.PdfEditorScreen(action, onBack)
    }
}
