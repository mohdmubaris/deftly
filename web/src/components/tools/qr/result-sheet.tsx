"use client";
import { Copy, ExternalLink, Mail, MessageSquare, Phone, ScanLine, ShoppingCart, TriangleExclamationPoint, UserRound, X } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { api } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { downloadBlob } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { safeFileName } from "@/lib/utils/format";
import { aiErrorToast } from "./ai-error";
import { FORMAT_LABEL, type Detected } from "./decode";
import { buildVCard, KIND_LABEL, parsePayload, type Parsed } from "./payloads";

interface Lookup {
  code: string;
  product: { name: string; brand: string | null; imageUrl: string | null; category: string | null } | null;
  offers: { store: string; price: number; currency: string; url: string }[];
  searchLinks: { store: string; url: string }[];
}

export async function copyText(text: string, what = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    haptic("success");
    toast.success(`${what} ✅`);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it manually.");
  }
}

const linkBtn = buttonClass("secondary", "md");

function Actions({ parsed, raw }: { parsed: Parsed; raw: string }) {
  switch (parsed.kind) {
    case "url":
      return (
        <div className="space-y-3">
          <p className="break-all rounded-[12px] bg-surface-2 p-3 font-mono text-sm text-ink" dir="ltr" data-testid="qr-result-url">
            {parsed.url}
          </p>
          {!parsed.secure && (
            <p className="flex items-start gap-2 rounded-[12px] bg-warning/12 p-3 text-sm text-warning" role="alert">
              <TriangleExclamationPoint className="mt-0.5 h-4 w-4 shrink-0" />
              This link isn&apos;t secure (no https). Only open it if you trust where the code came from.
            </p>
          )}
          <a href={parsed.url} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass("primary", "md")} data-testid="qr-open-link">
            <ExternalLink className="h-4 w-4" /> Open link
          </a>
        </div>
      );
    case "wifi": {
      const w = parsed.wifi;
      return (
        <div className="space-y-3">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[12px] bg-surface-2 p-4 text-sm">
            <dt className="text-ink-2">Network</dt>
            <dd className="break-all font-semibold text-ink" data-testid="qr-wifi-ssid">{w.ssid}</dd>
            <dt className="text-ink-2">Security</dt>
            <dd className="text-ink">{w.security === "nopass" ? "Open (no password)" : w.security}</dd>
            {w.password && (
              <>
                <dt className="text-ink-2">Password</dt>
                <dd className="break-all font-mono text-ink" dir="ltr">{w.password}</dd>
              </>
            )}
            {w.hidden && (
              <>
                <dt className="text-ink-2">Hidden</dt>
                <dd className="text-ink">Yes</dd>
              </>
            )}
          </dl>
          {w.password && (
            <Button onClick={() => copyText(w.password!, "Password copied")} data-testid="qr-copy-wifi-password">
              <Copy className="h-4 w-4" /> Copy password
            </Button>
          )}
          <p className="text-xs text-ink-3">Browsers can&apos;t join Wi-Fi for you — paste the password in your Wi-Fi settings.</p>
        </div>
      );
    }
    case "contact": {
      const c = parsed.contact;
      const vcf = /^BEGIN:VCARD/i.test(raw.trim()) ? raw : buildVCard({ firstName: c.name, lastName: "", org: c.org, phone: c.phones[0], email: c.emails[0], url: c.url });
      return (
        <div className="space-y-3">
          <div className="rounded-[12px] bg-surface-2 p-4 text-sm">
            <p className="font-semibold text-ink">{c.name}</p>
            {c.org && <p className="text-ink-2">{c.org}</p>}
            {c.phones.map((p) => (
              <a key={p} href={`tel:${p}`} className="block text-accent" dir="ltr">{p}</a>
            ))}
            {c.emails.map((m) => (
              <a key={m} href={`mailto:${m}`} className="block break-all text-accent">{m}</a>
            ))}
          </div>
          <Button onClick={() => downloadBlob(new Blob([vcf], { type: "text/vcard" }), `${safeFileName(c.name, "contact")}.vcf`)} data-testid="qr-save-contact">
            <UserRound className="h-4 w-4" /> Save contact (.vcf)
          </Button>
        </div>
      );
    }
    case "email": {
      const q = new URLSearchParams();
      if (parsed.subject) q.set("subject", parsed.subject);
      if (parsed.body) q.set("body", parsed.body);
      const qs = q.toString().replace(/\+/g, "%20");
      return (
        <div className="space-y-3">
          <p className="break-all rounded-[12px] bg-surface-2 p-3 text-sm text-ink">
            <strong>{parsed.to}</strong>
            {parsed.subject && <span className="block text-ink-2">Subject: {parsed.subject}</span>}
          </p>
          <a href={`mailto:${parsed.to}${qs ? `?${qs}` : ""}`} className={buttonClass("primary", "md")} data-testid="qr-email">
            <Mail className="h-4 w-4" /> Write email
          </a>
        </div>
      );
    }
    case "phone":
      return (
        <a href={`tel:${parsed.number}`} className={buttonClass("primary", "md")} data-testid="qr-call">
          <Phone className="h-4 w-4" /> Call <span dir="ltr">{parsed.number}</span>
        </a>
      );
    case "sms":
      return (
        <div className="space-y-3">
          {parsed.message && <p className="rounded-[12px] bg-surface-2 p-3 text-sm text-ink">{parsed.message}</p>}
          <a href={`sms:${parsed.number}${parsed.message ? `?body=${encodeURIComponent(parsed.message)}` : ""}`} className={buttonClass("primary", "md")} data-testid="qr-sms">
            <MessageSquare className="h-4 w-4" /> Text <span dir="ltr">{parsed.number}</span>
          </a>
        </div>
      );
    case "product":
      return <PriceCheck code={parsed.code} />;
    default:
      return <p className="whitespace-pre-wrap break-words rounded-[12px] bg-surface-2 p-3 text-sm text-ink" dir="auto">{parsed.text}</p>;
  }
}

function PriceCheck({ code }: { code: string }) {
  const { config } = useConfig();
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<Lookup | null>(null);
  const run = async () => {
    setBusy(true);
    try {
      setData(await api<Lookup>(`/api/v1/barcode/lookup?code=${encodeURIComponent(code)}`, { token: getToken }));
      haptic("success");
    } catch (e) {
      aiErrorToast(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="font-mono text-lg text-ink" dir="ltr">{code}</p>
      <SignInGate enabled={config.features.priceCheck} what="price check">
        {!data && (
          <Button onClick={run} disabled={busy} data-testid="qr-price-check">
            {busy ? <LensLoader size={18} label="Looking up" /> : <ShoppingCart className="h-4 w-4" />} Price check <AiBadge credits={1} />
          </Button>
        )}
        {data && (
          <div className="space-y-3" data-testid="qr-price-result">
            {data.product ? (
              <div className="flex gap-3 rounded-[12px] bg-surface-2 p-3">
                {data.product.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.product.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-[10px] bg-surface object-contain" referrerPolicy="no-referrer" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-ink" dir="auto">{data.product.name}</p>
                  {data.product.brand && <p className="text-sm text-ink-2" dir="auto">{data.product.brand}</p>}
                  {data.product.category && <p className="text-xs text-ink-3" dir="auto">{data.product.category}</p>}
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-2">We couldn&apos;t find this product&apos;s details 🤔 — try the store searches below.</p>
            )}
            {data.offers.length > 0 && (
              <ul className="divide-y divide-line rounded-[12px] border border-line">
                {data.offers.map((o, i) => (
                  <li key={`${o.store}-${i}`}>
                    <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-surface-2">
                      <span className="truncate text-ink">{o.store}</span>
                      <span className="shrink-0 font-semibold text-ink" dir="ltr">
                        {new Intl.NumberFormat(undefined, { style: "currency", currency: o.currency }).format(o.price)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {data.searchLinks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {data.searchLinks.map((l) => (
                  <a key={l.store} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass("secondary", "sm")}>
                    {l.store} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </SignInGate>
    </div>
  );
}

/** Bottom sheet (mobile) / card (desktop) with smart actions for a detected code. */
export function ResultSheet({ detected, onClose }: { detected: Detected; onClose: () => void }) {
  const parsed = parsePayload(detected.text);
  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-label="Scan result"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className="card tinted-shadow space-y-4 p-5"
      data-testid="qr-result"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-medium text-ink">Found it 🎉</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge>{KIND_LABEL[parsed.kind]}</Badge>
            <Badge tone="neutral">{FORMAT_LABEL(detected.format)}</Badge>
          </div>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close result" onClick={onClose} data-testid="qr-result-close">
          <X className="h-5 w-5" />
        </Button>
      </div>
      <Actions parsed={parsed} raw={detected.text} />
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="button" className={linkBtn} onClick={() => copyText(detected.text)} data-testid="qr-copy">
          <Copy className="h-4 w-4" /> Copy
        </button>
        <button type="button" className={buttonClass("ghost", "md")} onClick={onClose} data-testid="qr-scan-again">
          <ScanLine className="h-4 w-4" /> Scan another
        </button>
      </div>
    </motion.div>
  );
}
