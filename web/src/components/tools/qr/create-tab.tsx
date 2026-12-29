"use client";
import { Download, ImagePlus, Printer, TriangleExclamationPoint } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { canvasToBlob, deliverResult, loadImage } from "@/lib/client/files";
import { saveCode } from "@/lib/client/local-store";
import { buildWifiPayload, type WifiSecurity } from "@/lib/utils/wifi";
import { buildEmail, buildPhone, buildSms, buildVCard, colourWarning, normalizeUrl } from "./payloads";
import { SNAPDEFT_MARK_SVG, toSvg, type Matrix } from "./render";

type Kind = "link" | "text" | "wifi" | "contact" | "email" | "phone" | "sms";
type Ecc = "L" | "M" | "Q" | "H";
type LogoChoice = "none" | "snapdeft" | "custom";

const KINDS: { value: Kind; label: string }[] = [
  { value: "link", label: "Link" },
  { value: "text", label: "Text" },
  { value: "wifi", label: "Wi-Fi" },
  { value: "contact", label: "Contact" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "sms", label: "SMS" },
];

type QrLib = typeof import("qrcode");

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function CreateTab() {
  const [kind, setKind] = useState<Kind>("link");
  const [f, setF] = useState({
    url: "",
    text: "",
    ssid: "",
    password: "",
    security: "WPA" as WifiSecurity,
    hidden: false,
    firstName: "",
    lastName: "",
    org: "",
    title: "",
    phone: "",
    email: "",
    website: "",
    address: "",
    to: "",
    subject: "",
    body: "",
    message: "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const [fg, setFg] = useState("#0b0b0c");
  const [bg, setBg] = useState("#ffffff");
  const [px, setPx] = useState(1024);
  const [ecc, setEcc] = useState<Ecc>("M");
  const [logo, setLogo] = useState<LogoChoice>("none");
  const [logoData, setLogoData] = useState<string | null>(null);
  const [lib, setLib] = useState<QrLib | null>(null);

  useEffect(() => {
    let alive = true;
    import("qrcode").then((m) => alive && setLib((m as unknown as { default?: QrLib }).default ?? m));
    return () => {
      alive = false;
    };
  }, []);

  const { payload, error } = useMemo(() => {
    try {
      const p = (() => {
        switch (kind) {
          case "link":
            return f.url.trim() ? normalizeUrl(f.url) : "";
          case "text":
            return f.text;
          case "wifi":
            return f.ssid.trim() ? buildWifiPayload({ ssid: f.ssid, password: f.password, security: f.security, hidden: f.hidden }) : "";
          case "contact":
            return f.firstName || f.lastName || f.org ? buildVCard({ firstName: f.firstName, lastName: f.lastName, org: f.org, title: f.title, phone: f.phone, email: f.email, url: f.website, address: f.address }) : "";
          case "email":
            return f.to.trim() ? buildEmail(f.to, f.subject, f.body) : "";
          case "phone":
            return f.phone.trim() ? buildPhone(f.phone) : "";
          case "sms":
            return f.phone.trim() ? buildSms(f.phone, f.message) : "";
        }
      })();
      return { payload: p, error: null as string | null };
    } catch (e) {
      return { payload: "", error: (e as Error).message };
    }
  }, [kind, f]);

  const level: Ecc = logo !== "none" ? "H" : ecc;
  const logoSpec = logo === "snapdeft" ? { svg: SNAPDEFT_MARK_SVG } : logo === "custom" && logoData ? { href: logoData } : null;

  const { svg, tooLong } = useMemo(() => {
    if (!lib || !payload) return { svg: null, tooLong: false };
    try {
      const code = lib.create(payload, { errorCorrectionLevel: level });
      const m: Matrix = { size: code.modules.size, get: (r, c) => Boolean(code.modules.get(r, c)) };
      return { svg: toSvg(m, { fg, bg, px, logo: logoSpec }), tooLong: false };
    } catch {
      return { svg: null, tooLong: true };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- logoSpec derives from logo/logoData
  }, [lib, payload, level, fg, bg, px, logo, logoData]);

  const warn = colourWarning(fg, bg);
  const baseName = `snapdeft-${kind}-qr`;

  const remember = () => saveCode(payload, "qr_code", "created").catch(() => null);

  const downloadSvg = async () => {
    if (!svg) return;
    await deliverResult(new Blob([svg], { type: "image/svg+xml" }), `${baseName}.svg`, "qr", { kind, format: "svg" });
    void remember();
  };

  const downloadPng = async () => {
    if (!svg) return;
    try {
      const img = await loadImage(svgUrl(svg));
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = px;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, px, px);
      await deliverResult(await canvasToBlob(canvas), `${baseName}.png`, "qr", { kind, format: "png" });
      void remember();
    } catch {
      toast.error("Couldn't create the PNG. Try the SVG download instead.");
    }
  };

  const pickLogo = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return void toast.error("Pick an image for the logo.");
    const r = new FileReader();
    r.onload = () => {
      setLogoData(String(r.result));
      setLogo("custom");
    };
    r.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <Segmented ariaLabel="What the code contains" options={KINDS} value={kind} onChange={setKind} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4" data-testid="qr-create-form">
          {kind === "link" && (
            <Field label="Link" htmlFor="qr-url">
              <Input id="qr-url" inputMode="url" placeholder="snapdeft.com" value={f.url} onChange={set("url")} data-testid="qr-input-url" dir="ltr" />
            </Field>
          )}
          {kind === "text" && (
            <Field label="Text" htmlFor="qr-text">
              <Textarea id="qr-text" value={f.text} onChange={set("text")} placeholder="Anything you like" data-testid="qr-input-text" dir="auto" />
            </Field>
          )}
          {kind === "wifi" && (
            <>
              <Field label="Network name (SSID)" htmlFor="qr-ssid">
                <Input id="qr-ssid" value={f.ssid} onChange={set("ssid")} data-testid="qr-input-ssid" autoComplete="off" />
              </Field>
              <Field label="Security" htmlFor="qr-sec">
                <Select id="qr-sec" value={f.security} onChange={(e) => setF((s) => ({ ...s, security: e.target.value as WifiSecurity }))} data-testid="qr-input-security">
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">None (open network)</option>
                </Select>
              </Field>
              {f.security !== "nopass" && (
                <Field label="Password" htmlFor="qr-pass">
                  <Input id="qr-pass" value={f.password} onChange={set("password")} data-testid="qr-input-password" autoComplete="off" dir="ltr" />
                </Field>
              )}
              <Switch checked={f.hidden} onChange={(v) => setF((s) => ({ ...s, hidden: v }))} label="Hidden network" />
            </>
          )}
          {kind === "contact" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" htmlFor="qr-fn"><Input id="qr-fn" value={f.firstName} onChange={set("firstName")} data-testid="qr-input-first" /></Field>
              <Field label="Last name" htmlFor="qr-ln"><Input id="qr-ln" value={f.lastName} onChange={set("lastName")} /></Field>
              <Field label="Company" htmlFor="qr-org"><Input id="qr-org" value={f.org} onChange={set("org")} /></Field>
              <Field label="Job title" htmlFor="qr-title"><Input id="qr-title" value={f.title} onChange={set("title")} /></Field>
              <Field label="Phone" htmlFor="qr-cphone"><Input id="qr-cphone" type="tel" value={f.phone} onChange={set("phone")} dir="ltr" /></Field>
              <Field label="Email" htmlFor="qr-cemail"><Input id="qr-cemail" type="email" value={f.email} onChange={set("email")} dir="ltr" /></Field>
              <Field label="Website" htmlFor="qr-cweb"><Input id="qr-cweb" value={f.website} onChange={set("website")} dir="ltr" /></Field>
              <Field label="Address" htmlFor="qr-caddr"><Input id="qr-caddr" value={f.address} onChange={set("address")} /></Field>
            </div>
          )}
          {kind === "email" && (
            <>
              <Field label="To" htmlFor="qr-to"><Input id="qr-to" type="email" value={f.to} onChange={set("to")} data-testid="qr-input-email" dir="ltr" /></Field>
              <Field label="Subject" htmlFor="qr-sub"><Input id="qr-sub" value={f.subject} onChange={set("subject")} /></Field>
              <Field label="Message" htmlFor="qr-body"><Textarea id="qr-body" value={f.body} onChange={set("body")} /></Field>
            </>
          )}
          {(kind === "phone" || kind === "sms") && (
            <Field label="Phone number" htmlFor="qr-phone">
              <Input id="qr-phone" type="tel" value={f.phone} onChange={set("phone")} placeholder="+971 50 123 4567" data-testid="qr-input-phone" dir="ltr" />
            </Field>
          )}
          {kind === "sms" && (
            <Field label="Message" htmlFor="qr-msg"><Textarea id="qr-msg" value={f.message} onChange={set("message")} /></Field>
          )}
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}

          <details className="rounded-[18px] border border-line p-4 [&_summary]:cursor-pointer">
            <summary className="text-sm font-semibold text-ink">Style: colours, size, logo</summary>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Foreground" htmlFor="qr-fg">
                  <input id="qr-fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-11 w-full cursor-pointer rounded-[14px] border border-line bg-surface p-1" data-testid="qr-fg" />
                </Field>
                <Field label="Background" htmlFor="qr-bg">
                  <input id="qr-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-full cursor-pointer rounded-[14px] border border-line bg-surface p-1" data-testid="qr-bg" />
                </Field>
              </div>
              {warn && (
                <p className="flex items-start gap-2 text-sm text-warning" role="alert" data-testid="qr-contrast-warning">
                  <TriangleExclamationPoint className="mt-0.5 h-4 w-4 shrink-0" /> {warn}
                </p>
              )}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Size" htmlFor="qr-size">
                  <Select id="qr-size" value={px} onChange={(e) => setPx(Number(e.target.value))} data-testid="qr-size">
                    {[256, 512, 1024, 2048].map((s) => (
                      <option key={s} value={s}>{s} × {s} px</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Error correction" htmlFor="qr-ecc" hint={logo !== "none" ? "Locked to High so the logo doesn't break scanning." : "Higher survives damage, but makes a denser code."}>
                  <Select id="qr-ecc" value={level} disabled={logo !== "none"} onChange={(e) => setEcc(e.target.value as Ecc)} data-testid="qr-ecc">
                    <option value="L">Low (7%)</option>
                    <option value="M">Medium (15%)</option>
                    <option value="Q">Quartile (25%)</option>
                    <option value="H">High (30%)</option>
                  </Select>
                </Field>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">Centre logo</p>
                <Segmented
                  ariaLabel="Centre logo"
                  value={logo}
                  onChange={(v) => (v === "custom" && !logoData ? document.getElementById("qr-logo-file")?.click() : setLogo(v))}
                  options={[
                    { value: "none", label: "None" },
                    { value: "snapdeft", label: "Snapdeft" },
                    { value: "custom", label: "My image", icon: <ImagePlus className="h-4 w-4" /> },
                  ]}
                />
                <input id="qr-logo-file" type="file" accept="image/*" className="sr-only" data-testid="qr-logo-input" onChange={(e) => (pickLogo(e.target.files?.[0]), (e.target.value = ""))} />
              </div>
            </div>
          </details>
        </div>

        <div className="space-y-3">
          <div className="grid aspect-square place-items-center overflow-hidden rounded-[24px] border border-line bg-surface-2 p-4" data-testid="qr-preview">
            {svg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={svgUrl(svg)} alt="QR code preview" className="h-full w-full object-contain [image-rendering:pixelated]" />
            ) : (
              <p className="px-6 text-center text-sm text-ink-3">{tooLong ? "That's too much for one QR code. Shorten it a little ✂️" : "Your code appears here as you type ✨"}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={downloadPng} disabled={!svg} data-testid="qr-download-png">
              <Download className="h-4 w-4" /> PNG
            </Button>
            <Button variant="secondary" onClick={downloadSvg} disabled={!svg} data-testid="qr-download-svg">
              <Download className="h-4 w-4" /> SVG
            </Button>
          </div>
          {kind === "wifi" && (
            <Button variant="secondary" className="w-full" disabled={!svg} onClick={() => window.print()} data-testid="qr-print-wifi">
              <Printer className="h-4 w-4" /> Print Wi-Fi card
            </Button>
          )}
        </div>
      </div>

      {kind === "wifi" && svg && (
        <>
          <style>{`@media print{body *{visibility:hidden!important}#qr-wifi-card,#qr-wifi-card *{visibility:visible!important}#qr-wifi-card{display:block!important;position:fixed;inset:0;margin:auto;width:90mm;height:120mm}@page{margin:12mm}}`}</style>
          <div id="qr-wifi-card" className="hidden" style={{ border: "2px solid #000", borderRadius: 24, background: "#fff", color: "#000", padding: 24, textAlign: "center" }} aria-hidden>
            <p style={{ fontSize: 14, letterSpacing: 2, textTransform: "" }}>Wi-Fi</p>
            <p style={{ fontSize: 22, fontWeight: 800, marginTop: 4, wordBreak: "break-all" }}>{f.ssid}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={svgUrl(svg)} alt="" style={{ width: "62mm", height: "62mm", margin: "10px auto" }} />
            {f.security !== "nopass" && f.password && (
              <p style={{ fontSize: 13 }}>
                Password: <span style={{ fontFamily: "monospace" }}>{f.password}</span>
              </p>
            )}
            <p style={{ fontSize: 11, marginTop: 8, color: "#555" }}>Point your phone camera at the code to join.</p>
          </div>
        </>
      )}
    </div>
  );
}
