# Snapdeft

Everyday file tools that run on the device: PDF scanner, PDF Studio, QR and barcodes, background
remover, compressor, voice recorder, image converter, notes and to-dos. AI features are optional and
use credits.

| Folder | What | Needs |
|---|---|---|
| `web/` | Website, tools, API and the admin dashboard (`/manage`) — Next.js | Node 22+ |
| `ios/` | iPhone and iPad app, widgets, share extension — SwiftUI | a Mac with Xcode 26, XcodeGen |
| `android/` | Android app and widgets — Kotlin, Compose | JDK 21, Android SDK 36 |
| `docs/` | API, brand, design and product spec | |

## Run it

```bash
cd web && npm ci && cp .env.example .env.local   # set both SNAPDEFT_DEV_AUTH values to 1 to try it without Firebase
npm run dev
```

```bash
cd android && ./gradlew assembleDebug
```

```bash
cd ios && bash scripts/ci-build.sh
```

GitHub Actions builds all three. The iOS run uploads an **unsigned** `Snapdeft-unsigned.ipa`: sign it with
your own Apple account (for example with Sideloadly) before it can be installed.

## Before going live

1. Firebase project: web keys and the service account (`web/.env.example`), plus `google-services.json`
   and `GoogleService-Info.plist` in the apps. These files are never committed.
2. `SNAPDEFT_ENCRYPTION_KEY`, `SNAPDEFT_ANALYTICS_SALT`, `SUPER_ADMIN_EMAILS`, your domain and `PASSKEY_*`.
3. In `/manage`: AI provider keys, and Paddle or Stripe keys and prices.
4. App Store Connect and Play Console: the subscription products listed in `docs/API.md`.
5. Have a lawyer read the privacy policy and terms.
