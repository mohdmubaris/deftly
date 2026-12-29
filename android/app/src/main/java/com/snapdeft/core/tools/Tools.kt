package com.snapdeft.core.tools

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Compress
import androidx.compose.material.icons.rounded.Draw
import androidx.compose.material.icons.rounded.DocumentScanner
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Transform
import androidx.compose.ui.graphics.vector.ImageVector
import com.snapdeft.R

/** UI metadata for each tool. */
data class ToolInfo(
    val id: ToolId,
    @StringRes val name: Int,
    @StringRes val short: Int,
    @StringRes val description: Int,
    val icon: ImageVector,
    /** Design v3 flat tool colour (solid tile behind a white line icon). */
    val color: Long,
)

object Tools {
    val all: List<ToolInfo> = listOf(
        ToolInfo(ToolId.Scanner, R.string.tool_scanner, R.string.tool_scanner_short, R.string.tool_scanner_desc, Icons.Rounded.DocumentScanner, 0xFFC8283A),
        ToolInfo(ToolId.Qr, R.string.tool_qr, R.string.tool_qr_short, R.string.tool_qr_desc, Icons.Rounded.QrCodeScanner, 0xFF2357D6),
        ToolInfo(ToolId.Background, R.string.tool_background, R.string.tool_background_short, R.string.tool_background_desc, Icons.Rounded.ContentCut, 0xFF7442D8),
        ToolInfo(ToolId.Compressor, R.string.tool_compressor, R.string.tool_compressor_short, R.string.tool_compressor_desc, Icons.Rounded.Compress, 0xFF0E7F74),
        ToolInfo(ToolId.Recorder, R.string.tool_recorder, R.string.tool_recorder_short, R.string.tool_recorder_desc, Icons.Rounded.Mic, 0xFFC4470F),
        ToolInfo(ToolId.Converter, R.string.tool_converter, R.string.tool_converter_short, R.string.tool_converter_desc, Icons.Rounded.Transform, 0xFF0B6F94),
        ToolInfo(ToolId.Notes, R.string.tool_notes, R.string.tool_notes_short, R.string.tool_notes_desc, Icons.Rounded.Checklist, 0xFF8A6200),
        ToolInfo(ToolId.PdfEditor, R.string.tool_pdf_editor, R.string.tool_pdf_editor_short, R.string.tool_pdf_editor_desc, Icons.Rounded.Draw, 0xFFB8306F),
    )

    fun info(id: ToolId): ToolInfo = all.first { it.id == id }
}
