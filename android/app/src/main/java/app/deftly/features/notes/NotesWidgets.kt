package app.deftly.features.notes

import android.content.Context
import androidx.glance.appwidget.updateAll
import app.deftly.features.notes.widget.NotesListWidget
import app.deftly.features.notes.widget.TodayTodosWidget

object NotesWidgets {
    suspend fun refresh(context: Context) {
        runCatching { TodayTodosWidget().updateAll(context) }
        runCatching { NotesListWidget().updateAll(context) }
    }
}
