# Snapdeft — Brand & Design Tokens

**Name:** Snapdeft · **Tagline:** *Everyday tools, done in a snap.* · **Promise:** *Your files stay yours.*

**Look:** red & black. Bold black surfaces, a vivid red accent, and a dark-red → light-red gradient.

Snapdeft is a privacy-first, all-in-one utility app: scan & PDF, QR & barcode, background remover,
file/video compressor, voice recorder with transcription, and image converter.

## Logo

The mark is a bold geometric **"D"** with a white **lens** in its counter, on a black tile — it reads
as a camera lens (scan), a record button (voice) and a "focus" dot at the same time. Flat, three
colours (black, red, white), legible at 16 px.

| File | Use |
|---|---|
| `brand/snapdeft-icon.svg` | Rounded black tile, red D, white lens — website, docs, social |
| `brand/snapdeft-icon-square.svg` | Full-bleed square — iOS AppIcon source (iOS applies its own mask) |
| `brand/snapdeft-icon-dark.svg` | Dark-appearance app icon (pure black, brighter red #FF3B52) |
| `brand/snapdeft-icon-red.svg` | Alternate: red tile, white D, black lens (marketing only) |
| `brand/snapdeft-mark-red.svg` / `-white.svg` / `-mono.svg` | Mark only (transparent) |
| `brand/exports/*.png` | Rasters for App Store, Play Store, favicons, adaptive icon, OG image |

Geometry (1024-unit canvas, `fill-rule="evenodd"`):

```
D:    M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272Z
      M418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z
Lens: circle cx=508 cy=512 r=64
```

Android adaptive icon: background `#0B0B0C`, foreground = red D (#E5243B) + white lens scaled to 78%
around the centre (fits the 66 dp safe zone); monochrome layer = mark in a single colour.
In-app, the D follows the user's chosen colour; store icons always use brand red.

Clear space = the lens diameter on every side.

## Colour — red & black

| Token | Light | Dark | Notes |
|---|---|---|---|
| `red` (brand / default accent "crimson") | `#E5243B` | `#FF3B52` | Primary |
| `red-deep` (gradient start) | `#7A0A16` | `#7A0A16` | = accent mixed 52% with black |
| `red-light` (gradient end) | `#FF8A92` | `#FF8A92` | = accent mixed 42–55% with white |
| `spark` | `#FF8A92` | `#FF6B78` | Loader lens, small highlights |
| `black` | `#0B0B0C` | — | Hero bands, icon tile, store badges |
| `ink` | `#0B0B0C` | `#F5F3F3` | Primary text |
| `ink-2` | `#57545A` | `#AAA5A7` | Secondary text |
| `paper` | `#F7F6F6` | `#070708` | App background (dark is near-black) |
| `surface` | `#FFFFFF` | `#121213` | Cards |
| `line` | `#E8E5E5` | `#29272A` | Hairlines |
| `success` | `#0F9F74` | `#3DD9A4` | |
| `warning` | `#B87800` | `#FFC24D` | |
| `danger` | `#D81D36` | `#FF5468` | |

**Signature gradient:** `linear-gradient(135deg, red-deep 0%, accent 52%, red-light 100%)`. The deep and
light stops are *derived from the current accent* (mix with black / white), so the gradient works
for every preset and for a user's custom colour. Use it on: primary buttons (slowly panning, 8 s
loop), tool icon tiles, hero headline highlight text, progress rings, the loader arc, and big
promo bands on black. Don't put long body text on it.

### User-selectable colour themes (all platforms, same order & ids)

| id | Name | Hex |
|---|---|---|
| `crimson` | Crimson (default) | `#E5243B` |
| `ruby` | Ruby | `#A3122A` |
| `coral` | Coral | `#F2525A` |
| `sunset` | Sunset | `#F2601E` |
| `amber` | Amber | `#D98E00` |
| `mint` | Mint | `#0FA57A` |
| `ocean` | Ocean | `#0A84FF` |
| `iris` | Iris | `#5B4DFF` |
| `graphite` | Graphite | `#4A4F57` |
| `custom` | Your colour | any `#RRGGBB` the user picks (stored separately as `accentCustom`) |

Text/icons on an accent use white, or near-black when the accent is light (WCAG relative
luminance > 0.42). Android additionally offers `dynamic` (Material You, Android 12+).
Appearance: `system` (default) · `light` · `dark`.

## Type

- Web: Geist Sans (UI) + Geist Mono (numbers/codes); tight tracking on display sizes (−2% to −3%).
- iOS: SF Pro (system), `.rounded` design for numerals/timers; Dynamic Type everywhere.
- Android: system Roboto Flex via Material 3 type scale; respect font scale.
- Arabic: system Arabic faces (SF Arabic / Noto Naskh Arabic); full RTL mirroring.

Scale (pt/sp): Display 40/34 · Title 28 · Headline 22 · Body 17 (iOS) / 16 · Caption 13 · Micro 11.

## Shape, depth, glass

- Radii: 8 (chips) · 14 (controls) · 18 (rows) · 24 (cards) · 28 (sheets) · full (pills). iOS uses continuous corners.
- Glass is an accent, not a theme: use it for floating chrome only — nav bars, tab bar, floating
  action buttons, the tool picker sheet, Dynamic Island-like progress pills. Content cards stay solid.
  - iOS 26+: Liquid Glass (`.glassEffect`, `GlassEffectContainer`, `.buttonStyle(.glass)`).
  - Android: translucent surface (`surface` at 72% + blur on API 31+ via `RenderEffect`), else solid.
  - Web: `backdrop-filter: blur(20px) saturate(160%)` over `surface` at 70%, 1px inner highlight.
- Shadows: soft and tinted with the accent at 10–16% opacity; never pure black.

## Motion

- Springs everywhere (iOS `.smooth`/`.bouncy`, Compose `spring(dampingRatio = 0.8f)`, web `motion` springs).
- Durations: micro 120 ms · standard 220 ms · emphasised 380 ms. Respect Reduce Motion on all platforms.
- **Loading:** the *Snapdeft lens loader* — the spark lens pulses (scale 0.82↔1.0) while a 270° arc
  painted with the signature gradient orbits the D. Lists use a soft shimmer skeleton.
- **Loops (keep them slow and calm):** dark-red/red/light-red "aurora" blobs drifting (20 s), the
  signature gradient panning across primary buttons and headline text (8 s), a conic gradient ring
  rotating around hero devices/cards (14 s), ripple rings on "live" dots, glow pulse on the main CTA,
  the Dynamic Island demo cycling states, recording waveform bars, scanning beam sweeping the
  camera frame, breathing glow on the record button, floating hero device (6 s).
- **Success:** check draw-on + haptic success + confetti burst of 8 light-red dots (once, subtle).

## Haptics

| Event | iOS | Android |
|---|---|---|
| Toggle / picker change | `.selection` | `HapticFeedbackConstants.CLOCK_TICK` / `SEGMENT_TICK` |
| Code detected / capture | `.impact(.rigid)` | `CONFIRM` |
| Task finished / saved | `.success` | `CONFIRM` |
| Error / limit reached | `.error` | `REJECT` |
| Record start/stop | `.impact(.heavy)` | `LONG_PRESS` |

Users can turn haptics off in Settings (on by default).

## Voice & tone

Short, friendly, plain words. Verbs on buttons ("Scan", "Compress", "Save to iCloud").
Always say where a file goes: *"Saved to iCloud Drive › Snapdeft"*, *"Kept in this browser only"*.
