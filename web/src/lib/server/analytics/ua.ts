/**
 * Tiny user-agent parser for anonymous analytics: device type, OS family and browser family only.
 * No versions and no fingerprinting detail are kept.
 */
export interface ParsedUA {
  device: "mobile" | "tablet" | "desktop";
  os: string;
  browser: string;
}

const BOT = /bot\b|bot\/|crawl|spider|slurp|scrape|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|facebookexternalhit|embedly|quora link|whatsapp|telegrambot|discordbot|curl\/|wget\/|python-|python\/|go-http|java\/|okhttp\/(?!.*snapdeft)|axios\/|node-fetch|httpclient|libwww|feedfetcher|mediapartners|google-inspectiontool|bingpreview|yandex|baiduspider|duckduckbot|applebot|petalbot|semrush|ahrefs|mj12bot|dotbot/i;

/** True for crawlers, link previewers, monitors, scripts and empty user agents. */
export function isBot(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 12) return true;
  return BOT.test(ua);
}

export function parseUserAgent(ua: string): ParsedUA {
  const s = ua || "";
  let os = "Other";
  if (/iPad/.test(s)) os = "iPadOS";
  else if (/iPhone|iPod/.test(s)) os = "iOS";
  else if (/Android/.test(s)) os = "Android";
  else if (/CrOS/.test(s)) os = "ChromeOS";
  else if (/Windows NT|Windows Phone|Win64|Win32/.test(s)) os = "Windows";
  else if (/Mac OS X|Macintosh/.test(s)) os = "macOS";
  else if (/Linux|X11/.test(s)) os = "Linux";
  // Snapdeft apps send their own UA ("Snapdeft/1.2 (iOS 18.1; iPhone)" / "Snapdeft/1.2 (Android 15; Pixel)").
  if (/Snapdeft\//.test(s)) {
    if (/\biOS\b|iPhone|iPad/.test(s)) os = /iPad/.test(s) ? "iPadOS" : "iOS";
    else if (/Android/.test(s)) os = "Android";
  }

  let browser = "Other";
  if (/Snapdeft\//.test(s)) browser = "Snapdeft app";
  else if (/Edg(e|A|iOS)?\//.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/.test(s)) browser = "Opera";
  else if (/SamsungBrowser\//.test(s)) browser = "Samsung Internet";
  else if (/Firefox\/|FxiOS\//.test(s)) browser = "Firefox";
  else if (/CriOS\/|Chrome\/|Chromium\//.test(s)) browser = "Chrome";
  else if (/Safari\//.test(s) && /Version\//.test(s)) browser = "Safari";
  else if (/AppleWebKit/.test(s) && (os === "iOS" || os === "iPadOS")) browser = "Safari (in-app)";

  let device: ParsedUA["device"] = "desktop";
  if (os === "iPadOS" || /Tablet|Tab\b/.test(s) || (os === "Android" && !/Mobile/.test(s))) device = "tablet";
  else if (/Mobi|iPhone|iPod|Windows Phone/.test(s) || os === "iOS" || (os === "Android" && /Mobile/.test(s))) device = "mobile";
  return { device, os, browser };
}

/** ISO country from CDN / platform headers; "unknown" when missing or a placeholder (XX, T1 = Tor). */
export function countryFrom(headers: Headers): string {
  for (const h of ["x-vercel-ip-country", "cf-ipcountry", "x-appengine-country", "x-country-code"]) {
    const v = headers.get(h)?.trim().toUpperCase();
    if (v && /^[A-Z]{2}$/.test(v) && v !== "XX" && v !== "ZZ") return v;
  }
  return "unknown";
}
