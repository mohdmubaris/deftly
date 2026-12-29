package com.snapdeft.ui.more

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.snapdeft.R
import com.snapdeft.core.designsystem.AccentMapper
import com.snapdeft.core.designsystem.ColorMath
import com.snapdeft.core.designsystem.signatureColors

/** HSV + hex colour picker with a live gradient preview and text-on-accent check. */
@Composable
fun ColorPickerDialog(initial: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val start = ColorMath.parseHex(initial) ?: 0xFFE5243B
    val hsv0 = remember { ColorMath.colorToHsv(start) }
    var h by remember { mutableFloatStateOf(hsv0[0]) }
    var s by remember { mutableFloatStateOf(hsv0[1]) }
    var v by remember { mutableFloatStateOf(hsv0[2]) }
    val argb = ColorMath.hsvToColor(h, s, v)
    var hexText by remember { mutableStateOf(ColorMath.toHex(start)) }
    val hexValid = ColorMath.parseHex(hexText) != null
    fun syncFromHsv() { hexText = ColorMath.toHex(ColorMath.hsvToColor(h, s, v)) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.picker_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val onAccent = Color(AccentMapper.onAccent(argb))
                Box(
                    Modifier.fillMaxWidth().height(56.dp).clip(RoundedCornerShape(28.dp)).background(Brush.linearGradient(signatureColors(Color(argb)))),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        stringResource(if (onAccent == Color.White) R.string.picker_text_white else R.string.picker_text_black),
                        color = onAccent,
                        style = MaterialTheme.typography.titleSmall,
                    )
                }
                Text(stringResource(R.string.picker_hue), style = MaterialTheme.typography.labelMedium)
                Slider(h, { h = it; syncFromHsv() }, valueRange = 0f..360f)
                Text(stringResource(R.string.picker_saturation), style = MaterialTheme.typography.labelMedium)
                Slider(s, { s = it; syncFromHsv() })
                Text(stringResource(R.string.picker_brightness), style = MaterialTheme.typography.labelMedium)
                Slider(v, { v = it; syncFromHsv() }, valueRange = 0.2f..1f)
                Row {
                    OutlinedTextField(
                        value = hexText,
                        onValueChange = { t ->
                            hexText = t
                            ColorMath.parseHex(t)?.let { c -> val hsv = ColorMath.colorToHsv(c); h = hsv[0]; s = hsv[1]; v = hsv[2].coerceAtLeast(0.2f) }
                        },
                        label = { Text(stringResource(R.string.picker_hex)) },
                        isError = !hexValid,
                        supportingText = if (!hexValid) { { Text(stringResource(R.string.picker_hex_invalid)) } } else null,
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    )
                }
            }
        },
        confirmButton = { TextButton(enabled = hexValid, onClick = { onPick(ColorMath.toHex(argb)) }) { Text(stringResource(R.string.picker_use)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}
