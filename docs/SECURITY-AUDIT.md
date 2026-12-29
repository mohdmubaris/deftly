# Security audit: Snapdeft, 29 December 2026

Scope: `web/` (site, API, admin), `android/`, `ios/`, `.github/`. Target: OWASP ASVS level 2.
Fixes were applied straight away because the owner asked for "audit and fix everything".
This is a code review with local tests, not a penetration test of a live system.

## Summary

No secrets are in the repository or its history, the API keys never reach a browser or an app, and every
admin endpoint checks the signed-in person on the server. The most serious problem was account
pre-hijacking through passkeys. It is fixed.

Critical 0 · High 2 · Medium 7 · Low 4, all fixed. Six items need the owner (below).

## Threat model

- **Worth stealing:** AI and payment keys, admin access, paid plans and credits, subscriber emails, private files on phones.
- **Who:** anonymous visitors, signed-in people avoiding payment, an admin going beyond their role, other apps on the same phone.
- **Likely paths:** taking over an account by its email, faking a purchase, running up the AI bill, malicious documents.

## Findings

| # | Severity | Finding | Where (`web/src/` unless noted) | Standard | Checked by |
|---|---|---|---|---|---|
| 1 | High | A passkey could be added to an account with an unverified email. An attacker could sign up with someone's address (even the owner's) and keep access after the real person signs in | `app/api/v1/passkeys/register/*` | CWE-287, ASVS V2 | unit test |
| 2 | High | After going live, a purchase with a test card in the payment sandbox still granted a real plan | `lib/server/billing/paddle.ts`, `stripe.ts` | CWE-840, API6 | unit test (Paddle) |
| 3 | Medium | The length of an audio file was taken from the client, and the correction was dropped when credits ran out, giving free transcription | `app/api/v1/ai/transcribe/route.ts`, `lib/server/quota.ts` | CWE-770, LLM10 | unit test |
| 4 | Medium | Request size limits trusted `Content-Length`, so a chunked request could fill the memory | `lib/server/http.ts`, `upload.ts`, webhooks, `collect` | CWE-770, API4 | unit test, live request: 413 |
| 5 | Medium | An added admin could disable or delete an owner account | `app/api/admin/users/route.ts` | CWE-269, API5 | code review |
| 6 | Medium | Scripts were allowed from jsDelivr, which serves any npm package, and the text recognition engine loaded from it | `next.config.ts`, `components/tools/scanner/ocr.tsx` | CWE-829, A08 | live page: engine loads from our site |
| 7 | Medium | A disabled account could keep using paid AI for up to an hour | `app/api/v1/ai/*`, `barcode` | CWE-613 | code review |
| 8 | Medium | Android accepted `file://` paths and its own private files from other apps | `android/.../MainActivity.kt` | CWE-441, MASVS-PLATFORM | code review |
| 9 | Medium | Packages with known vulnerabilities (`grpc-js`, `unzipper`, `uuid`) | `web/package.json` | CWE-1395, A06 | `npm audit`: 0 |
| 10 | Low | Any signed-in person could unregister another person's device if they knew its push token | `app/api/v1/devices/route.ts` | CWE-639, API1 | unit test |
| 11 | Low | Deleting an account with an unconfirmed address could unsubscribe someone else from the newsletter | `app/api/v1/me/route.ts` | CWE-639 | code review |
| 12 | Low | Filling the rate-limit table reset everyone's limits | `lib/server/rate-limit.ts` | CWE-799 | unit test |
| 13 | Low | The Google key file could choose which server receives the sign-in request | `lib/server/billing/google.ts` | CWE-918 | code review |

## Needs a decision or a live setup

- **Payment settings:** any admin can change the gateway and its keys. Limiting this to owners is safer, but changes what added admins can do.
- **Inline scripts:** the content policy still allows them, because pages are pre-built and can't carry a per-request nonce.
- **Rate limits** are kept per server instance. Put a shared limit (Cloud Armor or similar) in front.
- **Firebase sign-in, passkeys, stores and payment providers** were reviewed in code but not run against real accounts.
- **GitHub Actions** has not run yet: the account's billing blocks every job. The Security workflow is written but untested, and the iOS app has never been compiled.
- **Certificate pinning and root detection** are not used in the apps. For this kind of app that's a reasonable choice.

## Coverage

| Area | State |
|---|---|
| Sign-in, sessions, roles, object access | inspected |
| Input, injection, file handling, HTML clean-up | inspected (`sanitize.ts` rebuilds HTML from an allowlist) |
| Payments and webhooks | inspected (signatures, replay, account binding) |
| AI features | inspected (keys on the server only, credits, prompt separation) |
| Secrets and history | scanned, all branches |
| Android | manifest, intents, storage, network inspected |
| iOS | configuration, keychain use, web view inspected; not every file read |
| Desktop app, containers, Kubernetes | not applicable |
| Cloud project, DNS, live server | not assessed, nothing is deployed |

## Checklist for the owner

- [ ] Create new values for `SNAPDEFT_ENCRYPTION_KEY` and `SNAPDEFT_ANALYTICS_SALT` in the host's secret manager
- [ ] Set `SUPER_ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL`, `PASSKEY_*` and `TRUSTED_PROXY_HOPS`
- [ ] Deploy `firebase/firestore.rules` (denies all direct access)
- [ ] In Firebase: turn on email enumeration protection, a 12-character password minimum, and App Check
- [ ] Turn on two-step sign-in for the owner's Google, GitHub, Apple, Paddle or Stripe accounts
- [ ] Set spending limits and alerts at each AI provider
- [ ] Set SPF, DKIM and DMARC for the domain
- [ ] Protect the main branch and require the Web and Security checks
- [ ] Remove the payment sandbox keys from `/manage` after going live
- [ ] Test restoring a Firestore backup
