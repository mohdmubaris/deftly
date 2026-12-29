import "server-only";
import { isValidGtin, retailFormat } from "@/lib/utils/barcode";
import { getSecret } from "./integrations";

export interface BarcodeLookup {
  code: string;
  format: string | null;
  valid: boolean;
  product: { name: string; brand: string | null; imageUrl: string | null; category: string | null } | null;
  offers: { store: string; price: number; currency: string; url: string }[];
  searchLinks: { store: string; url: string }[];
  usedPaidProvider: boolean;
}

const UA = "Snapdeft/1.0 (+https://snapdeft.com)";
const CURRENCY: Record<string, string> = { ae: "AED", sa: "SAR", qa: "QAR", kw: "KWD", om: "OMR", bh: "BHD", us: "USD", gb: "GBP", in: "INR" };

export function searchLinks(query: string, country: string): BarcodeLookup["searchLinks"] {
  const q = encodeURIComponent(query);
  const links = [{ store: "Google Shopping", url: `https://www.google.com/search?tbm=shop&q=${q}` }];
  if (country === "ae") {
    links.push(
      { store: "Amazon.ae", url: `https://www.amazon.ae/s?k=${q}` },
      { store: "noon", url: `https://www.noon.com/uae-en/search/?q=${q}` },
      { store: "Carrefour UAE", url: `https://www.carrefouruae.com/mafuae/en/search?keyword=${q}` },
    );
  } else if (country === "sa") {
    links.push({ store: "Amazon.sa", url: `https://www.amazon.sa/s?k=${q}` }, { store: "noon", url: `https://www.noon.com/saudi-en/search/?q=${q}` });
  } else if (country === "gb") {
    links.push({ store: "Amazon.co.uk", url: `https://www.amazon.co.uk/s?k=${q}` });
  } else if (country === "in") {
    links.push({ store: "Amazon.in", url: `https://www.amazon.in/s?k=${q}` });
  } else {
    links.push({ store: "Amazon", url: `https://www.amazon.com/s?k=${q}` });
  }
  return links;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function lookupBarcode(code: string, country: string, shopPrices = true): Promise<BarcodeLookup> {
  const valid = isValidGtin(code);
  const base: BarcodeLookup = { code, format: retailFormat(code), valid, product: null, offers: [], searchLinks: [], usedPaidProvider: false };
  if (!valid) return base;

  type OFF = { status?: number; product?: { product_name?: string; brands?: string; image_front_url?: string; categories?: string } };
  const off = await getJson<OFF>(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,image_front_url,categories`);
  if (off?.status === 1 && off.product?.product_name) {
    base.product = {
      name: off.product.product_name,
      brand: off.product.brands?.split(",")[0]?.trim() || null,
      imageUrl: off.product.image_front_url ?? null,
      category: off.product.categories?.split(",").pop()?.trim() || null,
    };
  }
  if (!base.product) {
    type UPC = { items?: { title?: string; brand?: string; category?: string; images?: string[]; offers?: { merchant?: string; price?: number; currency?: string; link?: string }[] }[] };
    const upc = await getJson<UPC>(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`);
    const item = upc?.items?.[0];
    if (item?.title) {
      base.product = { name: item.title, brand: item.brand || null, imageUrl: item.images?.[0] ?? null, category: item.category?.split(">").pop()?.trim() || null };
      for (const o of item.offers ?? []) {
        if (o.price && o.link && o.merchant) base.offers.push({ store: o.merchant, price: o.price, currency: o.currency || "USD", url: o.link });
      }
    }
  }

  const serpKey = shopPrices ? await getSecret("serpapi") : null;
  if (serpKey) {
    const q = base.product ? `${base.product.brand ?? ""} ${base.product.name}`.trim() : code;
    type Serp = { shopping_results?: { source?: string; extracted_price?: number; link?: string; product_link?: string }[] };
    const serp = await getJson<Serp>(
      `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(q)}&gl=${country}&hl=en&api_key=${encodeURIComponent(serpKey)}`,
    );
    base.usedPaidProvider = true;
    for (const r of serp?.shopping_results?.slice(0, 8) ?? []) {
      const url = r.link || r.product_link;
      if (r.source && r.extracted_price && url) base.offers.push({ store: r.source, price: r.extracted_price, currency: CURRENCY[country] ?? "USD", url });
    }
  }
  base.offers.sort((a, b) => a.price - b.price);
  base.searchLinks = searchLinks(base.product?.name ?? code, country);
  return base;
}
