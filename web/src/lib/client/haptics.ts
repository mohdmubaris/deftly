"use client";
/** Light vibration on devices that support it (Android browsers). No-op elsewhere. */
export function haptic(kind: "tick" | "success" | "error" | "heavy" = "tick") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  // Browsers block vibrate() (and log an error) until the user has interacted with the page.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  if (localStorage.getItem("snapdeft.haptics") === "off") return;
  const pattern = { tick: 8, success: [12, 40, 18], error: [30, 60, 30], heavy: 25 }[kind];
  try {
    navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}
