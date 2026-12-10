package app.deftly.core.tools

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.Compress
import androidx.compose.material.icons.rounded.DocumentScanner
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Transform
import androidx.compose.ui.graphics.vector.ImageVector
import app.deftly.R

/** UI metadata for each tool. */
data class ToolInfo(
    val id: ToolId,
    @StringRes val name: Int,
    @StringRes val short: Int,
    @StringRes val description: Int,
    val icon: ImageVector,
    /** Fluent Emoji 3D (MIT) shown on the pastel card. */
    @DrawableRes val emoji: Int,
    /** DESIGN.md pastel card fills (ARGB). */
    val pastelLight: Long,
    val pastelDark: Long,
)

object Tools {
    val all: List<ToolInfo> = listOf(
        ToolInfo(ToolId.Scanner, R.string.tool_scanner, R.string.tool_scanner_short, R.string.tool_scanner_desc, Icons.Rounded.DocumentScanner, R.drawable.emoji_page, 0xFFECE6FF, 0xFF2A2440),
        ToolInfo(ToolId.Qr, R.string.tool_qr, R.string.tool_qr_short, R.string.tool_qr_desc, Icons.Rounded.QrCodeScanner, R.drawable.emoji_phone, 0xFFDDF5E6, 0xFF1D3328),
        ToolInfo(ToolId.Background, R.string.tool_background, R.string.tool_background_short, R.string.tool_background_desc, Icons.Rounded.ContentCut, R.drawable.emoji_scissors, 0xFFFFE6D8, 0xFF3A271D),
        ToolInfo(ToolId.Compressor, R.string.tool_compressor, R.string.tool_compressor_short, R.string.tool_compressor_desc, Icons.Rounded.Compress, R.drawable.emoji_clamp, 0xFFFFF2C7, 0xFF3A321A),
        ToolInfo(ToolId.Recorder, R.string.tool_recorder, R.string.tool_recorder_short, R.string.tool_recorder_desc, Icons.Rounded.Mic, R.drawable.emoji_mic, 0xFFDDEBFF, 0xFF1B2A40),
        ToolInfo(ToolId.Converter, R.string.tool_converter, R.string.tool_converter_short, R.string.tool_converter_desc, Icons.Rounded.Transform, R.drawable.emoji_camera, 0xFFFFE1E6, 0xFF3D1F25),
    )

    fun info(id: ToolId): ToolInfo = all.first { it.id == id }
}
