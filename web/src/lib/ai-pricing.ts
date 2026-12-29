/**
 * What AI costs us and what it costs the customer, in one place.
 * Rule: 1 credit never costs us more than CREDIT_COST_USD, so even someone who uses every
 * credit of a plan still leaves a profit. The dashboard shows this and warns when a change breaks it.
 * Provider prices checked 2026-12-29 on the providers' own pages.
 */
export const CREDIT_COST_USD = 0.003;

/** USD per million tokens. */
export const CLAUDE_MODELS = {
  "claude-haiku-5-5": { name: "Haiku 5.5, fast and cheapest", in: 0.1, out: 0.5 },
  "claude-sonnet-5-6": { name: "Sonnet 5.6, about 20 times the cost", in: 2, out: 10 },
  "claude-opus-5-6": { name: "Opus 5.6, about 40 times the cost", in: 4, out: 20 },
} as const;
const modelPrice = (id: string) => (CLAUDE_MODELS as Record<string, { in: number; out: number }>)[id] ?? CLAUDE_MODELS["claude-opus-5-6"];

export const CREDIT_ACTIONS = ["text", "boardImport", "ocr", "transcribeMinute", "cutout", "cutoutPro", "background", "priceCheck"] as const;
export type CreditAction = (typeof CREDIT_ACTIONS)[number];
export type CreditTable = Record<CreditAction, number>;
export const DEFAULT_CREDITS: CreditTable = { text: 1, boardImport: 3, ocr: 1, transcribeMinute: 2, cutout: 8, cutoutPro: 35, background: 5, priceCheck: 9 };
export const CREDIT_LABELS: Record<CreditAction, { label: string; hint: string }> = {
  text: { label: "Text AI", hint: "Boards, to-dos, summaries, form fill and PDF chat. Long texts cost this much for each 25 pages or so." },
  boardImport: { label: "Bring in a board", hint: "Rebuilding a board from up to 4 screenshots or an export of another app." },
  ocr: { label: "AI text scan", hint: "Each page." },
  transcribeMinute: { label: "Transcription", hint: "Each started minute." },
  cutout: { label: "AI background remover", hint: "Each photo." },
  cutoutPro: { label: "Remover with AI shadow or relight", hint: "Each photo." },
  background: { label: "AI background picture", hint: "Each picture." },
  priceCheck: { label: "Shop price search", hint: "Each barcode, only while SerpApi is connected." },
};

/** Text one "text" credit covers. */
export const TOKENS_PER_CREDIT = 20_000;
const LONG_PROMPT = 100_000; // the everyday model costs 5 times more above this
/** Rough and slightly high on purpose: Latin letters pack about 2.5 to a token, Arabic and others about 1.4. */
export function estimateTokens(text: string): number {
  let other = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x24f) other++;
  return Math.ceil((text.length - other) / 2.5 + other / 1.4);
}
export function textCredits(text: string, perCredit = DEFAULT_CREDITS.text): number {
  const t = estimateTokens(text);
  return Math.max(1, Math.ceil(t / TOKENS_PER_CREDIT)) * (t > LONG_PROMPT ? 5 : 1) * perCredit;
}
export const transcriptionCredits = (sec: number, perMinute = DEFAULT_CREDITS.transcribeMinute) => Math.max(1, Math.ceil((Number.isFinite(sec) ? sec : 0) / 60)) * perMinute;

/** The most one action costs us in USD with the providers chosen in the dashboard. */
export function providerCost(action: CreditAction, ai: { model: string; transcriptionProvider: string; transcriptionModel: string; backgroundProvider: string }): number {
  const m = modelPrice(ai.model);
  const tokens = (i: number, o: number) => (i * m.in + o * m.out) / 1e6;
  switch (action) {
    case "text":
      return tokens(TOKENS_PER_CREDIT * 1.25, 1000);
    case "boardImport":
      return tokens(50_000, 8000); // 4 large screenshots, a long export and the instructions
    case "ocr":
      return tokens(5000, 3000);
    case "transcribeMinute":
      return ai.transcriptionProvider === "deepgram" ? 0.0052 : ai.transcriptionProvider === "openai" && /mini/.test(ai.transcriptionModel) ? 0.003 : 0.0067;
    case "cutout":
      return ai.backgroundProvider === "photoroom" ? 0.02 : 0.2;
    case "cutoutPro":
      return 0.1;
    case "background":
      return 0.0132;
    case "priceCheck":
      return 0.025;
  }
}

/** What's left of a price after the dearest payment route: 15% in the app stores, or 2.9% + $0.30 by card. */
export const afterFees = (price: number) => Math.max(0, Math.min(price * 0.85, price * 0.971 - 0.3));
/** Profit per customer per month if they use every single credit. */
export function worstCaseProfit(plan: { monthly: number; yearly: number; creditsPerMonth: number }, creditCost = CREDIT_COST_USD) {
  const ai = plan.creditsPerMonth * creditCost;
  return { monthly: afterFees(plan.monthly) - ai, yearly: afterFees(plan.yearly) / 12 - ai };
}
/** The dearest credit in the table, given what the providers charge. */
export const dearestCredit = (credits: CreditTable, ai: Parameters<typeof providerCost>[1]) => Math.max(...CREDIT_ACTIONS.map((a) => providerCost(a, ai) / Math.max(credits[a], 0.0001)));
