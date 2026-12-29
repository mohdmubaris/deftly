// Regenerates every brand raster from the geometry below (logo v2, see docs/DESIGN.md).
// Usage: copy into web/ (sharp lives there) and run with BRAND_OUT=../brand
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

// Brand: red → dark red gradient, black, white. No light red.
export const RED = '#E5243B', RED_DEEP = '#7A0A16', BLACK = '#0B0B0C', PAPER = '#F8F5F4', WHITE = '#FFFFFF';
// 1024-unit geometry. The "D" spans x 282–742, y 272–752 and is shifted (-28, +40) to make room for the sparkle.
export const D_PATH =
  'M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272Z' +
  'M418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z';
export const SPARKLES = [{ cx: 772, cy: 246, r: 142, o: 1 }, { cx: 884, cy: 420, r: 56, o: 0.85 }];
const sparkle = (cx, cy, r, k = 0.14) => {
  const q = r * k;
  return `M${cx} ${cy - r}Q${cx + q} ${cy - q} ${cx + r} ${cy}Q${cx + q} ${cy + q} ${cx} ${cy + r}Q${cx - q} ${cy + q} ${cx - r} ${cy}Q${cx - q} ${cy - q} ${cx} ${cy - r}Z`;
};
const GRAD = `<defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${RED}"/><stop offset="1" stop-color="${RED_DEEP}"/></linearGradient></defs>`;
const mark = (fg = WHITE) =>
  `<path fill="${fg}" fill-rule="evenodd" d="${D_PATH}" transform="translate(-28 40)"/>` +
  SPARKLES.map((s) => `<path fill="${fg}" fill-opacity="${s.o}" d="${sparkle(s.cx, s.cy, s.r)}"/>`).join('');
const svg = (inner, { bg = 'url(#t)', rx = 0, size = 1024 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}">${GRAD}` +
  (bg ? `<rect width="1024" height="1024" rx="${rx}" fill="${bg}"/>` : '') + inner + `</svg>`;

const out = process.env.BRAND_OUT || 'brand';
mkdirSync(`${out}/exports`, { recursive: true });
const files = {
  'snapdeft-icon.svg': svg(mark(), { rx: 230 }),                 // rounded tile for web / docs
  'snapdeft-icon-square.svg': svg(mark()),                       // full-bleed (iOS / Play mask it)
  'snapdeft-icon-dark.svg': svg(`<g fill="url(#t)">${mark('#FF3B52')}</g>`, { bg: '#000000' }), // iOS dark icon
  'snapdeft-icon-black.svg': svg(mark(WHITE).replace(/fill="#FFFFFF"/, `fill="${RED}"`), { bg: BLACK, rx: 230 }), // alternate
  'snapdeft-mark-red.svg': svg(mark(RED), { bg: null }),         // on light backgrounds
  'snapdeft-mark-white.svg': svg(mark(WHITE), { bg: null }),     // on red / black backgrounds
  'snapdeft-mark-mono.svg': svg(mark('#000000'), { bg: null }),  // tinted / themed icons
};
for (const [name, s] of Object.entries(files)) writeFileSync(`${out}/${name}`, s);

const png = (s, size, file) => sharp(Buffer.from(s)).resize(size, size).png().toFile(`${out}/exports/${file}`);
await Promise.all([
  png(files['snapdeft-icon-square.svg'], 1024, 'ios-appicon-1024.png'),
  png(files['snapdeft-icon-dark.svg'], 1024, 'ios-appicon-dark-1024.png'),
  png(svg(mark('#FFFFFF'), { bg: '#000000' }), 1024, 'ios-appicon-tinted-1024.png'),
  png(files['snapdeft-icon-square.svg'], 512, 'play-store-icon-512.png'),
  png(files['snapdeft-icon.svg'], 512, 'icon-512.png'),
  png(files['snapdeft-icon.svg'], 192, 'icon-192.png'),
  png(files['snapdeft-icon-square.svg'], 180, 'apple-touch-icon-180.png'),
  png(files['snapdeft-icon.svg'], 48, 'favicon-48.png'),
  png(files['snapdeft-icon.svg'], 32, 'favicon-32.png'),
  // Android adaptive foreground (mark inside the 66dp safe zone); background = the red gradient
  png(svg(`<g transform="translate(512 512) scale(0.7) translate(-512 -512)">${mark()}</g>`, { bg: null }), 432, 'android-adaptive-foreground-432.png'),
  png(svg('', {}), 432, 'android-adaptive-background-432.png'),
  // Splash artwork (white mark, transparent) for iOS launch screen / Android splash
  png(svg(mark(), { bg: null }), 512, 'splash-mark-512.png'),
]);

const tile = (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="1024" height="1024" rx="230" fill="url(#t)"/>${mark()}</g>`;
const lockup = (w, h, scale, textSize, bg, fg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${GRAD}` +
  `<rect width="${w}" height="${h}" fill="${bg}"/>${tile(h * 0.18, (h - 1024 * scale) / 2, scale)}` +
  `<text x="${h * 0.18 + 1024 * scale + h * 0.08}" y="${h / 2 + textSize * 0.35}" font-family="Segoe UI, Inter, Arial" font-weight="800" font-size="${textSize}" letter-spacing="-${textSize * 0.03}" fill="${fg}">snapdeft</text></svg>`;
await sharp(Buffer.from(lockup(1200, 360, 0.22, 170, PAPER, BLACK))).png().toFile(`${out}/exports/lockup-light.png`);
await sharp(Buffer.from(lockup(1200, 360, 0.22, 170, BLACK, '#FFFFFF'))).png().toFile(`${out}/exports/lockup-dark.png`);
// Flat share image: black, one solid red block, no glow.
const FONT = 'font-family="Segoe UI, Inter, Arial"';
const flatTile = (x, y, scale, bg, fg) => `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="1024" height="1024" rx="230" fill="${bg}"/>${mark(fg)}</g>`;
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="${BLACK}"/>
<rect x="820" width="380" height="630" fill="#C8283A"/>${flatTile(880, 185, 0.254, WHITE, '#C8283A')}
<text x="80" y="128" ${FONT} font-weight="700" font-size="44" fill="${WHITE}" letter-spacing="-1">snapdeft</text>
<text x="80" y="310" ${FONT} font-weight="700" font-size="88" fill="${WHITE}" letter-spacing="-3">Everyday tools,</text>
<text x="80" y="410" ${FONT} font-weight="700" font-size="88" fill="#E8505F" letter-spacing="-3">done in a snap.</text>
<text x="82" y="540" ${FONT} font-size="28" fill="#BDB7B9">Scan · Convert · Compress · Sign · Record</text></svg>`;
await sharp(Buffer.from(og)).png().toFile(`${out}/exports/og-image-1200x630.png`);
const feature = og.replace('width="1200" height="630"', 'width="1024" height="500" viewBox="0 0 1200 586"');
await sharp(Buffer.from(feature)).resize(1024, 500).png().toFile(`${out}/exports/play-feature-graphic-1024x500.png`);
console.log('brand exported');
