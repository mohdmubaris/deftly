package com.snapdeft.core.tools

/** Tool ids shared across all platforms and the API (docs/SPEC.md). Pure — no Android types. */
enum class ToolId(val id: String, val webSlug: String) {
    Scanner("scanner", "pdf-scanner"),
    Qr("qr", "qr-barcode"),
    Background("background", "background-remover"),
    Compressor("compressor", "compressor"),
    Recorder("recorder", "voice-recorder"),
    Converter("converter", "image-converter"),
    Notes("notes", "notes"),
    PdfEditor("pdf-editor", "pdf-editor");

    companion object {
        fun fromId(id: String?): ToolId? = entries.firstOrNull { it.id == id }
        fun fromSlug(slug: String?): ToolId? = entries.firstOrNull { it.webSlug == slug || it.id == slug }
    }
}

/**
 * Optional "action" a tool can be opened with (deep links, shortcuts, widgets, Library, share).
 * Format: `name` or `name:argument`.
 */
object ToolActions {
    /** scanner: launch the document scanner immediately; qr: open the live camera. */
    const val SCAN = "scan"
    /** qr: open the generator. */
    const val GENERATE = "generate"
    /** recorder: start recording immediately. */
    const val RECORD = "record"
    /** scanner: `chat:<uri>` — open "Chat with this PDF" for a saved PDF. */
    const val CHAT = "chat"
    /** scanner: `pdf:<uri>` — open the PDF tools for a saved PDF. */
    const val PDF = "pdf"
    /** recorder: `recording:<recordingId>` — open a recording's detail (transcript, summary). */
    const val RECORDING = "recording"
    /** qr: `code:<codeId>` — open a history entry. */
    const val CODE = "code"
    /** Files were handed over (share target / Library): read them with `AppGraph.inbox.takeFiles(tool)`. */
    const val IMPORT = "import"
    /** scanner: turn the handed-over images into one PDF. */
    const val IMAGES_TO_PDF = "images_to_pdf"
    /** qr: decode codes found in the handed-over images. */
    const val SCAN_IMAGE = "scan_image"
    /** recorder: transcribe the handed-over audio file. */
    const val TRANSCRIBE = "transcribe"

    fun build(name: String, argument: String? = null): String = if (argument == null) name else "$name:$argument"

    fun name(action: String?): String? = action?.substringBefore(':')?.takeIf { it.isNotBlank() }

    fun argument(action: String?): String? =
        action?.takeIf { ':' in it }?.substringAfter(':')?.takeIf { it.isNotBlank() }
}
