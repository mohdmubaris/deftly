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

/** The Snapdeft mark in a unit box: red tile, white S and sparkles. */
export const SNAPDEFT_MARK_SVG =
  `<g transform="scale(${1 / 1024})"><rect width="1024" height="1024" rx="230" fill="#C8283A"/>` +
  `<path fill="#FFFFFF" d="M632 312H409A147 147 0 0 0 409 606H555A39 39 0 0 1 555 684H302Q274 684 274 712V764Q274 792 302 792H555A147 147 0 0 0 555 498H409A39 39 0 0 1 409 420H632Q660 420 660 392V340Q660 312 632 312ZM772 104Q791.9 226.1 914 246Q791.9 265.9 772 388Q752.1 265.9 630 246Q752.1 226.1 772 104ZM884 364Q891.8 412.2 940 420Q891.8 427.8 884 476Q876.2 427.8 828 420Q876.2 412.2 884 364Z"/></g>`;
