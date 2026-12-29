# Snapdeft design v2 (December 2026)

This applies to the website, iOS and Android. Where it differs from BRAND.md, this file wins.

## Colour
- **Signature gradient: red → dark red only.** No pink or light red anywhere.
  - Light mode: `#E5243B` (red) → `#7A0A16` (dark red), 135°.
  - Dark mode: `#FF3B52` → `#8E0E1C`.
  - Users who pick their own colour get the same treatment: their colour → that colour mixed 50% with black.
- Black `#0B0B0C` for the logo tile background in dark contexts, the hero band and the "privacy" band.
- **Pastel surfaces** around the brand red: each tool has its own pastel card colour and a 3D emoji.

| Tool | id | Pastel (light) | Pastel (dark) | 3D emoji (Fluent Emoji 3D, MIT) |
| --- | --- | --- | --- | --- |
| Scan & PDF | scanner | `#ECE6FF` lavender | `#2A2440` | Page facing up 📄 |
| QR & Barcode | qr | `#DDF5E6` mint | `#1D3328` | Mobile phone 📱 |
| Background remover | background | `#FFE6D8` peach | `#3A271D` | Scissors ✂️ |
| Compressor | compressor | `#FFF2C7` butter | `#3A321A` | Clamp 🗜️ |
| Voice recorder | recorder | `#DDEBFF` sky | `#1B2A40` | Studio microphone 🎙️ |
| Image converter | converter | `#FFE1E6` rose | `#3D1F25` | Camera with flash 📸 |

Web emoji images: `https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/<Name>/3D/<name>_3d.png`.
On iOS and Android, bundle the PNGs for these six emoji plus Sparkles, Waving hand, Party popper and Locked
in the asset catalog or drawables, from the same repository, which is MIT licensed. Credit it in the About screen.

Cards: rounded 28 px (website) or 28 pt (apps), with the pastel fill, the 3D emoji overflowing the top-right corner and a gentle float loop,
and the title bottom-left in bold. See the reference layout: big soft cards, chunky emoji, playful.

## Emotion
Use friendly emoji and copy: 👋 greeting with the person's first name, 🎉 on success, 😅 on errors, ✨ for AI, 🔒 for privacy.

## AI marker
Every AI feature shows a **4-point sparkle star** next to its label (SF Symbol `sparkle`, Material `auto_awesome`, web `<AiBadge/>`)
with "AI" in the red gradient. Free features show nothing extra. Users should be able to tell at a glance what uses AI.

## Logo v2
Rounded-square tile with the red → dark-red gradient (top-left to bottom-right), a white "S" (path in BRAND.md),
and a **white 4-point sparkle star** at the top-right of the S (the AI hint), with a smaller sparkle beside it.
The lens dot is gone. Files: `brand/snapdeft-icon.svg` and the PNG exports. Its proportions are set in `brand/scripts/export.mjs`.

## Splash screens
A red → dark-red gradient background with the white logo mark centred. The mark scales from 0.85 to 1 and the sparkle twinkles twice,
about 900 ms in total, then it fades into the app. iOS uses `UILaunchScreen` (background colour plus image), then an animated SwiftUI splash.
Android uses the SplashScreen API with an animated vector icon. On the website it shows once per browser session and is skipped when reduced motion is on.

## Header (website)
A floating, fully rounded pill header, inset from the screen edges, with glass and always rounded (not only when scrolled).

## Promo banners
A horizontal carousel of rounded 28 px cards: vivid gradient, a 3D emoji spilling out on the right, a title, a subtitle and a call to action.
Admins manage them (`settings.promos`); clients read them from `GET /api/v1/config` → `promos`.

## Free vs AI, and plans
- **Every tool is free, with no limit, when it runs on the device.** Only AI features use **AI credits**.
- 1 credit is sold to cover $0.003 of provider cost. Defaults per action: text AI and a scanned page 1, transcription 2 a minute,
  AI background 5, AI cutout 8 (35 with shadow or relight), shop price search 9. Long texts cost 1 for about every 25 pages.
  The table is in `web/src/lib/ai-pricing.ts`; admins edit it under Tools & AI, which also shows the profit per plan.
- Free AI has a shared daily limit for everyone together (`limits.freePoolPerDay`), so free use can never cost more than a fixed amount.
- The plans below are the defaults. Admins can edit them, and clients read them from `/api/v1/config` → `plans`.

| Plan | Price | AI credits | Extras |
| --- | --- | --- | --- |
| Free | $0 | 3 a day | All tools, unlimited on-device |
| Plus | $2.99/mo or $23.99/yr | 300 a month | Recordings up to 2 h, batch AI backgrounds |
| Pro | $6.99/mo or $54.99/yr | 1,000 a month | Recordings up to 4 h, priority processing, early features |

Store product IDs: `snapdeft.plus.monthly`, `snapdeft.plus.yearly`, `snapdeft.pro.monthly`, `snapdeft.pro.yearly`
(StoreKit 2 / Google Play Billing). Say "AI credits" the same way everywhere, including the tool screens, plans, FAQ and store listing.

## App permissions screen (iOS and Android)
More → **Permissions** lists Camera, Microphone, Photos, Notifications and Speech recognition (iOS) with a live status,
a one-line reason for each and an "Open Settings" button. Ask for a permission only at the moment a tool needs it, with a short explanation screen first.
