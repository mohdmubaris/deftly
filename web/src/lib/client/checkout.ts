"use client";
import type { PublicReceipt } from "@/lib/receipt";
import { api } from "./api";

type TokenGetter = (force?: boolean) => Promise<string | null>;
export type CheckoutItem = { plan: "plus" | "pro"; interval: "month" | "year" } | { product: "credits" };

export interface BillingStatus {
  billing: {
    purchasesEnabled: boolean;
    webCheckout: boolean;
    gateway: "stripe" | "paddle" | null;
    creditPack: { enabled: boolean; credits: number; price: number };
  };
  subscription: null | {
    plan: "free" | "plus" | "pro";
    source: "admin" | "appstore" | "play" | "stripe" | "paddle" | null;
    interval: "month" | "year" | null;
    renewsAt: string | null;
    autoRenew: boolean | null;
    manage: { kind: "portal" | "appstore" | "play" | "none"; url: string | null };
    bonusCredits: number;
  };
}

interface PaddleJs {
  Environment: { set(env: "sandbox"): void };
  Initialize(opts: { token: string }): void;
  Checkout: { open(opts: { transactionId: string; settings?: { successUrl?: string } }): void };
}
const PADDLE_SRC = "https://cdn.paddle.com/paddle/v2/paddle.js";
let paddle: Promise<PaddleJs> | null = null;

/** Paddle.js is loaded only when someone starts a checkout. */
function loadPaddle(token: string, environment: "sandbox" | "production"): Promise<PaddleJs> {
  paddle ??= new Promise<PaddleJs>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PADDLE_SRC;
    s.onload = () => {
      const p = (window as unknown as { Paddle?: PaddleJs }).Paddle;
      if (!p) return reject(new Error("Checkout couldn't load. Try again."));
      if (environment === "sandbox") p.Environment.set("sandbox");
      p.Initialize({ token });
      resolve(p);
    };
    s.onerror = () => {
      paddle = null;
      reject(new Error("Checkout couldn't load. Check your connection or ad blocker and try again."));
    };
    document.head.appendChild(s);
  });
  return paddle;
}

/** Opens Stripe's hosted page or the Paddle overlay. Card details never touch Snapdeft. */
export async function startCheckout(item: CheckoutItem, token: TokenGetter): Promise<void> {
  const r = await api<{ gateway: "stripe"; url: string } | { gateway: "paddle"; transactionId: string; clientToken: string; environment: "sandbox" | "production"; successUrl: string }>("/api/v1/billing/checkout", { body: item, token });
  if (r.gateway === "stripe") {
    window.location.assign(r.url);
    return;
  }
  const p = await loadPaddle(r.clientToken, r.environment);
  p.Checkout.open({ transactionId: r.transactionId, settings: { successUrl: r.successUrl } });
}

export const billingStatus = (token?: TokenGetter) => api<BillingStatus>("/api/v1/billing/status", token ? { token } : {});
export async function openBillingPortal(token: TokenGetter) {
  const { url } = await api<{ url: string }>("/api/v1/billing/portal", { method: "POST", token });
  window.location.assign(url);
}

export const listReceipts = (token: TokenGetter) => api<{ receipts: PublicReceipt[] }>("/api/v1/billing/receipts", { token }).then((r) => r.receipts);
export const getReceipt = (id: string, token: TokenGetter) => api<{ receipt: PublicReceipt }>(`/api/v1/billing/receipts?id=${encodeURIComponent(id)}`, { token }).then((r) => r.receipt);
