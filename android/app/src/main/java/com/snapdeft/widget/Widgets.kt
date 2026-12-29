package com.snapdeft.widget

import android.content.Context
import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.color.ColorProvider
import com.snapdeft.MainActivity
import com.snapdeft.R
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId

/** Opens `snapdeft://tool/{id}?action=…` in MainActivity. */
private fun toolIntent(context: Context, tool: ToolId, action: String? = null): Intent =
    Intent(Intent.ACTION_VIEW, DeepLinks.tool(tool, action).toUri(), context, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

private data class WidgetTool(val id: ToolId, @StringRes val label: Int, @DrawableRes val icon: Int, val action: String? = null)

private val widgetTools = listOf(
    WidgetTool(ToolId.Scanner, R.string.tool_scanner_short, R.drawable.ic_tool_scanner, ToolActions.SCAN),
    WidgetTool(ToolId.Qr, R.string.tool_qr_short, R.drawable.ic_tool_qr, ToolActions.SCAN),
    WidgetTool(ToolId.Background, R.string.tool_background_short, R.drawable.ic_tool_background),
    WidgetTool(ToolId.Compressor, R.string.tool_compressor_short, R.drawable.ic_tool_compressor),
    WidgetTool(ToolId.Recorder, R.string.tool_recorder_short, R.drawable.ic_tool_recorder, ToolActions.RECORD),
    WidgetTool(ToolId.Converter, R.string.tool_converter_short, R.drawable.ic_tool_converter),
    WidgetTool(ToolId.Notes, R.string.tool_notes_short, R.drawable.ic_tool_notes, "todos"),
    WidgetTool(ToolId.PdfEditor, R.string.tool_pdf_editor_short, R.drawable.ic_tool_pdf_editor),
)

@Composable
private fun ToolButton(tool: WidgetTool, modifier: GlanceModifier = GlanceModifier, showLabel: Boolean = true) {
    val context = LocalContext.current
    Column(
        modifier = modifier.clickable(actionStartActivity(toolIntent(context, tool.id, tool.action))),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = GlanceModifier.size(44.dp).background(ImageProvider(R.drawable.widget_tile_bg)),
            contentAlignment = Alignment.Center,
        ) {
            Image(ImageProvider(tool.icon), contentDescription = context.getString(tool.label), modifier = GlanceModifier.size(24.dp))
        }
        if (showLabel) {
            Spacer(GlanceModifier.height(4.dp))
            Text(
                context.getString(tool.label),
                maxLines = 1,
                style = TextStyle(color = ColorProvider(day = Color(0xFF1C1A17), night = Color(0xFFEEEAE4)), fontSize = 12.sp),
            )
        }
    }
}

/** Quick scan (2×1): Snapdeft mark + "Scan" (documents) + "QR". */
class QuickScanWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        provideContent {
            val ctx = LocalContext.current
            Row(
                modifier = GlanceModifier.fillMaxSize().background(ImageProvider(R.drawable.widget_bg)).padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(
                    modifier = GlanceModifier.defaultWeight().height(48.dp).background(ImageProvider(R.drawable.widget_tile_bg))
                        .clickable(actionStartActivity(toolIntent(ctx, ToolId.Scanner, ToolActions.SCAN))),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(ImageProvider(R.drawable.ic_tool_scanner), contentDescription = null, modifier = GlanceModifier.size(22.dp))
                    Spacer(GlanceModifier.width(6.dp))
                    Text(
                        ctx.getString(R.string.widget_scan),
                        style = TextStyle(color = ColorProvider(day = Color.White, night = Color.White), fontWeight = FontWeight.Medium, fontSize = 15.sp),
                    )
                }
                Spacer(GlanceModifier.width(8.dp))
                Box(
                    modifier = GlanceModifier.size(48.dp).background(ImageProvider(R.drawable.widget_tile_bg))
                        .clickable(actionStartActivity(toolIntent(ctx, ToolId.Qr, ToolActions.SCAN))),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(ImageProvider(R.drawable.ic_tool_qr), contentDescription = ctx.getString(R.string.widget_qr), modifier = GlanceModifier.size(22.dp))
                }
            }
        }
    }
}

/** Tools (4×2): every tool. */
class ToolsWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        provideContent {
            Column(
                modifier = GlanceModifier.fillMaxSize().background(ImageProvider(R.drawable.widget_bg)).padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                for (row in widgetTools.chunked(4)) {
                    Row(modifier = GlanceModifier.fillMaxWidth().defaultWeight(), verticalAlignment = Alignment.CenterVertically) {
                        row.forEach { ToolButton(it, GlanceModifier.defaultWeight()) }
                    }
                }
            }
        }
    }
}

class QuickScanWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = QuickScanWidget()
}

class ToolsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = ToolsWidget()
}
