/** Builds the Word document. Imported lazily (`await import("./docx-export")`) so docx stays out of the page bundle. */
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { docBlocks, type ExportModel } from "./transcript";

const INK_3 = "8C888F";
const ACCENT = "E5243B";

export function buildDocxDocument(model: ExportModel): Document {
  const children = docBlocks(model).map((b) => {
    switch (b.kind) {
      case "title":
        return new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: b.text, bold: true })] });
      case "meta":
        return new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: b.text, italics: true, color: INK_3 })] });
      case "heading":
        return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 }, children: [new TextRun({ text: b.text, bold: true })] });
      case "paragraph":
        return new Paragraph({ bidirectional: b.rtl, spacing: { after: 160 }, children: [new TextRun({ text: b.text, rightToLeft: b.rtl })] });
      case "bullet":
        return new Paragraph({ bullet: { level: 0 }, bidirectional: b.rtl, children: [new TextRun({ text: b.text, rightToLeft: b.rtl })] });
      case "check":
        return new Paragraph({
          bidirectional: b.rtl,
          spacing: { after: 80 },
          children: [
            new TextRun({ text: `${b.done ? "☑" : "☐"}  ` }),
            new TextRun({ text: b.text, rightToLeft: b.rtl }),
            ...(b.extra ? [new TextRun({ text: `  (${b.extra})`, italics: true, color: INK_3 })] : []),
          ],
        });
      case "segment":
        return new Paragraph({
          bidirectional: b.rtl,
          spacing: { after: 140 },
          children: [
            new TextRun({ text: `[${b.time}] `, color: INK_3 }),
            ...(b.speaker ? [new TextRun({ text: `${b.speaker}: `, bold: true, color: ACCENT })] : []),
            new TextRun({ text: b.text, rightToLeft: b.rtl }),
          ],
        });
    }
  });
  return new Document({
    creator: "Snapdeft",
    title: model.title,
    description: "Voice recording transcript and summary",
    sections: [{ children }],
  });
}

export async function buildDocx(model: ExportModel): Promise<Blob> {
  const blob = await Packer.toBlob(buildDocxDocument(model));
  return blob.type ? blob : new Blob([blob], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
