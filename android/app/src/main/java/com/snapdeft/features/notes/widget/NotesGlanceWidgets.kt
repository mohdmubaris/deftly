package com.snapdeft.features.notes.widget

import android.content.Context
import android.content.Intent
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.ImageProvider
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.CheckBox
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.color.ColorProvider as DayNightColorProvider
import com.snapdeft.MainActivity
import com.snapdeft.R
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.tools.ToolId
import com.snapdeft.features.notes.NoteColors
import com.snapdeft.features.notes.NoteEntity
import com.snapdeft.features.notes.NotesGraph
import com.snapdeft.features.notes.NotesWidgets
import com.snapdeft.features.notes.TodoEntity
import com.snapdeft.features.notes.items
import androidx.compose.ui.graphics.Color

private fun openNotes(context: Context, action: String? = null): Intent =
    Intent(Intent.ACTION_VIEW, DeepLinks.tool(ToolId.Notes, action).toUri(), context, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

private val titleStyle = TextStyle(color = DayNightColorProvider(day = Color(0xFF1C1A17), night = Color(0xFFEEEAE4)), fontWeight = FontWeight.Medium, fontSize = 15.sp)
private val bodyStyle = TextStyle(color = DayNightColorProvider(day = Color(0xFF1C1A17), night = Color(0xFFEEEAE4)), fontSize = 13.sp)

/** "Today's to-dos": open + overdue to-dos with a complete toggle. */
class TodayTodosWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val todos = runCatching { NotesGraph.repo.todayOpen(12) }.getOrDefault(emptyList())
        provideContent { TodayContent(context, todos) }
    }
}

@androidx.compose.runtime.Composable
private fun TodayContent(context: Context, todos: List<TodoEntity>) {
    Column(
        GlanceModifier.fillMaxSize().background(ImageProvider(R.drawable.widget_bg)).padding(12.dp),
    ) {
        Row(
            GlanceModifier.fillMaxWidth().clickable(actionStartActivity(openNotes(context, "todos"))),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(context.getString(R.string.notes_widget_today_title), style = titleStyle, modifier = GlanceModifier.defaultWeight())
            Text("＋", style = titleStyle, modifier = GlanceModifier.clickable(actionStartActivity(openNotes(context, "new_todo"))))
        }
        Spacer(GlanceModifier.height(6.dp))
        if (todos.isEmpty()) {
            Text(context.getString(R.string.notes_widget_today_empty), style = bodyStyle)
        } else {
            LazyColumn {
                items(todos, itemId = { it.id }) { todo ->
                    CheckBox(
                        checked = todo.done,
                        onCheckedChange = actionRunCallback<ToggleTodoAction>(actionParametersOf(ToggleTodoAction.KeyId to todo.id)),
                        text = todo.title,
                        style = bodyStyle,
                        modifier = GlanceModifier.fillMaxWidth().padding(vertical = 2.dp),
                    )
                }
            }
        }
    }
}

/** Marks a to-do done from the widget, then refreshes. */
class ToggleTodoAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[KeyId] ?: return
        val todo = NotesGraph.repo.todo(id) ?: return
        NotesGraph.repo.setDone(id, !todo.done)
        NotesWidgets.refresh(context)
    }

    companion object {
        val KeyId = ActionParameters.Key<Long>("todo_id")
    }
}

/** Notes: pinned first, then recent. */
class NotesListWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val notes = runCatching { NotesGraph.repo.recentNotes(6) }.getOrDefault(emptyList())
        provideContent { NotesContent(context, notes) }
    }
}

@androidx.compose.runtime.Composable
private fun NotesContent(context: Context, notes: List<NoteEntity>) {
    Column(GlanceModifier.fillMaxSize().background(ImageProvider(R.drawable.widget_bg)).padding(12.dp)) {
        Row(GlanceModifier.fillMaxWidth().clickable(actionStartActivity(openNotes(context))), verticalAlignment = Alignment.CenterVertically) {
            Text(context.getString(R.string.notes_widget_notes_title), style = titleStyle, modifier = GlanceModifier.defaultWeight())
            Text("＋", style = titleStyle, modifier = GlanceModifier.clickable(actionStartActivity(openNotes(context, "new_note"))))
        }
        Spacer(GlanceModifier.height(6.dp))
        if (notes.isEmpty()) {
            Text(context.getString(R.string.notes_widget_notes_empty), style = bodyStyle)
        } else {
            LazyColumn {
                items(notes, itemId = { it.id }) { note ->
                    Column(
                        GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)
                            .clickable(actionStartActivity(openNotes(context, "note:${note.id}"))),
                    ) {
                        Column(
                            GlanceModifier.fillMaxWidth().cornerRadius(14.dp)
                                .background(DayNightColorProvider(Color(NoteColors.of(note.color, false)), Color(NoteColors.of(note.color, true))))
                                .padding(10.dp),
                        ) {
                            val title = note.title.ifBlank { note.body.lineSequence().firstOrNull().orEmpty() }
                            Text(title, style = titleStyle.copy(fontSize = 13.sp), maxLines = 1)
                            val preview = if (note.isChecklist) note.items().joinToString("  ") { (if (it.done) "☑ " else "☐ ") + it.text } else note.body
                            if (preview.isNotBlank()) Text(preview, style = bodyStyle.copy(fontSize = 12.sp), maxLines = 2)
                        }
                    }
                }
            }
        }
    }
}

class TodayTodosWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = TodayTodosWidget()
}

class NotesListWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = NotesListWidget()
}
