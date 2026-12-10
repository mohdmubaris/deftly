export type RetailFormat = "ean13" | "ean8" | "upca";

/** GS1 mod-10 check digit validation (EAN-8, EAN-13, UPC-A, GTIN-14). */
export function isValidGtin(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  let sum = 0;
  // Weights alternate 3,1,3,1… starting from the digit next to the check digit.
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

export function retailFormat(code: string): RetailFormat | null {
  if (!isValidGtin(code)) return null;
  if (code.length === 8) return "ean8";
  if (code.length === 12) return "upca";
  if (code.length === 13) return "ean13";
  return null;
}

/** UPC-A codes are EAN-13 codes with a leading 0. */
export function toEan13(code: string): string | null {
  if (code.length === 12 && isValidGtin(code)) return `0${code}`;
  if (code.length === 13 && isValidGtin(code)) return code;
  return null;
}
