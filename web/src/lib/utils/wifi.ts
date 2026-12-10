export type WifiSecurity = "WPA" | "WEP" | "nopass";

export interface WifiConfig {
  ssid: string;
  password?: string;
  security: WifiSecurity;
  hidden?: boolean;
}

/** Escapes the characters that are special in the WIFI: QR format: \ ; , : " */
export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

/** Builds the de-facto standard Wi-Fi QR payload understood by iOS and Android cameras. */
export function buildWifiPayload({ ssid, password = "", security, hidden }: WifiConfig): string {
  if (!ssid.trim()) throw new Error("Network name is required");
  if (security !== "nopass" && !password) throw new Error("Password is required for secured networks");
  if (security === "WPA" && password.length < 8) throw new Error("WPA passwords are at least 8 characters");
  const parts = [`T:${security}`, `S:${escapeWifiValue(ssid)}`];
  if (security !== "nopass") parts.push(`P:${escapeWifiValue(password)}`);
  if (hidden) parts.push("H:true");
  return `WIFI:${parts.join(";")};;`;
}

/** Parses a WIFI: payload (inverse of buildWifiPayload). Returns null when it isn't one. */
export function parseWifiPayload(payload: string): WifiConfig | null {
  if (!payload.startsWith("WIFI:")) return null;
  const body = payload.slice(5);
  const fields: Record<string, string> = {};
  let key = "";
  let val = "";
  let readingKey = true;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "\\" && i + 1 < body.length) {
      const next = body[++i];
      if (readingKey) key += next;
      else val += next;
      continue;
    }
    if (readingKey && c === ":") {
      readingKey = false;
      continue;
    }
    if (c === ";") {
      if (key) fields[key.toUpperCase()] = val;
      key = "";
      val = "";
      readingKey = true;
      continue;
    }
    if (readingKey) key += c;
    else val += c;
  }
  if (!fields.S) return null;
  const t = (fields.T || "nopass").toUpperCase();
  const security: WifiSecurity = t === "WEP" ? "WEP" : t === "NOPASS" || t === "" ? "nopass" : "WPA";
  return { ssid: fields.S, password: fields.P, security, hidden: fields.H === "true" };
}
