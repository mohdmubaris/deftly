import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "ean-vs-upc-barcode-types",
  title: "EAN vs UPC and Other Barcode Types, Explained Simply",
  description:
    "EAN-13, UPC-A, EAN-8, UPC-E, Code 128, Code 39, QR and Data Matrix compared: what each barcode is for, how GS1 numbers work, and how to scan them.",
  category: "qr",
  tags: ["barcodes", "ean", "upc", "gs1", "retail"],
  published: "2026-10-29",
  emoji: "phone",
  cover: "/blog/ean-vs-upc-barcode-types.webp",
  tools: ["qr-barcode"],
  body: `Turn over almost any product and you will find a block of black and white bars with a number underneath. Look at a shipping label and you will see a different, denser kind of barcode. Open a boarding pass and there is a square one. They all store data for a machine to read, but they are designed for different jobs, and choosing the wrong one can cause real problems if you sell products. This guide explains the common barcode types in plain language, how retail product numbers work, and how to read any of them with a phone camera.

## Two families: linear and 2D

Barcodes fall into two broad groups:

- **Linear (1D) barcodes** are the familiar rows of bars. They store a short string, usually a number, and are read across their width. EAN, UPC, Code 128 and Code 39 are all linear.
- **2D barcodes** store data in a grid of squares or dots, so they hold far more information in a small space and can survive some damage. QR codes and Data Matrix are the best known.

## Retail product barcodes: EAN and UPC

These are the barcodes scanned at a supermarket checkout. They encode a **GTIN** (Global Trade Item Number), which identifies a specific product, such as one flavor and size of a drink.

### UPC-A

UPC-A holds 12 digits and has long been the standard in the United States and Canada. The digits include a company prefix, an item reference and a final **check digit**, which is calculated from the other digits so a scanner can detect a misread.

### EAN-13

EAN-13 holds 13 digits and is used in most of the rest of the world. It is essentially a superset of UPC-A: a UPC-A number can be expressed as an EAN-13 by adding a leading zero. Modern checkout systems in North America generally read EAN-13 as well, which is why imported goods scan without trouble.

The first few digits of an EAN-13 are often described as a "country code", but they really indicate which national GS1 organization issued the company prefix, not where the product was made.

### EAN-8 and UPC-E

Small packages, such as a lip balm or a pack of gum, may not have room for a full-size barcode.

- **EAN-8** is a shorter 8-digit code for very small items, issued separately rather than derived from an existing EAN-13.
- **UPC-E** is a compressed form of certain UPC-A numbers, squeezing out zeros to produce a shorter barcode that still represents the full 12-digit number.

## Quick comparison

| Type | Kind | Typical data | Common use |
|---|---|---|---|
| UPC-A | Linear | 12 digits | Retail products, mainly US and Canada |
| EAN-13 | Linear | 13 digits | Retail products worldwide, books (ISBN) |
| EAN-8 | Linear | 8 digits | Very small retail packages |
| UPC-E | Linear | 6 digits shown, 12 represented | Small US retail packages |
| Code 128 | Linear | Letters, numbers, symbols | Shipping labels, logistics, inventory |
| Code 39 | Linear | Uppercase letters, numbers, a few symbols | Asset tags, industrial and older systems |
| QR code | 2D | Up to a few thousand characters | Links, Wi-Fi, payments, tickets |
| Data Matrix | 2D | Compact, many characters | Small parts, electronics, healthcare |

## Logistics and internal barcodes: Code 128 and Code 39

Not every barcode is meant for a checkout.

**Code 128** can encode the full range of letters, numbers and common symbols in a fairly compact form. It is widely used on shipping labels and in warehouses. A standardized variant called GS1-128 carries structured information such as batch numbers, expiry dates and shipping container codes.

**Code 39** is older and less dense. It handles uppercase letters, digits and a few symbols, and it doesn't require a check digit. You will see it on equipment asset tags, ID badges and in some government and industrial settings. It is easy to print and read, but takes more space for the same data than Code 128.

If you need barcodes only inside your own business, for instance to label shelves or track equipment, Code 128 is usually a sensible default.

## 2D codes: QR and Data Matrix

**QR codes** are the most familiar 2D format. They can hold links, plain text, contact cards and Wi-Fi details, and phones read them easily. Built-in error correction lets a QR code survive smudges or a small logo in the middle. You can create one for free with Snapdeft's [QR & Barcode tool](/tools/qr-barcode), and our guide to [Wi-Fi QR codes](/blog/wifi-qr-code-guide) explains one of the most popular uses.

**Data Matrix** codes are square with a solid L-shaped border on two sides. They can be printed or etched very small, which is why they appear on circuit boards, surgical instruments and medicine packaging.

Retail is also gradually moving toward 2D codes on packaging, which can carry more product information than a single number. GS1 has published plans and standards for this transition, and timelines differ by country and sector, so check GS1's current guidance if it affects your products.

## GS1 numbers: what sellers need to know

If you plan to sell physical products through retailers or large online marketplaces, the barcode number matters more than the barcode image.

- **GTINs are allocated through GS1**, the nonprofit standards body, usually via a national GS1 member organization. Companies typically license a company prefix and then assign numbers to their own products.
- **Many retailers and marketplaces require GS1-issued numbers**, and some check them against GS1's database. Numbers bought cheaply from resellers may have been registered to another company, which can lead to listings being rejected or mismatched. Policies vary and change, so check the requirements of each retailer or marketplace you plan to use, and GS1's own site for current pricing and rules.
- **Each product variant usually needs its own GTIN.** A different size, color or pack count is generally a different product.
- **Generating the barcode image is the easy part.** Once you have a valid number, any compliant generator or your packaging designer can produce the EAN or UPC graphic. Pay attention to the size, quiet zones and print contrast guidelines your printer or retailer gives you.

For barcodes used only in your own shop or warehouse, you don't need GS1 numbers at all. Internal codes in Code 128 or QR work fine.

## Reading barcodes with a phone camera

You don't need a handheld scanner to read most barcodes. The scanner in the QR & Barcode tool uses your phone or laptop camera, or a photo or screenshot of a code, and recognizes QR codes, EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Data Matrix and several other formats. It runs in your browser and keeps a history on your device, with notes you can add to each scan. There is a step-by-step walkthrough in [how to read a barcode online](/how-to/read-barcode-online).

When the scanner recognizes a valid retail product number, you can also run **Price check ✦**, an optional AI feature that uses AI credits. Only the barcode number is sent for the lookup, and Snapdeft doesn't store it. Everything else in the tool is free.

> Tip: if a linear barcode won't scan, hold the phone so the bars run across the screen, fill most of the frame with the code, and avoid glare from shiny packaging.

## Wrapping up

EAN-13 and UPC-A are two versions of the same idea: a retail product number that any checkout can read. EAN-8 and UPC-E are compact versions for small packs, Code 128 and Code 39 handle logistics and internal labels, and QR and Data Matrix store much more data in a small square. If you sell through retailers, get your numbers from GS1 and check each channel's rules. For everything else, including simply reading a code, your phone camera is enough.`,
  faq: [
    {
      q: "What is the difference between EAN and UPC?",
      a: "UPC-A uses 12 digits and is most common in the US and Canada. EAN-13 uses 13 digits and is used in most other countries. A UPC-A number can be written as an EAN-13 by adding a leading zero, and most modern checkout systems read both.",
    },
    {
      q: "Can I make up my own barcode numbers for products?",
      a: "For internal use, such as shelf labels or equipment tags, yes. For selling through retailers or large marketplaces, many require GS1-issued GTINs and may reject other numbers. Check each retailer's current rules and GS1's guidance.",
    },
    {
      q: "Can my phone read product barcodes as well as QR codes?",
      a: "Yes. Browser-based scanners like Snapdeft's read common product barcodes such as EAN-13 and UPC-A, plus Code 128, Code 39, Data Matrix and QR codes, using the camera or a photo of the code.",
    },
  ],
};
