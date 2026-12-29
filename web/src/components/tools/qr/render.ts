/** Pure QR drawing helpers: a module matrix → SVG string, plus the logo geometry. */

export interface Matrix {
  size: number;
  get: (row: number, col: number) => boolean;
}

export interface RenderOptions {
  fg: string;
  bg: string;
  /** Quiet zone in modules (spec says 4). */
  margin?: number;
  /** Size of the output in px (SVG width/height). */
  px: number;
  /** Logo as an SVG fragment drawn in a 0..1 box, or a data URL image. */
  logo?: { svg?: string; href?: string } | null;
}

export const LOGO_FRACTION = 0.22;

/** The square (in modules) cleared for a centre logo, so modules don't peek through. */
export function logoBox(size: number, margin: number) {
  const total = size + margin * 2;
  const side = total * LOGO_FRACTION;
  const start = (total - side) / 2;
  return { start, side, total };
}

/** One path for all dark modules (compact, crisp edges). */
export function matrixPath(m: Matrix, margin: number, skip?: { start: number; side: number }): string {
  let d = "";
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.get(r, c)) continue;
      const x = c + margin;
      const y = r + margin;
      if (skip && x + 1 > skip.start && x < skip.start + skip.side && y + 1 > skip.start && y < skip.start + skip.side) continue;
      d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return d;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function toSvg(m: Matrix, o: RenderOptions): string {
  const margin = o.margin ?? 4;
  const box = o.logo ? logoBox(m.size, margin) : null;
  const total = m.size + margin * 2;
  const pad = box ? box.side * 0.08 : 0;
  let logo = "";
  if (box && o.logo) {
    const inner = box.side - pad * 2;
    const x = box.start + pad;
    logo = `<rect x="${box.start}" y="${box.start}" width="${box.side}" height="${box.side}" rx="${box.side * 0.2}" fill="${esc(o.bg)}"/>`;
    if (o.logo.svg) logo += `<g transform="translate(${x} ${x}) scale(${inner})">${o.logo.svg}</g>`;
    else if (o.logo.href) logo += `<image x="${x}" y="${x}" width="${inner}" height="${inner}" href="${esc(o.logo.href)}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${o.px}" height="${o.px}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${esc(o.bg)}"/>` +
    `<path fill="${esc(o.fg)}" d="${matrixPath(m, margin, box ?? undefined)}"/>` +
    logo +
    `</svg>`
  );
}

/** The Snapdeft mark, drawn in a unit box (black tile, red D, white lens). */
export const SNAPDEFT_MARK_SVG =
  `<g transform="scale(${1 / 1024})"><rect width="1024" height="1024" rx="230" fill="#0B0B0C"/>` +
  `<path fill="#E5243B" fill-rule="evenodd" d="M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272ZM418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z"/>` +
  `<circle cx="508" cy="512" r="64" fill="#FFFFFF"/></g>`;
