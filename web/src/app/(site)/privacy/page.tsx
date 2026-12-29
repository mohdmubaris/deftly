import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { legal, legalAddress, licenseFull } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Snapdeft handles your data. Your files stay on your device, in your iCloud Drive or in your browser — never on our servers.",
  alternates: { canonical: "/privacy" },
};

const TOC = [
  { id: "summary", label: "The short version" },
  { id: "files", label: "Your files" },
  { id: "collect", label: "What we collect" },
  { id: "ai", label: "AI features" },
  { id: "processors", label: "Service providers" },
  { id: "browser", label: "Browser storage" },
  { id: "push", label: "Notifications" },
  { id: "permissions", label: "App permissions" },
  { id: "retention", label: "How long we keep data" },
  { id: "rights", label: "Your rights & choices" },
  { id: "delete", label: "Deleting your account" },
  { id: "security", label: "Security" },
  { id: "transfers", label: "International transfers" },
  { id: "children", label: "Children" },
  { id: "changes", label: "Changes" },
  { id: "contact", label: "Contact" },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      toc={TOC}
      intro={
        <p className="!text-ink">
          <strong>Your files stay yours.</strong> Snapdeft never stores your documents, photos, videos, recordings, transcripts or scan history on our servers. On iPhone they are
          saved on your device or in <strong>your own iCloud Drive</strong>. On Android they are saved on your device or in a location you choose. On the website they are kept
          only in <strong>your browser</strong> if you turn that on — and <strong>clearing your browser&apos;s data deletes them</strong>.
        </p>
      }
    >
      <p>
        This policy explains what information {legal.businessName} (&ldquo;Snapdeft&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) handles when you use the Snapdeft website at{" "}
        {site.url.replace(/^https?:\/\//, "")}, the Snapdeft iPhone app and the Snapdeft Android app (together, the &ldquo;Service&rdquo;), and the choices you have. We are the
        controller of the personal data described here. {legal.businessName} is a {legal.legalForm.toLowerCase()} owned by {legal.owner}, operating under {licenseFull} in
        {" "}{legalAddress}. It provides and bills for Snapdeft.
      </p>

      <h2 id="summary">1. The short version</h2>
      <ul>
        <li>You can use every on-device tool without an account. We don&apos;t see what you scan, compress, convert or record.</li>
        <li>If you create an account, we keep only what&apos;s needed to run it: your email, name, profile picture (if your sign-in provider shares one), sign-in method and a user ID.</li>
        <li>AI features (chat with PDF, AI text recognition, form auto-fill, transcription, summaries, AI backgrounds, cloud background removal, price check) only run when you tap them. The content you choose is sent securely to process your request and is not stored by us afterwards.</li>
        <li>If you share a board, its text and layout pass through our live service so others can work on it with you, until you stop sharing. Boards you don&apos;t share stay with you.</li>
        <li>No advertising, no selling or renting of your data, no third-party tracking or analytics SDKs.</li>
        <li>You can delete your account at any time in the app or on the website.</li>
      </ul>

      <h2 id="files">2. Your files and where they are saved</h2>
      <table>
        <thead>
          <tr>
            <th>Where you use Snapdeft</th>
            <th>Where your files go</th>
            <th>Who can access them</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>iPhone / iPad</td>
            <td>
              On your device (Files › On My iPhone › Snapdeft), or in your iCloud Drive (iCloud Drive › Snapdeft) if you choose iCloud in Settings. You can also save to Photos or any
              location with &ldquo;Save to Files&rdquo;.
            </td>
            <td>You. Files in iCloud Drive are stored by Apple in your Apple Account under Apple&apos;s terms and privacy policy — Snapdeft has no access to them.</td>
          </tr>
          <tr>
            <td>Android</td>
            <td>On your device (app storage, Gallery/Downloads), or any folder or cloud provider you pick with the system &ldquo;Save to&rdquo; screen.</td>
            <td>You, and any cloud provider you choose to save to.</td>
          </tr>
          <tr>
            <td>Website</td>
            <td>
              Your normal Downloads folder. If &ldquo;Keep results in this browser&rdquo; is on, a copy is also kept in this browser&apos;s local storage (IndexedDB) so it appears
              in My files.
            </td>
            <td>
              Only this browser on this device. <strong>If you clear your browser&apos;s cache, cookies or site data, these files are permanently deleted</strong> and we cannot
              recover them.
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Scan history, QR/barcode history with notes, recordings, transcripts and your &ldquo;My details&rdquo; auto-fill profile are stored the same way — on your device, in your
        iCloud (iPhone, if enabled), or in your browser. They are never uploaded to Snapdeft.
      </p>
      <p>
        Boards on the website, with the notes, photos and files on them, are saved in your browser. If you choose to connect Google Drive, your browser also saves them in a folder
        called &ldquo;Snapdeft Boards&rdquo; in <strong>your own Google Drive</strong>. Snapdeft asks only for access to the files it creates there and cannot see anything else in your
        Drive. The connection goes straight from your browser to Google; the access key is kept in memory only, and is never sent to or stored on our servers. You can disconnect at
        any time, and remove access in your Google Account settings.
      </p>
      <h3>Boards you share</h3>
      <p>
        When you share a board, its text, layout and list of attachments are kept in our live database (Google Firebase, in the European Union) so the people you choose can see changes
        as they happen. We also keep who may open it: the email addresses you add, or that everyone with the link may. While people are on the board together, they see each
        other&apos;s name, pointer and what they have selected. Photos and files are not copied to us. They stay in your Google Drive, where Snapdeft lets anyone who has a file&apos;s
        private link open it, and that access ends when you stop sharing. Stopping sharing, or deleting the board or your account, removes the board from our live database. People who
        opened it may still have a copy on their device.
      </p>

      <h2 id="collect">3. Information we collect</h2>
      <h3>Account information (only if you create an account)</h3>
      <ul>
        <li>Email address, display name and profile photo URL provided by your sign-in method (Sign in with Apple, Google, or email and password). With Sign in with Apple you may choose to hide your email; we then receive an Apple relay address.</li>
        <li>A unique user ID, the sign-in methods linked to your account, whether your email is verified, and when the account was created and last used.</li>
        <li>Passwords are handled by our authentication provider (Google Firebase Authentication) and are never visible to us.</li>
      </ul>
      <h3>Usage counters</h3>
      <p>To keep AI features fair, we count how many AI requests each account makes per day (a number only — not the content of the requests).</p>
      <h3>Anonymous usage statistics</h3>
      <p>
        We count visits, pages, tool use, country, device type, browser and the site that referred you, so we know what to improve. This runs on our own server with no cookies and no
        outside analytics company. A random session number is kept in your browser tab and disappears when you close it. We store totals only, never your IP address, account or files, and
        we respect your browser&apos;s &ldquo;Do Not Track&rdquo; and Global Privacy Control settings.
      </p>
      <h3>Reminders on boards</h3>
      <p>If you set a reminder on a board, we keep its title, time and the name of the board with your account, so your other devices can ring too. It is removed once it has rung or you take it off.</p>
      <h3>Purchases</h3>
      <p>
        If you buy a plan, the payment is handled by Stripe on this website, or by Apple or Google in the apps. We receive your plan, its renewal date, the country and currency, the amount and a reference number, which we need to
        turn the plan on and to show you a receipt. We never receive your card number. Stripe also uses payment and device information to detect fraud, as described in the{" "}
        <a href="https://stripe.com/privacy">Stripe Privacy Policy</a>.
      </p>
      <h3>Newsletter</h3>
      <p>If you sign up for our emails, we keep your address, the date and which form you used. Every email has an unsubscribe link, which deletes your address from the list.</p>
      <h3>Passkeys</h3>
      <p>If you add a passkey, we store its public key and a name so you can recognise it. Your fingerprint or face never leaves your device.</p>
      <h3>Device information for notifications</h3>
      <p>If you allow notifications in the app, we store a push token, the platform (iOS or Android), app version and language so we can send announcements and you can opt out.</p>
      <h3>Technical logs</h3>
      <p>
        Like any website, our hosting provider automatically processes technical data such as IP address, browser type, the page or API address requested, and timestamps, to
        deliver the Service, prevent abuse and fix errors. Error logs never contain the contents of your files.
      </p>
      <h3>Administrator activity</h3>
      <p>If you are an administrator of Snapdeft, actions you take in the admin dashboard are recorded in an audit log together with your email address.</p>
      <h3>What we do not collect</h3>
      <p>We do not collect your files, scans, photos, recordings or transcripts; we do not use advertising IDs; we do not track you across other apps or websites; and we do not use cookies for advertising or analytics.</p>

      <h2 id="ai">4. AI features</h2>
      <p>
        Some features use artificial-intelligence services. They are always optional, require you to be signed in, and only run when you tap them. When you use one, the specific
        content needed for that feature is sent over an encrypted connection to our server, which forwards it to the relevant provider and returns the result to you:
      </p>
      <ul>
        <li>Chat with PDF — the text extracted from your PDF (not the file) and your question.</li>
        <li>AI text recognition (enhanced OCR) — the image or page you choose.</li>
        <li>Form auto-fill — the names of the form&apos;s fields and the details you entered in &ldquo;My details&rdquo;.</li>
        <li>Transcription — the audio recording you choose. Summaries and action items — the transcript text.</li>
        <li>Voice to to-do — the recording, then its transcript, to suggest tasks. Your notes, to-dos and reminders themselves stay on your device.</li>
        <li>Background removal (cloud option) — the photo you choose. AI backgrounds — the text description of the background.</li>
        <li>AI for boards — the text on the cards you choose, or on the whole board, and your request. Photos and files are never sent.</li>
        <li>Bringing in a board — the screenshots you choose and the words in the export you choose. Pictures and other files inside an export are left out.</li>
        <li>Price check — the barcode number only.</li>
      </ul>
      <p>
        We do not store this content or the results on our servers. Our providers process it to return your result and may keep it briefly under their own terms (for example, for
        abuse and security monitoring). Where a provider offers a setting to stop your data being used to improve its models, we turn it on. AI output can be wrong — please check
        important results.
      </p>
      <p>
        Some processing happens entirely on your device: on iPhone and Android, scanning, text recognition, background removal, compression and conversion use the phone&apos;s
        built-in capabilities. On the website, text recognition and the &ldquo;on this device&rdquo; background remover run in your browser; to do that your browser downloads
        open-source language and model files from public content-delivery networks (such as Google&apos;s model storage or jsDelivr), which can see your IP address but never your
        files.
      </p>

      <h2 id="processors">5. Service providers we use</h2>
      <table>
        <thead>
          <tr>
            <th>Provider</th>
            <th>What for</th>
            <th>Data involved</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Google Firebase (Authentication, Cloud Firestore, Realtime Database, Cloud Messaging)</td>
            <td>Accounts, settings, usage counters, shared boards, reminders, push notifications</td>
            <td>Account information, usage counters, boards you share, reminder titles and times, push tokens</td>
          </tr>
          <tr>
            <td>Our hosting provider</td>
            <td>Running the website and API</td>
            <td>Technical logs; content of AI requests in transit only</td>
          </tr>
          <tr>
            <td>Anthropic (Claude)</td>
            <td>Chat with PDF, AI text recognition, form auto-fill, summaries, AI for boards</td>
            <td>Content you choose for these features</td>
          </tr>
          <tr>
            <td>Deepgram, OpenAI or ElevenLabs (one, as configured)</td>
            <td>Transcription and speaker labels</td>
            <td>Audio you choose to transcribe</td>
          </tr>
          <tr>
            <td>Photoroom or remove.bg (one, as configured)</td>
            <td>Cloud background removal</td>
            <td>Photo you choose</td>
          </tr>
          <tr>
            <td>OpenAI</td>
            <td>AI-generated backgrounds</td>
            <td>Your background description</td>
          </tr>
          <tr>
            <td>Open Food Facts, UPCitemdb, SerpApi</td>
            <td>Product and price lookups</td>
            <td>Barcode number only</td>
          </tr>
          <tr>
            <td>Stripe</td>
            <td>Payments, tax, invoices and fraud prevention for plans bought on the website</td>
            <td>What you enter at checkout, your email and plan</td>
          </tr>
          <tr>
            <td>Hugging Face</td>
            <td>Downloading background-removal models to your browser</td>
            <td>Your IP address; never your photo</td>
          </tr>
          <tr>
            <td>Apple (Sign in with Apple, iCloud, Push Notification service) and Google (Sign-In, Play services)</td>
            <td>Sign-in, your iCloud storage, notifications, on-device ML</td>
            <td>As described in their own privacy policies</td>
          </tr>
        </tbody>
      </table>
      <p>These providers act on our instructions and are bound by contracts that require them to protect your data. We never sell your personal data or share it for advertising.</p>

      <h2 id="browser">6. Browser storage and cookies (website)</h2>
      <p>The website stores the following only in your browser. You can delete all of it by clearing this site&apos;s data in your browser settings, or with &ldquo;Delete all browser data&rdquo; in Account.</p>
      <ul>
        <li>Your theme, colour, vibration and &ldquo;keep results&rdquo; preferences (local storage).</li>
        <li>Files, boards, QR/barcode history and recordings you choose to keep (IndexedDB).</li>
        <li>Your &ldquo;My details&rdquo; auto-fill profile, if you fill it in (local storage).</li>
        <li>Your sign-in session, managed by Firebase Authentication (IndexedDB/local storage).</li>
      </ul>
      <p>We do not use advertising or analytics cookies, so we do not show a cookie banner for them.</p>

      <h2 id="push">7. Notifications</h2>
      <p>
        The apps ask for permission before sending notifications. Notifications about finished tasks are created on your device. Announcements are sent through Apple Push
        Notification service / Firebase Cloud Messaging. You can turn notifications off at any time in your device settings.
      </p>

      <h2 id="permissions">8. App permissions</h2>
      <p>
        The apps ask for access only when you use a feature that needs it: the camera (scanning documents and codes), microphone (recording), photos (choosing images and saving
        results), speech recognition (on-device transcription on iPhone), Face ID / fingerprint (App Lock — biometric data never leaves your device and is never available to us),
        Reminders (adding action items, iPhone) and notifications. You can change these in your device settings.
      </p>

      <h2 id="retention">9. How long we keep data</h2>
      <ul>
        <li>Account information and daily usage counters: while your account exists. They are deleted when you delete your account.</li>
        <li>Push tokens: until you sign out, turn off notifications, uninstall the app, or delete your account.</li>
        <li>Shared boards: until you stop sharing, delete the board or delete your account. Reminders: until they have rung.</li>
        <li>AI request content: not stored by us. Providers may retain it briefly under their terms.</li>
        <li>Newsletter address: until you unsubscribe or delete your account.</li>
        <li>Purchase records and receipts: as long as tax and accounting law requires.</li>
        <li>Technical logs: kept by our hosting provider for a limited period (normally up to 30 days) for security and debugging.</li>
        <li>Admin audit logs: kept for as long as needed for security and accountability.</li>
      </ul>

      <h2 id="rights">10. Your rights and choices</h2>
      <p>
        Depending on where you live (including under the UAE Personal Data Protection Law, the EU/UK GDPR and US state laws), you may have the right to access, correct, delete or
        receive a copy of your personal data, to object to or restrict certain processing, and to withdraw consent. You can view and edit your name in Account, delete your account
        yourself, and contact us at <a href={`mailto:${site.privacyEmail}`}>{site.privacyEmail}</a> for anything else. We will respond within the time required by law (normally
        within 30 days). You may also complain to your local data-protection authority. Our legal bases are: performing our contract with you (running your account and the
        features you request), our legitimate interests (keeping the Service secure and fair), and your consent (for example, notifications).
      </p>

      <h2 id="delete">11. Deleting your account</h2>
      <p>
        You can delete your account at any time: in the app under <strong>More → Account → Delete account</strong>, or on the website at{" "}
        <Link href="/account/delete">Delete your account</Link>. Deletion is immediate and permanent and removes your account information, usage counters, reminders, push tokens and the boards you shared from our servers. Payment records are kept
        for as long as tax and accounting law requires. Files
        on your devices, in your iCloud Drive or in your browser are not affected — delete those yourself if you wish (for the website, use &ldquo;Delete all browser data&rdquo; or
        clear your browser data).
      </p>

      <h2 id="security">12. Security</h2>
      <p>
        All connections use HTTPS/TLS. Access to our systems is limited to authorised people, verified on every request. Third-party API keys are encrypted at rest. Because we
        don&apos;t store your files, they can&apos;t be exposed in a breach of our servers. No system is perfectly secure, so please keep your device and accounts protected.
      </p>

      <h2 id="transfers">13. International transfers</h2>
      <p>
        Our service providers may process data in countries other than yours, including the United States and the European Union. Where required, we rely on appropriate
        safeguards such as standard contractual clauses.
      </p>

      <h2 id="children">14. Children</h2>
      <p>
        Snapdeft is not directed to children under 13 (or the minimum age in your country), and they may not create an account. If you believe a child has given us personal data,
        contact us and we will delete it.
      </p>

      <h2 id="changes">15. Changes to this policy</h2>
      <p>We may update this policy as the Service changes. We will update the date above and, for significant changes, tell you in the app or by email before they take effect.</p>

      <h2 id="contact">16. Contact</h2>
      <p>
        {legal.businessName} ({legal.legalForm}), {licenseFull}, {legalAddress}. This policy is governed by {legal.governingLaw}, without limiting the privacy rights you have where you live. Privacy questions: <a href={`mailto:${site.privacyEmail}`}>{site.privacyEmail}</a>. General support:{" "}
        <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>.
      </p>
    </LegalPage>
  );
}
