import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "sign-a-pdf-on-iphone-and-android",
  title: "How to Sign a PDF on iPhone and Android Without Printing",
  description:
    "Sign PDFs on your phone: built-in iPhone and Android options, a browser method that works anywhere, tips for a clean signature, and how to send it back.",
  category: "pdf",
  tags: ["pdf", "e-signature", "iphone", "android", "mobile"],
  published: "2026-09-08",
  emoji: "page",
  cover: "/blog/sign-a-pdf-on-iphone-and-android.webp",
  tools: ["pdf-editor", "pdf-scanner"],
  body: `A lease renewal, a school permission slip, a freelance contract: more and more paperwork arrives as a PDF with a line that says "sign here", usually when you are away from a desk. The good news is that you do not need a printer, a scanner or a laptop. Your phone can do the whole job in a couple of minutes. This guide covers the options built into iPhone and Android, a browser-based method that works on any phone, how to get a signature that looks neat rather than scribbled, and how to send the signed file back.

## Option 1: the tools already on your phone

### iPhone and iPad

On iPhone, Apple's **Markup** feature can add a signature to a PDF. You typically open the PDF from Mail or the Files app, tap the Markup (pen) icon, then use the plus button to add a signature. You draw it once with your finger, and iOS can remember it for next time. Menus and icons have moved between iOS versions, so if you can't find it, search Apple's support site for "Markup" on your current version.

Markup is handy for a quick signature, but it is fairly basic. Placing a date, filling several form fields, or reordering pages is more awkward, and the result depends on which app you opened the file from.

### Android

Android has no single built-in equivalent, because the PDF viewer depends on your phone maker and which apps are installed. Some Google and manufacturer apps include annotation or "fill and sign" tools; others only let you view. Check the menus of whatever opens PDFs on your phone, and if there is no signing option, use a browser-based tool instead.

## Option 2: sign in your browser

A browser tool sidesteps the iPhone/Android split, because the same steps work everywhere. Snapdeft's [PDF Editor](/tools/pdf-editor) runs in your phone's browser, and the file is processed on your device rather than uploaded to a server. Here is the basic flow:

1. Open the PDF in the editor (from Files, Downloads, or a share sheet).
2. Pick the **Sign** tool and create a signature: draw it, type your name in a script style, or use a photo of your signature on paper.
3. Tap where it should go, then drag and resize it to sit neatly on the line.
4. Add the **Date** stamp or a **Text** box if the form asks for a date, printed name or initials.
5. Export the signed PDF and share it straight back.

The editor also handles form filling, so if the document has typed fields you can complete them before signing. If you prefer a scanner-style workflow, the [Scan & PDF tool](/tools/pdf-scanner) has a Sign option too, which is useful when you are also turning paper pages into a PDF first. Both tools are free and run on your device, with optional AI features marked ✦ (such as summarizing a long agreement before you sign) that use AI credits.

Snapdeft also has iPhone and Android apps if you would rather work in an app than a browser tab.

## Getting a signature that looks clean

A finger signature on a small screen often looks shaky. A few habits help:

- **Rotate to landscape** before drawing. The wider pad gives you room for a natural stroke.
- **Draw larger than you need.** You can shrink a signature afterward without losing quality, but a tiny, cramped drawing stays cramped.
- **Use a stylus if you have one.** Even a cheap capacitive stylus feels closer to a pen.
- **Pick dark ink.** Black or dark blue reads well when the document is printed or faxed later. Avoid bright colors.
- **Try the photo method.** Sign a plain white sheet with a good pen, photograph it in even light, and use that image. It usually looks the most like your real signature.
- **Save it once.** Snapdeft remembers saved signatures on that device only, so you don't redraw them for every document, and you can delete them whenever you like.

> Tip: zoom in before placing the signature. It is much easier to line it up with the signature line at 150 to 200 percent than at full-page view.

## Saving and sending it back

How you save matters as much as how you sign. When you export from the PDF Editor, your annotations are flattened into the page, so the signature can't simply be dragged off or edited by whoever opens the file next. That is usually what the recipient expects.

Then send it back the way it arrived:

- **Email:** attach the exported PDF and give it a clear name, such as \`lease-renewal-signed.pdf\`.
- **Messaging apps:** use the share button to send it directly. Some apps compress images but leave PDFs intact.
- **Upload portals:** check the size limit first. If the file is too big, [reduce the PDF size](/how-to/reduce-pdf-size) before uploading.

If the document needs to go back as part of a bundle (for example, a signed form plus ID copies), you can [merge the PDF files](/how-to/merge-pdf-files) into one before sending.

## Which method should you use?

| Situation | Good choice |
|---|---|
| One quick signature on iPhone | Markup in Mail or Files |
| Android phone with no signing option | Browser-based PDF editor |
| Form with dates, text fields and initials | PDF Editor (Sign, Date and Text tools) |
| Paper document that needs a signature | Scan to PDF first, then sign |
| You want the file to stay on your device | An on-device tool such as Snapdeft |

## A brief word on legal validity

In many countries, a drawn or typed signature on a PDF is accepted for everyday agreements, and laws such as the US ESIGN Act and the EU's eIDAS regulation recognize electronic signatures in general terms. That said, rules differ by country and by document type. Some documents, such as certain property deeds, wills or notarized forms, may require a specific type of certified digital signature, a witness, or wet ink. If the stakes are high, check with the organization asking for the signature or a qualified professional. Our longer guide to [e-signing a PDF safely](/blog/how-to-e-sign-a-pdf-safely) goes into the different signature types and how to avoid common scams.

Also remember that a signature image is easy to copy. Only sign documents you have read, from senders you trust, and be wary of unexpected "please sign" emails with links to unfamiliar sites.

## Wrapping up

Signing a PDF on a phone no longer requires workarounds. iPhone users can often get by with Markup, while a browser-based editor gives you one consistent method on any phone, plus extras like dates, text and flattening. Draw your signature large and in dark ink, save it once, and export a flattened copy before you send it back.`,
  faq: [
    {
      q: "Can I sign a PDF on my phone without installing an app?",
      a: "Yes. A browser-based editor such as Snapdeft's PDF Editor works in Safari, Chrome and other modern mobile browsers. You open the file, add your signature, and export the signed PDF without installing anything.",
    },
    {
      q: "Is my signature uploaded anywhere when I sign in the browser?",
      a: "With Snapdeft, the PDF and your signature are processed on your device. Saved signatures are kept in that browser only, and you can delete them at any time. Only optional AI features send the file you choose to an AI provider, and Snapdeft doesn't store it.",
    },
    {
      q: "Is a signature drawn on a phone legally binding?",
      a: "For many everyday agreements, electronic signatures are accepted in a lot of countries, but rules vary by country and document type. Some documents need a certified digital signature, a witness or a handwritten signature, so check with the requesting party when in doubt.",
    },
  ],
};
