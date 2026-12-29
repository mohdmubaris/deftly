"use client";
import { bounds, type Board, type Item } from "@/lib/boards/model";
import type { BoardsDb } from "@/lib/client/boards-db";

const FONT = { 1: [15, 22], 2: [20, 28], 3: [30, 36] } as const;
function wrap(c: CanvasRenderingContext2D, text: string, w: number): string[] {
  return text.split("\n").flatMap((p) => {
    const out: string[] = [];
    let line = "";
    for (const word of p.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > w) {
        out.push(line);
        line = word;
      } else line = next;
    }
    return [...out, line];
  });
}

/** The whole board as one picture, made on the device. */
export async function boardPicture(b: Board, db: BoardsDb): Promise<Blob> {
  const box = bounds(b.items);
  if (!box) throw new Error("This board is empty.");
  const pad = 48;
  const scale = Math.min(2, 6000 / Math.max(box.w + pad * 2, box.h + pad * 2));
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((box.w + pad * 2) * scale);
  cv.height = Math.ceil((box.h + pad * 2) * scale);
  const c = cv.getContext("2d")!;
  c.scale(scale, scale);
  const family = getComputedStyle(document.body).fontFamily;
  const font = (px: number, bold = false) => (c.font = `${bold ? 600 : 400} ${px}px ${family}`);
  c.fillStyle = "#faf8f5";
  c.fillRect(0, 0, cv.width, cv.height);
  c.translate(pad - box.x, pad - box.y);
  const hue = { plain: "#ffffff", yellow: "#fbeebf", red: "#f8d5d9", green: "#d3ecdd", blue: "#d3e4f7", purple: "#e2dbf5" };
  const card = (i: Item, r: number, alpha = 1) => {
    c.globalAlpha = alpha;
    c.fillStyle = hue[i.color ?? "plain"];
    c.beginPath();
    c.roundRect(i.x, i.y, i.w, i.h, r);
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = "rgba(28,26,23,.12)";
    c.stroke();
  };
  const at = new Map(b.items.map((i) => [i.id, i]));
  const sorted = [...b.items].sort((x, y) => Number(y.kind === "group") - Number(x.kind === "group") || x.z - y.z);
  const groups = sorted.filter((i) => i.kind === "group");
  for (const g of groups) card(g, 26, 0.55);
  for (const l of b.lines) {
    const p = arrow(at.get(l.a)!, at.get(l.b)!);
    c.strokeStyle = c.fillStyle = "#78726a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(p.x1, p.y1);
    c.lineTo(p.x2, p.y2);
    c.stroke();
    const a = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
    c.beginPath();
    c.moveTo(p.x2, p.y2);
    for (const s of [2.6, -2.6]) c.lineTo(p.x2 + 11 * Math.cos(a + s), p.y2 + 11 * Math.sin(a + s));
    c.fill();
    c.lineWidth = 1;
  }
  for (const i of sorted) {
    c.save();
    c.fillStyle = "#1c1a17";
    c.textBaseline = "middle";
    if (i.kind === "group") {
      font(18, true);
      c.fillText(i.text ?? "", i.x + 18, i.y + 28, i.w - 36);
      c.restore();
      continue;
    }
    if (i.kind !== "text") card(i, 18);
    c.fillStyle = "#1c1a17";
    c.beginPath();
    c.roundRect(i.x, i.y, i.w, i.h, i.kind === "text" ? 0 : 18);
    c.clip();
    if (i.kind === "note" || i.kind === "text") {
      const [px, line] = FONT[i.size ?? 1];
      const m = i.kind === "note" ? 16 : 8;
      font(px, i.bold);
      const mid = i.align === "center";
      const rtl = /^[^A-Za-z]*[\u0590-\u08ff]/.test(i.text ?? "");
      c.direction = rtl ? "rtl" : "ltr";
      c.textAlign = mid ? "center" : "start";
      const x = mid ? i.x + i.w / 2 : rtl ? i.x + i.w - m : i.x + m;
      wrap(c, i.text ?? "", i.w - m * 2).forEach((t, n) => c.fillText(t, x, i.y + m + line * (n + 0.5)));
    } else if (i.kind === "todo") {
      font(15, true);
      c.fillText(i.text || "To-do", i.x + 16, i.y + 24);
      font(15);
      (i.checks ?? []).forEach((k, n) => {
        const y = i.y + 66 + n * 36;
        c.strokeStyle = "#78726a";
        c.beginPath();
        c.roundRect(i.x + 16, y - 10, 20, 20, 6);
        if (k.d) c.fill();
        else c.stroke();
        c.globalAlpha = k.d ? 0.55 : 1;
        c.fillText(k.t, i.x + 46, y, i.w - 60);
        c.globalAlpha = 1;
      });
    } else if (i.kind === "table") {
      font(15, true);
      c.fillText(i.text || "Table", i.x + 16, i.y + 24);
      const cw = (i.w - 24) / i.table!.cols.length;
      [i.table!.cols, ...i.table!.rows].forEach((r, y) => {
        font(14, y === 0);
        r.forEach((v, x) => {
          c.strokeStyle = "rgba(28,26,23,.14)";
          c.strokeRect(i.x + 12 + x * cw, i.y + 48 + y * 36, cw, 36);
          c.save();
          c.beginPath();
          c.rect(i.x + 12 + x * cw, i.y + 48 + y * 36, cw - 6, 36);
          c.clip();
          c.fillText(v, i.x + 22 + x * cw, i.y + 66 + y * 36);
          c.restore();
        });
      });
    } else if (i.kind === "image") {
      const f = await db.file(i.file!.id).catch(() => undefined);
      const bmp = f && (await createImageBitmap(f.preview ?? f.blob).catch(() => null));
      if (bmp) {
        const s = Math.max(i.w / bmp.width, i.h / bmp.height);
        c.drawImage(bmp, i.x + (i.w - bmp.width * s) / 2, i.y + (i.h - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
        bmp.close();
      }
    } else {
      font(14, true);
      c.fillText(i.text || i.file?.name || "", i.x + 16, i.y + i.h / 2 - (i.url ? 10 : 0), i.w - 32);
      font(12);
      if (i.url) c.fillText(i.url, i.x + 16, i.y + i.h / 2 + 12, i.w - 32);
    }
    c.restore();
  }
  return new Promise((ok, no) => cv.toBlob((x) => (x ? ok(x) : no(new Error("This board is too big for one picture."))), "image/png"));
}

type Box = Pick<Item, "x" | "y" | "w" | "h">;
/** A straight arrow between the edges of two cards. */
export function arrow(a: Box, b: Box) {
  const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const edge = (i: Box, from: { x: number; y: number }, to: { x: number; y: number }) => {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const t = Math.min(dx ? (i.w / 2 + 6) / Math.abs(dx) : Infinity, dy ? (i.h / 2 + 6) / Math.abs(dy) : Infinity, 1);
    return { x: from.x + dx * t, y: from.y + dy * t };
  };
  const [p, q] = [edge(a, ca, cb), edge(b, cb, ca)];
  return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
}
