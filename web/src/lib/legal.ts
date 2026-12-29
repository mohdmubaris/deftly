import { site } from "./site";

/**
 * The registered business behind Snapdeft. This is the only place on the website and server where these
 * values are written: change them here and every page, checkout, receipt and search tag follows.
 * Not read from environment variables on purpose, so an old setting can't show the wrong operator.
 * The apps keep the same short line in android/…/values/legal.xml and ios/Snapdeft/Logic/LegalInfo.swift
 * (test/unit/legal.test.ts checks that they match).
 */
export const legal = {
  brand: site.name,
  businessName: "LAHMART ONLINE SELLER",
  legalForm: "Sole Establishment",
  owner: "MUHAMMED SALAHUDEEN THAYATT MANSOOR BABU THAYATT",
  licenseNo: "1622791",
  licenseAuthority: "Dubai DET",
  licenseType: "Dubai DET E-Trader (Commercial) License",
  location: "Dubai, United Arab Emirates",
  locationShort: "Dubai, UAE",
  governingLaw: "the laws of the United Arab Emirates as applied in the Emirate of Dubai",
  courts: "the courts of Dubai, United Arab Emirates",
  copyrightYear: 2026,
  updated: "29 December 2026",
  /** Not provided yet. Each one appears on the site as soon as it is filled in. */
  phone: null as string | null,
  streetAddress: null as string | null,
  taxRegistrationNo: null as string | null,
} as const;

export const licenseShort = `${legal.licenseAuthority} License No. ${legal.licenseNo}`;
export const licenseFull = `${legal.licenseType} No. ${legal.licenseNo}`;
export const legalAddress = legal.streetAddress ? `${legal.streetAddress}, ${legal.location}` : legal.location;

/** Every policy page, in the order shown in the footer, on the policy pages, in search and in the sitemap. */
export const LEGAL_PAGES = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refunds", label: "Refunds and Cancellation" },
  { href: "/payments", label: "Payments and Delivery" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/acceptable-use", label: "Acceptable Use" },
  { href: "/about", label: "About and Contact" },
] as const;

/** Footer line on every page. */
export const operatorLine = `© ${legal.copyrightYear} ${legal.brand} · Operated by ${legal.businessName} (${legal.legalForm}), ${legal.locationShort} · ${licenseShort}`;

export const DIGITAL_DELIVERY = "Digital service, delivered online immediately after payment is confirmed.";

export interface Seller {
  businessName: string;
  legalForm: string;
  owner: string;
  license: string;
  location: string;
  taxRegistrationNo: string | null;
}
/** Copied onto each receipt, so an old receipt keeps the details that were right when it was issued. */
export const seller: Seller = {
  businessName: legal.businessName,
  legalForm: legal.legalForm,
  owner: legal.owner,
  license: licenseFull,
  location: legalAddress,
  taxRegistrationNo: legal.taxRegistrationNo,
};

/** Label and value pairs for checkout summaries and receipts. */
export const sellerRows = (s: Seller = seller): [string, string][] => [
  ["Seller", `${s.businessName} (${s.legalForm})`],
  ["Registered owner", s.owner],
  ["License", s.license],
  ["Location", s.location],
  ...(s.taxRegistrationNo ? ([["Tax registration no.", s.taxRegistrationNo]] as [string, string][]) : []),
];

/** One-paragraph version for payment pages that only accept plain text. */
export const sellerText = `${legal.brand} is sold by ${legal.businessName} (${legal.legalForm}), registered owner ${legal.owner}, ${licenseFull}, ${legal.location}. ${DIGITAL_DELIVERY} Terms, privacy and refunds: ${site.url.replace(/^https?:\/\//, "")}/terms, /privacy and /refunds. Help: ${site.supportEmail}`;

// ───────── Structured data (schema.org) ─────────
const address = { "@type": "PostalAddress", ...(legal.streetAddress ? { streetAddress: legal.streetAddress } : {}), addressLocality: "Dubai", addressCountry: "AE" };
const identifier = { "@type": "PropertyValue", name: legal.licenseType, value: legal.licenseNo };

/** The brand, as search engines should show it. */
export const brandLd = { "@type": "Organization", "@id": `${site.url}/#organization`, name: legal.brand, legalName: legal.businessName, url: site.url, logo: `${site.url}/icon-512.png` };
/** The legal publisher. */
export const publisherLd = { "@type": "Organization", "@id": `${site.url}/#publisher`, name: legal.businessName, legalName: legal.businessName, url: `${site.url}/about`, logo: `${site.url}/icon-512.png`, brand: { "@type": "Brand", name: legal.brand } };
export const copyrightLd = { publisher: publisherLd, copyrightHolder: { "@id": publisherLd["@id"] }, copyrightYear: legal.copyrightYear };

export const siteLd = {
  "@graph": [
    {
      ...brandLd,
      address,
      identifier,
      founder: { "@type": "Person", name: legal.owner },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: site.supportEmail, ...(legal.phone ? { telephone: legal.phone } : {}) },
    },
    { ...publisherLd, address, identifier },
    { "@type": "WebSite", "@id": `${site.url}/#website`, name: legal.brand, url: site.url, description: site.description, inLanguage: "en", publisher: { "@id": publisherLd["@id"] }, copyrightHolder: { "@id": publisherLd["@id"] }, copyrightYear: legal.copyrightYear },
  ],
};
