# Snapdeft design v3 ("unslop")

Supersedes the pastel / 3D-emoji / gradient look of DESIGN.md v2 on the `unslop-ui` branch.
Built with the *unslop* method by Damir Sokolovsky (@heydamir), CC BY 4.0.

## Direction
- **Product:** everyday file tools (scan, convert, compress, cut out, record, notes) that run on the user's device, with optional AI help.
- **Character:** practical, exact, quietly warm.
- **World:** a work desk — paper, a scanner bed, a phone.
- **Moments:** a real product preview (a batch of files processing), paper objects drawn in code, banner art (document, QR, credit meter, cut-out).
- **Signature:** mono "before → after" readouts, e.g. `4.8 MB → 312 KB`.

## Tokens (light / dark)
| Role | Light | Dark |
| --- | --- | --- |
| Page | #f7f5f1 | #141312 |
| Card | #ffffff | #1b1a18 |
| Raised | #f0ede8 | #252321 |
| Hairline | ink @ 9% | ink @ 8% |
| Text primary / secondary / muted | #1c1a17 / #57524b / #78726a | #eeeae4 / #a9a39a / #8a847b |
| Accent (default, user-changeable) | #c8283a | #d63a4b |

Accent presets (white text ≥ 4.5:1): crimson #c8283a, ruby #9e1830, coral #c43c3c, sunset #b9480f, amber #8f5d00, mint #0b7a5a, ocean #0b62c4, iris #4c3fd6, graphite #3f444c, or any custom colour. The colour picker shows only to signed-in users (Account/Settings).

Tool colours (flat solid tile, white line icon): scanner #c8283a, qr #2357d6, background #7442d8, compressor #0e7f74, recorder #c4470f, converter #0b6f94, pdf-editor #b8306f, notes #8a6200.

- Type: Geist / SF Pro / Roboto Flex. Weights 400–600, no 700+. Sentence case, no uppercase tracked labels.
- Radius: 6 tags, 10 controls, 16 cards, 20 panels/banners.
- Icons: one line set (lucide on web, SF Symbols on iOS, Material Symbols Rounded on Android), stroke ~1.75. No emoji in UI.
- No gradients, glows, coloured shadows or blobs. Shadows neutral and small.
- Logo: the same mark, flat — solid accent tile, white D + AI sparkle. No gradient, no animation.
- Desktop gutters: 5% of the viewport (`wrap` utility). Phones 20, tablets 32.

## Motion
One curve `cubic-bezier(0.22, 1, 0.36, 1)`; 120–180 ms feedback, 300–500 ms entrances, rise 8 px.
Allowed loops are ones that show something real: a file being processed, a scan line, a recording level, a slow formats ticker, progress fills. Scroll reveals on sections and grids. Skeletons + a thin top progress bar for loading. Everything off with Reduce Motion.

## Banners (dashboard-driven, same `promos` config)
Rounded 20 card, one per screen on desktop, swipeable on phones, auto-advance 6 s.
`tone`: `red` = accent fill, `dark` = ink fill, any pastel tone = plain card with hairline.
`emoji` key → a small code-drawn art (doc/QR/credit meter/compress bars/cut-out/to-do list) or a line icon — never a 3D emoji.

## Copy
Plain, specific, no exclamation marks, no trailing periods on short strings, no hype. AI features are marked with the sparkle + "AI" in the accent colour.
