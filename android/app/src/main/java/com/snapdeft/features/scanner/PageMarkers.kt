package com.snapdeft.features.scanner

/**
 * PDF chat sends extracted text with page markers ("[Page 3]") so answers can cite pages.
 */
object PageMarkers {
    private val MARKER = Regex("""\[Page (\d+)]""")

    fun join(pages: List<String>, maxChars: Int = 180_000): String = buildString {
        pages.forEachIndexed { i, text ->
            val chunk = "[Page ${i + 1}]\n${text.trim()}\n\n"
            if (length + chunk.length > maxChars) return@buildString
            append(chunk)
        }
    }.trimEnd()

    /** Page numbers cited in an answer, in order, without duplicates. */
    fun citedPages(answer: String): List<Int> = MARKER.findAll(answer).map { it.groupValues[1].toInt() }.distinct().toList()
}
