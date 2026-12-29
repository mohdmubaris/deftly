# Snapdeft API (v1)

Served by the Next.js app in `web/` (route handlers). Base URL: `https://snapdeft.com` (placeholder;
apps read it from build config: iOS `Info.plist` key `SnapdeftAPIBaseURL`, Android `BuildConfig.API_BASE_URL`).

## Conventions

- JSON in / JSON out (UTF-8) unless noted. Times are ISO-8601 UTC.
- **Auth:** `Authorization: Bearer <Firebase ID token>` (get it from Firebase Auth `getIdToken()`).
  Endpoints marked 🔒 require it.
- **Errors:** non-2xx with body `{ "error": { "code": "<code>", "message": "<human text>" } }`.

| HTTP | code | Meaning |
|---|---|---|
| 400 | `invalid_request` | Body failed validation (message says which field) |
| 401 | `unauthorized` | Missing/invalid/expired token |
| 403 | `forbidden` / `tool_disabled` / `email_not_verified` | Not allowed / tool switched off in admin |
| 404 | `not_found` | |
| 413 | `payload_too_large` | Upload over the limit in `/config` |
| 429 | `rate_limited` | Daily AI quota reached (`Retry-After` header in seconds) |
| 502 | `provider_error` | The AI/lookup provider failed |
| 503 | `provider_not_configured` / `maintenance` / `backend_not_configured` | Feature unavailable right now |

Clients should show the `message` and degrade gracefully (e.g. fall back to on-device features).
Every AI request counts as 1 toward `limits.aiRequestsPerDay` (per user, UTC day).

---

## Public

### `GET /api/v1/config`
```json
{
  "tools": {
    "scanner":    { "enabled": true, "badge": null },
    "qr":         { "enabled": true, "badge": null },
    "background": { "enabled": true, "badge": "new" },
    "compressor": { "enabled": true, "badge": null },
    "recorder":   { "enabled": true, "badge": null },
    "converter":  { "enabled": true, "badge": "new" }
  },
  "features": {
    "aiChat": true, "aiOcr": true, "aiFormFill": true, "transcription": true,
    "summaries": true, "aiBackgrounds": false, "priceCheck": true, "remoteBackgroundRemoval": false
  },
  "banner": { "enabled": false, "text": "", "url": null },
  "links": { "appStore": null, "playStore": null },
  "pcComingSoon": true,
  "maintenance": false,
  "limits": { "aiRequestsPerDay": 50, "maxUploadMb": 25, "maxPdfChars": 400000 },
  "minAppVersion": { "ios": "1.0.0", "android": "1.0.0" }
}
```
`features.*` is `true` only when the admin enabled the feature **and** its provider key is configured.
`badge` is `null | "new" | "beta" | "soon"`.

---

### `POST /api/v1/newsletter`
Body `{ email, source? }`. Always `{ ok: true }` for a valid address, whether or not it was already on the list. 5 per minute per address.

### `POST /api/v1/newsletter/unsubscribe`
Body `{ id, token }` from the link in each email.

### `POST /api/v1/collect`
Anonymous, cookieless usage counters. `204`. See `src/lib/server/analytics/aggregate.ts` for the schema.

### Passkeys
`POST /passkeys/login/options`, `POST /passkeys/login/verify` (public); `POST /passkeys/register/options`, `POST /passkeys/register/verify`, `GET|DELETE /passkeys` (🔒).

## Billing

| Route | Who | What |
|---|---|---|
| `GET /billing/status` | anyone; 🔒 for `subscription` | What's on sale, plus the caller's plan, renewal date and where to manage it |
| `POST /billing/checkout` | 🔒 | `{ plan, interval }` or `{ product: "credits" }` → a Stripe address or a Paddle transaction |
| `GET /billing/receipts` | 🔒 | The caller's payment receipts, newest first; `?id=` returns one |
| `POST /billing/portal` | 🔒 | Address of the page to change or cancel |
| `POST /billing/apple/verify`, `/google/verify` | 🔒 | The apps send the store's proof of purchase; the server confirms it with the store |
| `POST /billing/{stripe,paddle}/webhook`, `/apple/notifications`, `/google/rtdn` | the provider | Signature-checked, handled once |

## Account 🔒

### `GET /api/v1/me`
`{ "uid": "…", "email": "…", "emailVerified": true, "isAdmin": false, "usage": { "aiRequestsToday": 3, "aiRequestsPerDay": 50 } }`

### `DELETE /api/v1/me`
Deletes the Firebase Auth user, their profile document, usage counters and registered devices.
`{ "ok": true }`. Clients then sign out and wipe local account state (files stay on the device).

### `GET /api/v1/reminders` — reminders set on boards
Signed in. `{ "reminders": [{ "id", "board", "name", "title", "at" }] }`, `at` in milliseconds, soonest first. The apps keep them as local alarms, open `/boards?b={board}` on tap, and ask again when they open or when a quiet push with `data.type = "reminders"` arrives.
`PUT` with `{ boards: [{ board, name, u, items: [{ id, title, at }] }] }` replaces the reminders of those boards.

### `POST /api/v1/devices` — register for push
Body `{ "token": "<FCM token>", "platform": "ios" | "android" | "web", "locale": "en", "appVersion": "1.0.0" }`
→ `{ "ok": true, "topics": ["all", "ios"] }` (server subscribes the token to topics `all` and the platform).

### `DELETE /api/v1/devices`
Body `{ "token": "…" }` → `{ "ok": true }`.

---

## AI 🔒

### `POST /api/v1/ai/pdf-chat` — chat with a PDF (streams)
Body:
```json
{
  "documentName": "lease.pdf",
  "documentText": "[Page 1]\n…\n[Page 2]\n…",
  "messages": [ { "role": "user", "content": "When does the lease end?" } ]
}
```
- `documentText` ≤ `limits.maxPdfChars`; prefix each page with `[Page N]` so answers can cite pages.
- `messages`: 1–20 items, alternating, last one `user`, each ≤ 4,000 chars.

Response: `200 text/plain; charset=utf-8`, **chunked stream** of the answer text (read incrementally:
iOS `URLSession.bytes(for:)`, Android OkHttp `source().readUtf8Line()`/buffer loop, web `ReadableStream`).

### `POST /api/v1/ai/ocr` — enhanced Arabic/English OCR
Body `{ "image": "<base64>", "mediaType": "image/jpeg" | "image/png" | "image/webp", "languages": ["ar","en"] }`
(decoded image ≤ 5 MB; downscale to ≤ 2000 px long edge first) →
`{ "text": "…", "language": "ar" | "en" | "mixed" | "other" }`. Text keeps reading order and line breaks;
Arabic stays in logical order.

### `POST /api/v1/ai/form-fill` — suggest values for PDF form fields
Body:
```json
{
  "fields": [ { "name": "Text1", "label": "Full name", "type": "text" },
              { "name": "Check3", "label": "UAE resident", "type": "checkbox" },
              { "name": "Dropdown2", "type": "dropdown", "options": ["Male","Female"] } ],
  "profile": { "fullName": "…", "email": "…", "phone": "…", "address": "…", "nationality": "…" }
}
```
→ `{ "values": { "Text1": "…", "Check3": true } }` — only fields it is confident about; never invents data
missing from the profile. Max 200 fields. The profile lives on the device and is sent only for this call.

### `POST /api/v1/ai/transcribe` — transcription with speaker labels
`multipart/form-data`: `audio` (m4a, mp3, wav, webm, ogg, mp4; ≤ `limits.maxUploadMb`),
optional `language` (`auto` default, or BCP-47 like `en`, `ar`), optional `diarize` (`true` default).
→
```json
{ "text": "…", "language": "en", "durationSec": 312.4,
  "segments": [ { "speaker": "Speaker 1", "start": 0.0, "end": 4.2, "text": "…" } ] }
```
`speaker` is `null` when the provider can't label speakers.

### `POST /api/v1/ai/summarize` — summary + action items
Body `{ "transcript": "…", "kind": "meeting" | "lecture" | "note", "segments": [ … optional … ] }`
(transcript ≤ 200,000 chars) →
```json
{ "title": "Q3 launch sync", "summary": "…", "keyPoints": ["…"],
  "actionItems": [ { "task": "Send the budget", "owner": "Speaker 2", "due": "Friday" } ],
  "language": "en" }
```
Output language matches the transcript.

### `POST /api/v1/ai/remove-background`
`multipart/form-data`: `image` (jpeg/png/webp ≤ 12 MB) → `200 image/png` (transparent). Used by the
website; mobile apps do this on-device and only call it as a fallback.

### `POST /api/v1/ai/generate-background`
Body `{ "prompt": "marble table, soft morning light", "style": "studio" | "nature" | "luxury" | "minimal" | "festive", "size": "1024x1024" | "1024x1536" | "1536x1024" }`
→ `{ "image": "<base64 png>", "mediaType": "image/png" }`. Clients composite the cut-out subject on top.

### `GET /api/v1/barcode/lookup?code=6291041500213`
→
```json
{ "code": "6291041500213", "format": "ean13", "valid": true,
  "product": { "name": "…", "brand": "…", "imageUrl": "https://…", "category": "…" },
  "offers": [ { "store": "…", "price": 12.5, "currency": "AED", "url": "https://…" } ],
  "searchLinks": [ { "store": "Google Shopping", "url": "https://…" }, { "store": "Amazon.ae", "url": "…" },
                   { "store": "noon", "url": "…" } ] }
```
`product` may be `null`; `searchLinks` is always present for valid codes. Counts toward the AI quota only
when a paid price provider is used.

---

## Push payloads (FCM)

```json
{ "notification": { "title": "New: AI backgrounds", "body": "Turn any photo into a product shot." },
  "data": { "type": "broadcast", "campaignId": "c_123", "deeplink": "snapdeft://tool/background" } }
```
Android channel ids: `announcements` (push), `tasks` (local progress/finished). iOS: `sound: default`,
`mutable-content: 1`.

## Admin (web only, 🔒 + admin)

`/api/admin/me`, `/api/admin/stats`, `/api/admin/users`, `/api/admin/admins`, `/api/admin/integrations`
(+ `/test`), `/api/admin/config`, `/api/admin/notifications`, `/api/admin/audit`. Not for mobile apps.


### Payments, newsletter and analytics
`GET|PUT|DELETE /api/admin/billing` (keys come back masked), `GET|DELETE /api/admin/subscribers` (`?format=csv|xlsx` downloads, logged), `GET /api/admin/analytics`, `/analytics/live`, `/analytics/export?format=csv|xlsx`.
