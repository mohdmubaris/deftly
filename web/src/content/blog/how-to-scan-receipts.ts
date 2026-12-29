import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "how-to-scan-receipts",
  title: "How to Scan Receipts With Your Phone for Expenses and Taxes",
  description:
    "Scan receipts with your phone before they fade: lighting, backgrounds, file naming, monthly PDFs, text extraction and what to know about keeping records.",
  category: "pdf",
  tags: ["receipts", "scanning", "expenses", "taxes", "pdf"],
  published: "2026-11-04",
  emoji: "page",
  tools: ["pdf-scanner"],
  body: `Paper receipts have a way of disappearing. They get crumpled in wallets, fade in the car and turn up in a coat pocket six months after the expense report was due. Scanning them with your phone takes a few seconds each, and a simple routine turns a shoebox of paper into a tidy set of searchable files you can hand to your accountant or attach to a claim.

This guide covers how to get a clear shot, how to organize the files, how to combine a month of receipts into one PDF, and what to check about keeping digital records.

## Scan early: thermal paper fades

Most shop and restaurant receipts are printed on thermal paper, which darkens when heated rather than using ink. That's cheap for the shop, but the print fades over time, and faster with heat, sunlight and friction. A receipt left on a car dashboard can become unreadable surprisingly quickly.

The fix is simple: scan receipts the same day, or at least the same week. If a receipt is already faint, scan it anyway in good light; a slightly gray image is far better than a blank slip later.

> Make it a habit tied to something you already do, like scanning the day's receipts when you plug in your phone at night.

## How to get a clean, readable scan

You don't need a scanner. A phone camera is more than enough if you control a few things.

### Lighting

- Use bright, even light. Daylight near a window is ideal, without direct sun on the paper.
- Avoid overhead lights directly above you, which put your phone's shadow on the receipt.
- Turn the flash off for glossy or curled paper, since it creates a bright glare spot right over the total.

### Surface and background

- Lay the receipt **flat** on a table. Smooth out folds with your hand, or hold long receipts down at the ends with a couple of coins outside the frame.
- Use a **contrasting background**: a white receipt on a dark desk or a dark sheet of paper. Contrast makes the edges obvious and easier to crop.
- Avoid patterned surfaces that compete with the text.

### Framing

- Hold the phone directly above the receipt, parallel to it, not at an angle.
- Fill most of the frame with the receipt, leaving a small border.
- For very long receipts, take two overlapping photos rather than shrinking the whole thing into one unreadable image.
- Check that the key details are sharp before moving on: merchant name, date, line items, tax and total.

### Cropping and rotating

Crop away the background in your phone's photo editor before building the PDF, so each page shows only the receipt. The [Scan & PDF tool](/tools/pdf-scanner) lets you rotate pages, reorder them and choose A4 or Letter with margins when it builds the PDF, so sideways shots aren't a problem.

## Build a monthly receipts PDF

One PDF per month is much easier to manage than hundreds of loose photos. Here's a simple routine with the [Scan & PDF tool](/tools/pdf-scanner):

1. Open the tool and add the month's receipt photos, either from your gallery or straight from the camera.
2. Put them in date order and rotate any sideways ones.
3. Pick a page size (A4 or Letter) and margins.
4. Name the file and create the PDF.
5. If you already have a PDF of some receipts, use **Merge** to add the new pages.
6. If the file is large, use **Compress** before emailing it. Our guide on how to [reduce PDF size](/how-to/reduce-pdf-size) has more detail.

Building the PDF happens on your phone or in your browser, so your receipts aren't stored on Snapdeft's servers. It's free and unlimited, and the optional AI ✦ features described below use AI credits.

If you prefer one file per receipt, for example for an expense app that wants individual uploads, the [JPG to PDF](/convert/jpg-to-pdf) converter turns a single photo into a single-page PDF.

## Naming and folders that stay useful

A consistent file name means you can find any receipt by searching, years later. A pattern that works well:

\`YYYY-MM-DD_Merchant_Amount_Category\`

For example: \`2026-11-03_OfficeSupplyCo_42.50_supplies.pdf\`. Starting with the date in year-month-day order makes files sort correctly.

For monthly files, something like \`2026-11_Receipts_Business.pdf\` keeps things clear.

A simple folder structure:

| Folder | What goes in it |
|---|---|
| Receipts / 2026 / Business | Monthly business PDFs |
| Receipts / 2026 / Personal | Medical, donations, big purchases |
| Receipts / 2026 / Warranty | Receipts for items under warranty |
| Receipts / 2026 / Claimed | Receipts already submitted for reimbursement |

Store the folders somewhere backed up, such as your cloud drive, and not only on your phone.

## Extract the text with OCR

A photo of a receipt is just an image; you can't search inside it or copy the total. Optical character recognition (OCR) reads the text so you can copy amounts into a spreadsheet or keep a text version alongside the scan.

The Scan & PDF tool includes **Arabic/English OCR**. The standard mode reads English or Arabic text right in your browser, with language data downloaded once the first time. For tricky cases such as handwriting, tables or mixed Arabic and English, there's an AI ✦ reading option. That one uses AI credits (you get a few free every day, with more on the Plus and Pro plans) and sends only the page images you choose securely for reading; Snapdeft doesn't store them afterwards.

You can copy the recognized text or save it as a .txt file. A few tips:

- OCR works best on sharp, high-contrast scans, which is one more reason to scan before the paper fades.
- Always double-check numbers. A smudged 8 can read as a 3, and OCR can't know which is right.
- Paste totals into a simple spreadsheet with columns for date, merchant, amount, category and file name. That spreadsheet becomes your expense summary.

## How long to keep receipts and whether digital copies count

This part depends on where you live and what the receipt is for. Tax authorities set their own rules on how long records must be kept, and those rules commonly run to several years. Many accept digital copies in place of paper, but some have conditions, such as the copy being complete and legible, or certain documents needing the original.

At the time of writing, rules differ significantly between countries and sometimes between types of business, so:

- Check your tax authority's official website for record-keeping guidance.
- Ask your accountant or tax adviser if you run a business or claim significant deductions.
- Check your employer's expense policy, since some require the original paper for reimbursement.
- Keep paper originals for high-value purchases, warranty claims and anything you may need to return.

## Common mistakes to avoid

- **Waiting until tax season.** By then, thermal receipts may be blank.
- **Cutting off the total or date** when cropping.
- **Blurry photos** from shooting at an angle in dim light. Retake them on the spot.
- **One giant, unnamed file** with no dates or order.
- **No backup.** A lost phone shouldn't mean lost records.
- **Trusting OCR blindly.** Spot-check every amount you copy.

## Wrapping up

A good receipt routine takes only a few minutes a week: scan the same day, shoot flat in good light against a dark background, name files by date, and combine each month into one PDF. Add OCR when you need searchable text, and check your local rules for how long to keep everything. If you're also scanning letters and forms, our guide to [scanning documents with your phone](/how-to/scan-documents-with-phone) covers multi-page paperwork, and [PDF compression explained](/blog/pdf-compression-explained) helps keep the archive small.`,
  faq: [
    {
      q: "Why do my receipts go blank over time?",
      a: "Most receipts are printed on thermal paper, which fades with time, heat, light and handling. Scanning them soon after you get them is the easiest way to keep a readable copy.",
    },
    {
      q: "Can I make one PDF out of many receipt photos?",
      a: "Yes. In the Scan & PDF tool, add all the photos, put them in order, rotate any sideways ones and create a single PDF. You can merge new pages into an existing PDF later.",
    },
    {
      q: "Are scanned receipts accepted for taxes?",
      a: "Many tax authorities accept digital copies, but rules and retention periods vary by country and situation. Check your tax authority's official guidance or ask an accountant before discarding paper originals.",
    },
  ],
};
