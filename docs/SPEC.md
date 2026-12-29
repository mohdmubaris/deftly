# Snapdeft — Product Spec

One app, six everyday tools, zero file hoarding. Website + iOS + Android (+ PC "coming soon").

## Principles

1. **Two taps to done.** Every tool opens straight into its main action (camera, picker or record button).
2. **Your files stay yours.** Snapdeft never stores user files on its servers.
   - iOS: files are saved **on the device** (Files › On My iPhone › Snapdeft) or in the user's **iCloud Drive › Snapdeft**. History metadata may sync through the user's own iCloud (CloudKit private database).
   - Android: files are saved **on the device** (app storage, Gallery/Downloads, or any folder the user picks with the system picker — including cloud providers they have installed).
   - Web: results can be kept **only in this browser's storage** (IndexedDB). Clearing browser/site data deletes them. Users can turn this off and just download.
   - AI features (chat with PDF, enhanced OCR, transcription, summaries, AI backgrounds, price lookup, web background removal) send the needed content to the Snapdeft API, which forwards it to the configured AI provider **for processing only** and keeps nothing. Usage counters (number of requests per day) are the only thing recorded.
3. **Works without an account.** All on-device tools work signed-out. Signing in (Apple, Google, or email + password) unlocks AI features, device push registration and settings sync of theme. Account deletion is available in-app (App Store 5.1.1(v) / Play policy) and on the web at `/account/delete`.
4. **Accessible to everyone.** Dynamic Type / font scale, VoiceOver/TalkBack labels, 44 pt targets, contrast ≥ 4.5:1, Reduce Motion, full **English + Arabic (RTL)**.

## Tools (ids are shared across all platforms and the API)

| id | Web slug | Name | Core (on-device) | Pro touches (AI / API) |
|---|---|---|---|---|
| `scanner` | `/tools/pdf-scanner` | **Scan & PDF** | Scan with edge detection & auto-crop, multi-page PDF, OCR (EN; AR where the OS supports it), sign (draw/type), compress, merge, split/reorder, images→PDF, password-protect (iOS/Android) | **Chat with this PDF**, **Arabic/English enhanced OCR**, **auto-fill PDF forms** from a local "My details" profile |
| `qr` | `/tools/qr-barcode` | **QR & Barcode** | Live scan (QR, EAN-13/8, UPC, Code128, DataMatrix, PDF417), scan from photo, generate (URL, text, contact, email, phone, **Wi-Fi**), colours + logo, **scan history with notes** (local) | **Price check from barcode** (product lookup + store offers/links) |
| `background` | `/tools/background-remover` | **Background Remover** | On-device subject lift (iOS Vision, Android ML Kit), transparent PNG, **one-tap product shot** (white/colour backdrop + soft shadow, square 1:1, centred), **batch** editing | **AI-generated backgrounds** from a prompt / style presets; server removal on web |
| `compressor` | `/tools/compressor` | **Compressor** | Video, image and PDF compression with presets **"Fit under 16 MB (WhatsApp)"**, "Email 25 MB", "Small", "Custom size", **batch** queue, before/after size | — |
| `recorder` | `/tools/voice-recorder` | **Voice Recorder** | Record with live waveform, pause/resume, background recording, bookmarks, on-device transcription where available | **Transcription with speaker labels**, **AI summary + action items**, export to Notes / Docs (share sheet, .txt/.md/.pdf/.docx on web) |
| `converter` | `/tools/image-converter` | **Image Converter** *(extra)* | HEIC/PNG/JPG/WebP conversion, resize presets (Instagram post/story, WhatsApp DP, passport 35×45 mm), strip location metadata, batch | — |

### Extras that make it better (all platforms unless noted)
- **Universal search / command palette** (⌘K on web; pull-down search on mobile) across tools and local history.
- **Recents** strip on Home (local only).
- **App Lock** with Face ID / Touch ID / device biometrics (mobile).
- **Share into Snapdeft** (iOS Share Extension later; Android share target) — "Compress", "Remove background", "Make PDF".
- **Siri / Shortcuts / App Intents** (iOS) and **App Shortcuts** (Android long-press icon).
- **Smart presets** remembered per tool; **offline** — every core tool works without internet.
- **Action items → Reminders** (iOS EventKit) / Calendar intent (Android).

## Platform features

| Feature | iOS (Swift 6, SwiftUI, iOS 26+, built with the latest Xcode/SDK) | Android (Kotlin, Compose, Material 3 Expressive, minSdk 26, target/compile 36) | Web (Next.js) |
|---|---|---|---|
| Auth | Sign in with Apple, Google Sign-In, email/password (Firebase Auth) | Credential Manager Google, Apple via Firebase OAuth, email/password | Firebase Auth: Google popup, Apple popup, email/password, reset, verify |
| Glass | Liquid Glass tab bar, toolbars, floating buttons | Translucent blurred chrome (API 31+) | `backdrop-filter` nav, dock, sheets |
| Widgets | Home (S/M/L), Lock Screen, StandBy, **Control Center** controls (Scan QR, Record) | Glance widgets (Quick scan 2×1, Tools 4×2) | — |
| Live progress | **Live Activities + Dynamic Island** for recording, compression/export, transcription | **Live Updates** (`Notification.ProgressStyle`, Android 16) + foreground service notification | In-page progress + tab title progress |
| Push | APNs via Firebase Messaging; topics `all`, `ios` | FCM; topics `all`, `android`; channels `announcements`, `tasks` | (optional, later) |
| Local notifications | Task finished, recording reminder | Task finished | — |
| Haptics | Core Haptics / `sensoryFeedback` | `HapticFeedback` / `Vibrator` | `navigator.vibrate` where supported |
| Storage | Documents (Files app) or iCloud Drive (ubiquity container `iCloud.com.snapdeft`); SwiftData history (+ optional CloudKit sync) | App storage + MediaStore + SAF export; Room history | IndexedDB (opt-in, clearable) |
| Theme | 9 preset colours + **custom colour** (ColorPicker), System/Light/Dark | 9 presets + **custom colour** (HSV picker) + Dynamic, System/Light/Dark | 9 presets + **custom colour** (`<input type=color>`), System/Light/Dark |
| Admin | — | — | `/manage` (not linked from the site or apps) |

Identifiers: iOS bundle `com.snapdeft`, widgets `com.snapdeft.widgets`, App Group `group.com.snapdeft`,
iCloud container `iCloud.com.snapdeft`. Android applicationId `com.snapdeft`.
Deep links: `snapdeft://tool/{id}`, `snapdeft://library`, `snapdeft://settings`, and universal/app links
`https://snapdeft.com/tools/{slug}`. (`snapdeft.com` is a placeholder domain — set yours in config.)

## Information architecture (mobile)

Tab bar: **Home** · **Tools** · **Library** · **More** (+ search role tab on iOS 26). "More" is the settings hub.
- Home: greeting, big "Scan" hero button, 6 tool tiles, Recents, tip of the day.
- Tools: grid with descriptions + badges (`new`, `beta`) from remote config.
- Library: local files & history (filters: PDFs, Images, Videos, Audio, Codes) with notes and search.
- More (settings hub): Account (profile, sign in / **sign out**, change password / reset, **delete account**
  with a typed confirmation → `DELETE /api/v1/me`, then local sign-out), Appearance (System/Light/Dark,
  9 preset colours, **"Your colour"** custom picker with live preview of the dark-red → light-red gradient),
  Storage location (Device / iCloud), Haptics, App Lock, Notifications, Language, Privacy Policy, Terms,
  "Delete data on this device", About (version, licences).

## Admin dashboard (web, `/manage` — deliberately unlinked; bookmark it)

Access: only **super-admins** from server env `SUPER_ADMIN_EMAILS` (initially `mohdmubaris1@gmail.com`)
plus admins they add in the dashboard. Every request is verified server-side with the Firebase ID
token; the email must be verified.

Sections: Overview (users, AI usage today, integrations health) · Users (search, disable/enable,
delete) · Admins (add/remove; super-admins cannot be removed) · Integrations & API keys
(Anthropic, OpenAI, Deepgram, ElevenLabs, remove.bg, Photoroom, SerpApi; keys encrypted with
AES-256-GCM, shown masked, "Test" button) · Tools (enable/disable, badge) · Push notifications
(compose, audience all/iOS/Android, deep link, history) · Site settings (banner, PC "coming soon"
badge, store links, maintenance, AI daily limit, model) · Audit log.

## Remote config & limits

`GET /api/v1/config` drives tool availability, badges, banner, store links, the PC badge,
maintenance mode and limits. Apps cache it (1 h) and work offline with defaults.
