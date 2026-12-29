package com.snapdeft.features.notes

import android.content.Context
import androidx.glance.appwidget.updateAll
import com.snapdeft.features.notes.widget.NotesListWidget
import com.snapdeft.features.notes.widget.TodayTodosWidget

object NotesWidgets {
    suspend fun refresh(context: Context) {
        runCatching { TodayTodosWidget().updateAll(context) }
        runCatching { NotesListWidget().updateAll(context) }
    }
}
