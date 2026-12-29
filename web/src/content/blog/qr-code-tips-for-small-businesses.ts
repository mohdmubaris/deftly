import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "qr-code-tips-for-small-businesses",
  title: "QR Code Tips for Small Businesses: Make Codes That Scan",
  description:
    "Static vs dynamic QR codes, sizing, contrast, quiet zones, Wi-Fi and contact codes, printing tips and how to protect customers from QR phishing scams.",
  category: "qr",
  tags: ["qr codes", "small business", "marketing", "printing", "security"],
  published: "2026-10-21",
  emoji: "phone",
  tools: ["qr-barcode"],
  body: `A QR code is one of the cheapest marketing tools a small business can use. It costs nothing to make, it fits on a table tent or a business card, and it saves customers from typing long web addresses on a phone keyboard. But a code that's too small, too faint or pointing at the wrong page is worse than no code at all, because people try it once, fail, and give up.

Here's how to choose the right type of code, design it so it scans on the first try, print it properly and keep your customers safe.

## Static vs dynamic QR codes

There are two kinds of QR codes, and the difference matters more than most people realize.

A **static** QR code stores the content directly inside the pattern. A link code literally contains the web address; a Wi-Fi code contains the network name and password. Nothing sits in between. The code works as long as the content it points to exists, it never expires, and no third party sees who scans it.

A **dynamic** QR code stores a short link to a redirect service. When someone scans it, they go to the service first, which then forwards them to your real page. That lets you change the destination later and see scan counts. The catch: if the service shuts down, changes its pricing or you stop paying, every printed code can stop working at once.

| | Static | Dynamic |
|---|---|---|
| Content stored | In the code itself | On a redirect server |
| Expires | Never | Depends on the provider |
| Edit after printing | No | Yes |
| Built-in scan stats | No | Usually |
| Third party involved | No | Yes |

The [Snapdeft QR & Barcode tool](/tools/qr-barcode) makes static codes. Creating and scanning codes is free (the only AI ✦ feature in the tool, a barcode price check, is optional), there's no redirect service, and your codes won't break because a subscription lapsed. If you want to edit a destination later, the simple trick is to point the code at a page on your own website that you control, such as yoursite.com/menu, and update that page instead.

## Smart ways to use QR codes

- **Menus.** Link to a mobile-friendly menu page rather than a PDF, which is awkward to zoom on a phone. Keep printed menus available for guests who prefer them.
- **Guest Wi-Fi.** A Wi-Fi code lets customers join your network without asking staff for the password. Snapdeft can create one and gives you a print-ready card. See our step-by-step guide to [creating a QR code for Wi-Fi](/how-to/create-qr-code-for-wifi).
- **Reviews.** Link straight to your review page on the platform you care about. A code by the register or on the receipt does more than a vague "find us online".
- **Contact cards.** A contact code (vCard) on your business card lets people save your name, phone and email in one tap.
- **Payments and bookings.** Link to your payment page or booking system. Only use the official link your payment provider gives you.
- **Email, phone and SMS.** Snapdeft can create codes that open a pre-filled email, dial a number or start a text, which is useful for "text us to order" signs.

## Design for reliable scanning

### Size

A rough rule of thumb is that the code should be at least one tenth of the expected scanning distance. In practice:

- Business cards and table tents: at least 2 cm (about 0.8 in) square, larger if the content is long.
- Posters on a wall: 10 cm (4 in) or more.
- Window signs read from the sidewalk: as large as you can make it.

The more data you put in, the denser the pattern becomes, and dense codes need more size. Short URLs make smaller, easier codes.

### Quiet zone

Every QR code needs a blank margin around it, called the quiet zone. The standard calls for four modules (the small squares) of empty space on each side. Designers often crop this away to make the layout tidier, and scanning gets unreliable as a result. Leave the margin.

### Contrast and color

Dark code on a light background works best. You can use your brand colors, but keep the contrast strong: navy on cream is fine, light gray on white is not. Avoid inverting the code (light on dark) because some older scanners still struggle with it, and avoid placing it over busy photos.

### Error correction

QR codes include redundant data so they can still be read if part of the code is dirty, scratched or covered. There are four levels, from L (about 7% recoverable) to H (about 30%). Higher levels make the pattern denser. Snapdeft lets you choose the level, and automatically uses the highest level when you add a logo in the middle, since the logo covers part of the code.

> Use a medium level for clean indoor signs and a higher level for anything outdoors, on a sticker, or with a logo.

## Test before you print

A code that scans on your phone may not scan on a customer's. Before a print run:

1. Test with at least two or three phones, ideally both iPhone and Android, using the built-in camera app.
2. Test from the real distance and angle people will use: across a table, from the queue, from the sidewalk.
3. Test in the actual lighting, including glare from glossy lamination and dim evening light.
4. Print one proof at final size and scan that, not just the screen version.
5. Check that the page loads quickly on mobile data, not only on your Wi-Fi.

You can also use the scan side of the [QR & Barcode tool](/tools/qr-barcode) to read the code and confirm the content is exactly right, with no typos in the URL.

## Printing tips

- **Download SVG for print.** Snapdeft offers PNG and SVG. SVG is a vector format that stays sharp at any size, which is what most printers prefer. PNG is fine for screens and small prints.
- **Matte beats glossy.** Glossy finishes create reflections that block the camera.
- **Avoid curved surfaces.** A code wrapped around a bottle or cup can distort. Keep it on a flat area.
- **Add a call to action.** A bare code gets ignored. Put a short line next to it that says what happens: "Scan for today's menu", "Scan to join our Wi-Fi", "Scan to leave a review". Include the plain web address underneath as a backup.

## Security: protect customers from quishing

QR phishing, sometimes called **quishing**, is when scammers put their own codes where people expect a legitimate one. A common trick is a sticker placed over a real code on a parking meter, poster or table, sending people to a fake payment or login page.

To protect your customers:

- Check your codes regularly, especially in public spaces, and look for stickers placed over them.
- Print codes directly onto materials rather than using stickers where you can, so a swap is more obvious.
- Use your own domain in links so customers can see the address they're going to is really yours.
- Never use a QR code to ask for passwords or card details on an unfamiliar page.

When Snapdeft scans a link code, it shows you the address before opening it and flags links that don't use HTTPS, so you can spot something odd. Encourage customers to glance at the address that pops up before tapping it.

## Measure results with UTM parameters

Static codes don't include scan counters, but you can still measure them. Add UTM parameters to the link so your analytics tool records where visits came from. For example:

\`yoursite.com/menu?utm_source=qr&utm_medium=print&utm_campaign=table-tent\`

Use a different campaign value for each placement (window, receipt, flyer) and you'll see which one actually drives visits. Keep the parameters short, since longer URLs make denser codes.

## Wrapping up

The best QR codes are boring in the right ways: static so they never expire, large enough, high contrast, surrounded by white space, tested on real phones and paired with a clear call to action. Make your codes with the free [QR & Barcode tool](/tools/qr-barcode), check your printed codes now and then for tampering, and use UTM tags to learn which placements are worth keeping. If you also share photos of your products, our [product photo background tips](/blog/product-photo-background-removal-tips) can help those look their best too.`,
  faq: [
    {
      q: "Do Snapdeft QR codes expire?",
      a: "No. Snapdeft creates static QR codes, so the content is stored inside the code itself with no redirect service. As long as the link or details in the code stay valid, the code keeps working.",
    },
    {
      q: "Can I change where a static QR code points after printing?",
      a: "Not directly, because the link is stored in the code. The workaround is to point the code at a page on your own website and update that page whenever things change.",
    },
    {
      q: "How big should a QR code be on a table tent?",
      a: "At least about 2 cm (0.8 in) square, with a blank margin around it. Go larger if the code holds a long link, and always test a printed proof from the distance customers will scan from.",
    },
  ],
};
