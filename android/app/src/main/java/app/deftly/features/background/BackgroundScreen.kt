package app.deftly.features.background

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Construction
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import app.deftly.R
import app.deftly.core.designsystem.EmptyState
import app.deftly.core.designsystem.ToolScaffold

/**
 * Entry point for the "background" tool. [action] is a [app.deftly.core.tools.ToolActions] value (deep
 * links, shortcuts, widgets, share target). Handed-over files: `AppGraph.inbox.takeFiles(ToolId.X)`.
 */
@Composable
fun BackgroundScreen(action: String?, onBack: () -> Unit) {
    ToolScaffold(title = stringResource(R.string.tool_background), onBack = onBack) { padding ->
        EmptyState(
            icon = Icons.Rounded.Construction,
            title = stringResource(R.string.tool_coming_soon),
            modifier = Modifier.fillMaxSize().padding(padding),
        )
    }
}
