import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "qr-codes-for-restaurants",
  title: "QR Codes for Restaurants: Menus, Table Tents and Safety",
  description:
    "A practical guide to restaurant QR codes: PDF vs web menus, table tent sizing and contrast, accessibility, updating printed codes and avoiding QR scams.",
  category: "qr",
  tags: ["qr codes", "restaurants", "menus", "small business", "printing"],
  published: "2026-09-24",
  emoji: "phone",
  cover: "/blog/qr-codes-for-restaurants.webp",
  tools: ["qr-barcode"],
  body: `QR codes have become a normal part of eating out. Guests scan one to see the menu, join the Wi-Fi, leave a review or sometimes order and pay. Done well, a QR code saves reprinting costs and lets you change prices the same afternoon. Done badly, it frustrates guests, excludes people without a smartphone and can even become a target for scammers. This guide walks through the decisions a restaurant, café or food truck actually faces, from what the code should point to, to how big to print it.

## What should the code point to?

Most menu QR codes lead to one of two things: a PDF of the menu or a web page.

| | PDF menu | Web page menu |
|---|---|---|
| Setup | Export your existing design | Needs a website or menu page |
| Reading on a phone | Pinch and zoom on a page sized for paper | Text reflows to fit the screen |
| Updating | Replace the file at the same address | Edit the page |
| Accessibility | Often poor for screen readers | Better when built with real text |
| Load time | Can be slow if the file is large | Usually faster |

A PDF is the quickest way to start, especially if your menu is already designed for print. If you go this route, keep the file small (compressing a PDF menu is covered in [our PDF compression guide](/blog/pdf-compression-explained)) and consider a layout that reads well on a narrow screen: one column, large type, and no text baked into images.

A web page is better in the long run. Text resizes, screen readers can read it, and guests on a slow connection get something usable quickly. Many website builders and point-of-sale systems include a menu page you can link to.

## Static codes and how to keep them up to date

A standard QR code is **static**: the link is encoded directly in the pattern, and it can't be changed after printing. That sounds limiting, but there is a simple workaround: point the code at an address *you* control and change what lives there.

- Link to a page such as \`yourrestaurant.com/menu\` rather than a long file link from a cloud drive that may change.
- When the menu changes, update the page or replace the PDF at the same address. The printed codes keep working.
- Avoid pointing codes at third-party short links you don't own. If that service shuts down or changes terms, every table tent stops working.

"Dynamic" QR services offer editable redirects and scan statistics, often for a subscription. They can be useful, but if you own a domain, a stable address on your own site gives you the same flexibility without the dependency.

You can create a link code with the free [QR & Barcode tool](/tools/qr-barcode). It runs in your browser, and lets you download the result as PNG or SVG. SVG is the better choice for print because it stays sharp at any size.

## Table tents, stickers and sizing

A code that is technically valid can still be hard to scan in a dim dining room. Some practical rules:

- **Size for the distance.** A common rule of thumb is that the code should be at least about one tenth of the scanning distance. For a table tent read from 30 to 40 cm away, a code roughly 3 to 4 cm wide is a sensible minimum, and larger is more forgiving.
- **Keep strong contrast.** Dark code on a light background works best. Light codes on dark backgrounds, low-contrast brand colors and busy photos behind the code all cause failures. The tool warns you when your colors are too close.
- **Leave a quiet zone.** Keep a clear margin around the code, ideally at least four modules (the small squares) wide. Don't let borders or text crowd it.
- **Watch the finish.** Glossy lamination can reflect overhead lights. A matte finish scans more reliably.
- **Mind the logo.** A small logo in the center is fine if error correction is set high, and Snapdeft locks it to High when you add one. Test before printing a batch.
- **Add a short label.** A few words such as "Scan for menu" or "Scan for Wi-Fi" tell guests what to expect and make a swapped sticker easier to spot.

> Tip: print one test tent, put it on a real table at dinner-time lighting, and scan it with a couple of different phones, including an older one, before you print the full run.

## Accessibility: keep printed menus available

QR menus are convenient, but they shouldn't be the only option. Some guests don't own a smartphone, have a flat battery, have limited data, or find small screens hard to read. Others use screen readers that cope poorly with image-heavy PDFs.

- Keep a few printed menus available and make it clear guests can ask for one.
- If you use a web menu, use real text, good contrast and readable font sizes, and list allergen information in text rather than icons alone.
- Include prices on the menu itself, not only in an ordering flow.

Rules on menu information, such as allergen and calorie labeling, vary by country and region and can change, so check your local food authority's current guidance.

## QR code scams and how to protect guests

"Quishing" is phishing through QR codes. In a restaurant setting, the risk is usually a sticker placed over your real code that sends guests to a fake payment or login page. Because guests can't read a QR code by eye, they often trust it without thinking.

- **Check your codes regularly**, especially those in outdoor seating or near the entrance. Look for stickers layered on top.
- **Print codes directly** on tents or menus rather than using stickers that are easy to cover with another sticker.
- **Use a recognizable domain.** If the code opens your own website, guests can see they are in the right place.
- **Never ask for card details or logins through a menu code.** If you use QR ordering and payment, make sure it runs through a provider you chose and that the payment page shows the expected address.

A scanner that shows the link before opening it helps too. Snapdeft's scanner displays what a code contains first and flags plain \`http\` links, so you can check where it goes. Our article on [QR code tips for small businesses](/blog/qr-code-tips-for-small-businesses) covers more general practices.

## Beyond the menu

The same approach works for other things guests want at the table:

- **Wi-Fi:** a Wi-Fi QR code lets guests join without spelling out the password. See [how to create a QR code for Wi-Fi](/how-to/create-qr-code-for-wifi), and use a separate guest network.
- **Reviews and social links:** link straight to your review page.
- **Contact details:** a contact code can save your phone number and address for catering inquiries.

The QR & Barcode tool is free to use, with optional AI features marked ✦ elsewhere in the app that use AI credits. Generating and scanning codes doesn't need them.

## Wrapping up

A good restaurant QR code points to an address you own, is printed large and high-contrast enough to scan in real lighting, and sits alongside printed menus rather than replacing them. Check your codes now and then for tampering, keep the destination fast and readable on a phone, and you will get the convenience without the frustration.`,
  faq: [
    {
      q: "Can I change where a printed QR code goes?",
      a: "Not the code itself if it is static, because the link is encoded in the pattern. Instead, point the code at a page you control, such as yourrestaurant.com/menu, and update that page or the file stored at that address whenever the menu changes.",
    },
    {
      q: "How big should a menu QR code be on a table tent?",
      a: "A common rule of thumb is about one tenth of the scanning distance, so roughly 3 to 4 cm wide for a table tent read from 30 to 40 cm away. Larger is more forgiving in dim lighting. Always test a printed sample first.",
    },
    {
      q: "Do I still need printed menus if I have a QR menu?",
      a: "It is good practice to keep some printed menus. Not every guest has a smartphone, data or a charged battery, and some find small screens hard to read. Local rules on menu information vary, so check your local guidance.",
    },
  ],
};
