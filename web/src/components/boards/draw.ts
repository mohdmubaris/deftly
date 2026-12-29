"use client";
import { ATTACH_ROW, bounds, inkOn, look, rowHeight, type Board, type Item } from "@/lib/boards/model";
import type { BoardsDb } from "@/lib/client/boards-db";
import { SHAPE_PATHS } from "./look";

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
  const FONT = { sans: family, serif: "Georgia, serif", mono: "Consolas, monospace", hand: "'Segoe Print', 'Bradley Hand', cursive" };
  /** Sets the card's own font, a little bigger or bolder when asked. */
  const font = (i: Item, k = 1, bold = false) => {
    const l = look(i);
    c.font = `${l.it ? "italic " : ""}${bold ? Math.max(600, l.wt) : l.wt} ${l.px * k}px ${FONT[l.font]}`;
  };
  c.fillStyle = "#faf8f5";
  c.fillRect(0, 0, cv.width, cv.height);
  c.translate(pad - box.x, pad - box.y);
  const strong = { plain: "#c9c4bc", yellow: "#d9a800", red: "#d8404f", green: "#2f9e62", blue: "#2f7fd6", purple: "#7a5bd0" };
  const hue = { plain: "#ffffff", yellow: "#fbeebf", red: "#f8d5d9", green: "#d3ecdd", blue: "#d3e4f7", purple: "#e2dbf5" };
  const card = (i: Item, r: number, alpha = 1) => {
    const l = look(i);
    const base = c.globalAlpha;
    c.beginPath();
    c.roundRect(i.x, i.y, i.w, i.h, l.r ?? r);
    c.globalAlpha = base * alpha;
    c.fillStyle = l.fill && l.fill !== "none" ? l.fill : hue[i.color ?? "plain"];
    if (l.fill !== "none" && (i.kind !== "text" || l.fill)) c.fill();
    c.globalAlpha = base;
    c.lineWidth = l.lw ?? (l.line ? 2 : 1);
    c.strokeStyle = l.line ?? "rgba(28,26,23,.12)";
    if (c.lineWidth && (l.line || l.lw || (i.kind !== "text" && l.fill !== "none"))) c.stroke();
    c.lineWidth = 1;
  };
  const shape = (i: Item) => {
    const l = look(i);
    const kind = i.shape ?? "square";
    c.fillStyle = l.fill && l.fill !== "none" ? l.fill : hue[i.color ?? "blue"];
    c.strokeStyle = l.line ?? (l.fill && l.fill !== "none" ? l.fill : strong[i.color ?? "blue"]);
    c.lineWidth = l.lw ?? (kind === "divider" ? 3 : 1.5);
    let path = new Path2D();
    if (kind === "square") path.roundRect(i.x, i.y, i.w, i.h, l.r ?? 18);
    else if (kind === "circle") path.ellipse(i.x + i.w / 2, i.y + i.h / 2, i.w / 2, i.h / 2, 0, 0, 7);
    else if (kind === "divider") (path.moveTo(i.x, i.y + i.h / 2), path.lineTo(i.x + i.w, i.y + i.h / 2));
    else {
      path = new Path2D();
      path.addPath(new Path2D(SHAPE_PATHS[kind]), new DOMMatrix([i.w / 100, 0, 0, i.h / 100, i.x, i.y]));
    }
    if (l.fill !== "none" && kind !== "divider") c.fill(path);
    if (c.lineWidth && l.lw !== 0) c.stroke(path);
    c.lineWidth = 1;
  };
  const at = new Map(b.items.map((i) => [i.id, i]));
  const sorted = [...b.items].sort((x, y) => Number(y.kind === "group") - Number(x.kind === "group") || x.z - y.z);
  const groups = sorted.filter((i) => i.kind === "group");
  for (const g of groups) card(g, 26, 0.55);
  for (const l of b.lines) {
    const [from, to] = [at.get(l.a), at.get(l.b)];
    if (!from || !to) continue;
    const p = arrow(from, to);
    c.strokeStyle = c.fillStyle = l.c ?? "#78726a";
    c.setLineDash(l.dash ? [7, 6] : []);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(p.x1, p.y1);
    c.lineTo(p.x2, p.y2);
    c.stroke();
    c.setLineDash([]);
    const a = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
    c.beginPath();
    c.moveTo(p.x2, p.y2);
    for (const s of [2.6, -2.6]) c.lineTo(p.x2 + 11 * Math.cos(a + s), p.y2 + 11 * Math.sin(a + s));
    c.fill();
    c.lineWidth = 1;
  }
  for (const i of sorted) {
    c.save();
    const l = look(i);
    const { px } = l;
    const ink = l.ink ?? (l.fill && l.fill !== "none" ? inkOn(l.fill) : "#1c1a17");
    c.globalAlpha = l.op / 100;
    c.fillStyle = ink;
    c.textBaseline = "middle";
    if (i.kind === "group") {
      font(i, 1.2, true);
      c.fillText(i.text ?? "", i.x + 18, i.y + 28, i.w - 36);
      c.restore();
      continue;
    }
    if (i.kind === "shape") shape(i);
    else card(i, 18);
    c.fillStyle = ink;
    c.beginPath();
    c.roundRect(i.x, i.y, i.w, i.h, i.kind === "text" || i.kind === "shape" ? 0 : (l.r ?? 18));
    c.clip();
    const files = i.files ?? [];
    const bodyH = i.h - files.length * ATTACH_ROW;
    if (i.kind === "note" || i.kind === "text" || i.kind === "shape") {
      const line = px * (px > 26 ? 1.25 : 1.45);
      const m = i.kind === "text" ? 8 : 16;
      font(i);
      const rtl = /^[^A-Za-z]*[\u0590-\u08ff]/.test(i.text ?? "");
      c.direction = rtl ? "rtl" : "ltr";
      c.textAlign = l.al;
      const x = l.al === "center" ? i.x + i.w / 2 : (l.al === "end") !== rtl ? i.x + i.w - m : i.x + m;
      const rows = wrap(c, i.text ?? "", i.w - m * 2);
      const free = Math.max(0, bodyH - m * 2 - rows.length * line);
      const top = i.y + m + (l.va === "middle" ? free / 2 : l.va === "bottom" ? free : 0);
      rows.forEach((t, n) => {
        const y = top + line * (n + 0.5);
        c.fillText(t, x, y);
        const w = c.measureText(t).width;
        const x0 = l.al === "center" ? x - w / 2 : (l.al === "end") !== rtl ? x - w : x;
        if (l.un) c.fillRect(x0, y + px * 0.48, w, Math.max(1, px / 15));
        if (l.st) c.fillRect(x0, y, w, Math.max(1, px / 15));
      });
    } else if (i.kind === "todo") {
      font(i, 1, true);
      c.fillText(i.text || "To-do", i.x + 16, i.y + 24);
      font(i);
      const row = rowHeight(px);
      (i.checks ?? []).forEach((k, n) => {
        const y = i.y + 48 + row * (n + 0.5);
        c.strokeStyle = "#78726a";
        c.beginPath();
        c.roundRect(i.x + 16, y - 10, 20, 20, 6);
        if (k.d) c.fill();
        else c.stroke();
        c.globalAlpha = (l.op / 100) * (k.d ? 0.55 : 1);
        c.fillText(k.t, i.x + 46, y, i.w - 60);
        c.globalAlpha = l.op / 100;
      });
    } else if (i.kind === "table") {
      font(i, 1, true);
      c.fillText(i.text || "Table", i.x + 16, i.y + 24);
      const cw = (i.w - 24) / i.table!.cols.length;
      [i.table!.cols, ...i.table!.rows].forEach((r, y) => {
        font(i, 0.93, y === 0);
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
      font(i, 0.95, true);
      c.fillText(i.text || i.file?.name || (i.kind === "folder" ? "New folder" : ""), i.x + 16, i.y + bodyH / 2 - (i.url ? 10 : 0), i.w - 32);
      font(i, 0.8);
      if (i.url) c.fillText(i.url, i.x + 16, i.y + bodyH / 2 + 12, i.w - 32);
    }
    files.forEach((f, n) => {
      const y = i.y + bodyH + n * ATTACH_ROW;
      c.strokeStyle = "rgba(28,26,23,.18)";
      c.beginPath();
      c.roundRect(i.x + 8, y, i.w - 16, ATTACH_ROW - 8, 12);
      c.stroke();
      c.textAlign = "start";
      c.direction = "ltr";
      c.font = `500 13px ${family}`;
      c.fillText(f.name, i.x + 20, y + 18, i.w - 40);
    });
    c.restore();
  }
  // Tags sit on the top edge, above everything
  c.font = `500 12px ${family}`;
  c.textBaseline = "middle";
  for (const i of sorted) {
    let x = i.x + 12;
    for (const t of i.tags ?? []) {
      const w = Math.min(c.measureText(t.t).width, 160) + 16;
      if (x + w > i.x + i.w - 6) break;
      c.fillStyle = t.c === "plain" ? "#57524b" : strong[t.c];
      c.beginPath();
      c.roundRect(x, i.y - 12, w, 22, 8);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(t.t, x + 8, i.y - 0.5, w - 16);
      x += w + 4;
    }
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
