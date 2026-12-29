export const ACCENTS = [
  { id: "crimson", name: "Crimson", hex: "#E5243B" },
  { id: "ruby", name: "Ruby", hex: "#A3122A" },
  { id: "coral", name: "Coral", hex: "#F2525A" },
  { id: "sunset", name: "Sunset", hex: "#F2601E" },
  { id: "amber", name: "Amber", hex: "#D98E00" },
  { id: "mint", name: "Mint", hex: "#0FA57A" },
  { id: "ocean", name: "Ocean", hex: "#0A84FF" },
  { id: "iris", name: "Iris", hex: "#5B4DFF" },
  { id: "graphite", name: "Graphite", hex: "#4A4F57" },
] as const;
export type PresetAccentId = (typeof ACCENTS)[number]["id"];
/** "custom" = the user's own colour (any hex), stored separately. */
export type AccentId = PresetAccentId | "custom";
export const DEFAULT_ACCENT: AccentId = "crimson";
export const DEFAULT_CUSTOM_ACCENT = "#E5243B";
export const isAccentId = (v: unknown): v is AccentId => v === "custom" || ACCENTS.some((a) => a.id === v);

export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const isThemeMode = (v: unknown): v is ThemeMode => THEME_MODES.includes(v as ThemeMode);

export const THEME_STORAGE_KEY = "snapdeft.theme";
export const ACCENT_STORAGE_KEY = "snapdeft.accent";
export const CUSTOM_ACCENT_STORAGE_KEY = "snapdeft.accentCustom";

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** Text colour that stays readable on top of an accent (black on light colours, white otherwise). */
export const inkOn = (hex: string) => (luminance(hex) > 0.42 ? "#0B0B0C" : "#FFFFFF");

/** Runs before first paint (inlined in <head>) so there is no theme flash. */
export const themeInitScript = `(()=>{try{var d=document.documentElement,s=localStorage,m=s.getItem("${THEME_STORAGE_KEY}")||"system",a=s.getItem("${ACCENT_STORAGE_KEY}")||"${DEFAULT_ACCENT}",c=s.getItem("${CUSTOM_ACCENT_STORAGE_KEY}");var dark=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.classList.toggle("dark",dark);d.dataset.accent=a;d.dataset.theme=m;if(a==="custom"&&/^#[0-9a-f]{6}$/i.test(c||"")){d.style.setProperty("--accent",c);var v=[1,3,5].map(function(i){var x=parseInt(c.slice(i,i+2),16)/255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)});d.style.setProperty("--accent-ink",(0.2126*v[0]+0.7152*v[1]+0.0722*v[2])>0.42?"#0B0B0C":"#FFFFFF")}}catch(e){}})();`;
