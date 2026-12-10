/** Joins per-page text with [Page N] markers so AI answers can cite pages. Truncates at maxChars. */
export function assemblePdfText(pages: string[], maxChars: number): { text: string; truncated: boolean; pagesIncluded: number } {
  let text = "";
  let pagesIncluded = 0;
  for (let i = 0; i < pages.length; i++) {
    const chunk = `[Page ${i + 1}]\n${pages[i].replace(/[ \t]+\n/g, "\n").trim()}\n\n`;
    if (text.length + chunk.length > maxChars) {
      return { text: text.trimEnd(), truncated: true, pagesIncluded };
    }
    text += chunk;
    pagesIncluded++;
  }
  return { text: text.trimEnd(), truncated: false, pagesIncluded };
}
