import type { HowToGuide } from "./landing-types";

/**
 * Task guides (/how-to/[slug]).
 * Steps mirror what the tools really do (src/components/tools/*):
 * - Compressor: presets "Fit under 16 MB (WhatsApp)", "Email (25 MB)", "Small (≈ 40%)", "Custom size"; photos as JPG/WebP
 *   with a max photo size; video re-encoded to MP4 in the browser; PDFs are re-rendered page by page as JPEG images.
 * - Scan & PDF: Make PDF (camera or images, reorder/rotate, A4/Letter/Fit, margins), Merge, Compress, Sign, Read text
 *   (on-device English/Arabic reader + optional Enhanced AI OCR), Chat with PDF, Fill form.
 * - PDF Studio: draw/type/photo signature remembered on this device, date stamp, annotations flattened on export.
 * - Background Remover: on-device models (Best quality / People / Fast) or HD cutout (AI), backdrops, One-tap product shot.
 * - QR & Barcode: create Wi-Fi codes (PNG/SVG/print), scan by camera or image, Price check (AI).
 * - Voice Recorder: record or upload, Transcribe + summary (AI; UI button reads "Summarise"), export .txt/.md/.docx.
 * - Notes & To-do: Voice → to-do (Speak up to 10 minutes or Paste text, AI), review before saving, reminders.
 * - Image Converter: HEIC/PNG/JPG/WebP/AVIF in, JPG/PNG/WebP/AVIF/PDF/… out, resize presets incl. passport sizes,
 *   "Remove hidden info" strips GPS, camera details and dates.
 */
export const HOW_TO_GUIDES: HowToGuide[] = [
  {
    slug: "compress-video-for-whatsapp",
    title: "How to compress a video for WhatsApp (under 16 MB)",
    description:
      "Shrink a video so it fits WhatsApp's media limit. Pick “Fit under 16 MB” in Snapdeft's Compressor — it runs in your browser and nothing is uploaded.",
    h1: "How to compress a video for WhatsApp",
    intro:
      "WhatsApp only sends fairly small videos as regular media, so long clips from a modern phone often bounce. Snapdeft's **Compressor** has a “Fit under 16 MB” preset that works out the right quality for you, right in your browser.",
    tool: "compressor",
    emoji: "clamp",
    totalTime: "PT3M",
    needs: ["The video you want to send", "A recent Chrome, Edge or Safari browser"],
    steps: [
      { name: "Open the Compressor", text: "Go to the Compressor and drop in your video. You can add several clips and they'll be processed one after another." },
      { name: "Pick the WhatsApp preset", text: "Choose “Fit under 16 MB (WhatsApp)” as the target size. Snapdeft aims a little below the limit so the file isn't rejected." },
      { name: "Compress", text: "Press Compress and wait for the progress bar. Longer and higher-resolution videos take more time because the work happens on your own device." },
      { name: "Save and send", text: "Download the new MP4 (or all files as a .zip), then attach it in WhatsApp as a video." },
    ],
    sections: [
      {
        heading: "What WhatsApp's size limit means in practice",
        body: "At the time of writing, WhatsApp accepts videos of roughly **16 MB** when you send them as normal media, and much larger files when you send them as a *document*. Sending as a document keeps the original quality, but the person has to download it before it plays and it won't show as a preview in the chat.\n\nThe limit is about file size, not length. A one-minute 4K clip can be far bigger than a five-minute video recorded at a lower resolution, so the compressor lowers resolution and bitrate together until the file fits. For more options, see [how to send large videos on WhatsApp](/blog/send-large-videos-on-whatsapp).",
      },
      {
        heading: "Getting the best quality from a small file",
        body: "- **Trim first.** A shorter clip leaves more of the 16 MB budget for picture quality, so cut the parts you don't need before compressing.\n- **Very long videos will look soft.** Squeezing ten minutes into 16 MB means low detail; split it into parts or send it as a document instead.\n- **Already small?** If the video is under the target, Snapdeft keeps your original rather than making it worse.\n\n> If your browser can't read the video (often iPhone HEVC clips on Firefox or older Windows), try Chrome, Edge or Safari, or the Snapdeft app.",
      },
      {
        heading: "Your video stays on your device",
        body: "Compression runs entirely in your browser. The video is never uploaded and never stored on Snapdeft's servers, which matters for family clips and work recordings alike. The trade-off is speed: a fast laptop finishes much sooner than an older phone, and keeping the tab open in the foreground helps. If you need to compress many clips regularly, the Snapdeft app does the same job on your phone. Because nothing is uploaded, you also don't need a fast connection or an account to compress a clip. Read more about [why on-device processing keeps files private](/blog/keep-your-files-private-on-device-processing).",
      },
    ],
    faqs: [
      { q: "Will compressing change the format of my video?", a: "Yes. The result is saved as an MP4, which plays in WhatsApp and on almost every phone and computer." },
      { q: "Why did my video lose its sound?", a: "A few browsers can compress the picture but can't encode audio. Snapdeft tells you when that happens; trying a recent Chrome, Edge or Safari usually fixes it." },
      { q: "Can I compress several videos at once?", a: "Yes. Add as many as you like and they're compressed one after another. When they're done you can download each file or everything as a .zip." },
    ],
    relatedGuides: ["compress-images-for-email", "reduce-pdf-size", "record-meeting-notes"],
    relatedPairs: [],
  },
  {
    slug: "reduce-pdf-size",
    title: "How to reduce PDF file size for email and uploads",
    description:
      "Make a large PDF small enough for email or an upload form. Set a target size in Snapdeft's Compressor and the PDF is shrunk in your browser, never uploaded.",
    h1: "How to reduce the size of a PDF",
    intro:
      "Scanned contracts and photo-heavy PDFs can easily be too big for an email or a portal upload. Snapdeft's **Compressor** rebuilds the PDF to fit a size you choose, without sending it anywhere.",
    tool: "compressor",
    emoji: "clamp",
    totalTime: "PT2M",
    needs: ["The PDF you want to shrink", "A phone or computer with a modern browser"],
    steps: [
      { name: "Add your PDF", text: "Open the Compressor and drop in one or more PDFs. Videos and photos can go in the same batch." },
      { name: "Choose a target", text: "Pick “Email (25 MB)”, “Small (≈ 40%)” or “Custom size” and type the limit your upload form gives, for example 2 MB." },
      { name: "Compress", text: "Press Compress. Each page is re-rendered and saved at the quality that fits your target." },
      { name: "Check and download", text: "Open the result to make sure small text is still readable, then download it." },
    ],
    sections: [
      {
        heading: "How the compression works (and its one trade-off)",
        body: "Snapdeft redraws every page as a JPEG image and rebuilds the PDF, keeping each page's size and orientation. That works extremely well for scans, photographed receipts and image-heavy brochures, which is where most PDF bloat comes from.\n\nThe trade-off: **text in the compressed copy is no longer selectable or searchable**, because each page becomes a picture. Keep your original if you'll need to copy text later, or run the compressed copy through [Read text](/tools/pdf-scanner) to pull the words back out. For the background, read [PDF compression explained](/blog/pdf-compression-explained).",
      },
      {
        heading: "Picking the right target size",
        body: "- **Upload portals** often state a limit such as 2 MB or 5 MB per file. Use *Custom size* and enter that number; Snapdeft aims slightly below it.\n- **Email:** Gmail allows attachments up to 25 MB in total per message at the time of writing, and other providers are often lower, so choose a target well under the limit if you're attaching several files.\n- **Long documents** spread the budget across every page, so a 100-page PDF squeezed to 1 MB will look rough. Split it or choose a bigger target.\n\n> Already small enough? Snapdeft keeps your original instead of making it worse.",
      },
    ],
    faqs: [
      { q: "Is my PDF uploaded to compress it?", a: "No. The PDF is opened and rebuilt inside your browser. It never leaves your device and is never stored on Snapdeft's servers." },
      { q: "Why can't I select text after compressing?", a: "Each page is saved as an image to make the file smaller. Keep the original for copying text, or use Read text in Scan & PDF to extract it." },
      { q: "Can I compress a password-protected PDF?", a: "Only if your browser can open it. Remove the password in the app that created it first, then compress the unlocked copy." },
    ],
    relatedGuides: ["merge-pdf-files", "compress-images-for-email", "make-a-pdf-from-photos"],
    relatedPairs: ["pdf-to-jpg", "jpg-to-pdf"],
  },
  {
    slug: "scan-documents-with-phone",
    title: "How to scan documents with your phone into a PDF",
    description:
      "Use your phone's camera to scan paper documents into one tidy PDF. Snap each page in Snapdeft, reorder and rotate, then save — free and on your device.",
    h1: "How to scan documents with your phone",
    intro:
      "You don't need a scanner to send a signed form or a stack of receipts. Snapdeft's **Scan & PDF** tool lets you photograph each page with your phone camera and turns them into a single PDF in your browser.",
    tool: "pdf-scanner",
    emoji: "page",
    totalTime: "PT3M",
    needs: ["A phone with a camera", "The paper documents", "Good, even light"],
    steps: [
      { name: "Open Make PDF", text: "Open Scan & PDF on your phone and stay on the Make PDF tab." },
      { name: "Snap each page", text: "Tap Take a photo and capture the first page, then use Camera under the page list to add the rest." },
      { name: "Tidy the pages", text: "Move pages earlier or later, rotate any that came out sideways, and remove retakes." },
      { name: "Set page size", text: "Choose A4, Letter or Fit to photo, pick margins and give the file a name." },
      { name: "Create and save", text: "Build the PDF and download or share it straight from your phone." },
    ],
    sections: [
      {
        heading: "Tips for sharp, readable scans",
        body: "- **Light matters most.** Daylight from a window beats the flash, which tends to leave a glare spot on glossy paper.\n- **Hold the phone flat** above the page so the text isn't skewed, and fill the frame with the paper.\n- **Use a dark, plain surface** under white paper so the edges stand out.\n- **Check every page** in the preview before you build the PDF; retaking a blurry photo now is easier than later.\n\nFor receipts specifically, see [how to scan receipts](/blog/how-to-scan-receipts).",
      },
      {
        heading: "After scanning: make it searchable, smaller or signed",
        body: "A phone scan is a set of photos inside a PDF, so the text isn't searchable yet. Use the **Read text** tab to pull out the words on your device, or the optional *Enhanced AI OCR* (AI ✦) for handwriting and tables.\n\nIf the file is too big for an email or upload form, the [Compressor](/tools/compressor) can shrink it to a target size. Need to sign it? The **Sign** tab lets you draw or type your signature and place it on the page. All of the free steps run on your device: your scans never leave it and are never stored on Snapdeft's servers.",
      },
    ],
    faqs: [
      { q: "Does Snapdeft straighten or crop my photos automatically?", a: "No. Pages are used as photographed, so frame the paper carefully. You can rotate pages and choose margins and page size before building the PDF." },
      { q: "Can I add photos I already took?", a: "Yes. Instead of the camera, choose Add photos or images and pick JPG, PNG, WebP or HEIC files from your gallery." },
      { q: "Is there a page limit?", a: "There's no fixed limit; very long scans just depend on your phone's memory. For big documents, scan in sections and merge the PDFs afterward." },
    ],
    relatedGuides: ["make-a-pdf-from-photos", "extract-text-from-image", "sign-a-pdf-online"],
    relatedPairs: ["jpg-to-pdf", "heic-to-jpg"],
  },
  {
    slug: "sign-a-pdf-online",
    title: "How to sign a PDF online without printing it",
    description:
      "Add your signature to a PDF without printing or scanning. Draw, type or photograph it in Snapdeft's PDF Studio, place it on the page and download it.",
    h1: "How to sign a PDF online",
    intro:
      "Printing a form just to sign it and scan it back is slow. In Snapdeft's **PDF Studio** you can draw, type or upload your signature, drop it where it belongs and share the signed PDF — all inside your browser.",
    tool: "pdf-editor",
    emoji: "memo",
    totalTime: "PT2M",
    needs: ["The PDF you need to sign", "A finger, stylus or mouse to draw your signature"],
    steps: [
      { name: "Open your PDF", text: "Open PDF Studio and choose the PDF you've been asked to sign." },
      { name: "Create your signature", text: "Pick the signature tool, then draw it, type your name or use a photo of your signature in black, blue or red ink." },
      { name: "Place it", text: "Tap the spot on the page where the signature goes, then move or resize it until it sits neatly on the line." },
      { name: "Add the date", text: "Use the date tool if the form asks for one, and fill in any other fields." },
      { name: "Save and send", text: "Export the PDF and download or share it back. Your marks are flattened into the pages so they can't be shifted." },
    ],
    sections: [
      {
        heading: "Is a drawn signature legally valid?",
        body: "In many countries a simple electronic signature — a drawn or typed signature on a PDF — is accepted for everyday paperwork such as rental forms, permission slips and supplier agreements. Some documents, like certain property, court or government forms, may require a certified digital signature or a wet-ink original. Rules vary by country and by organization, so if in doubt, ask whoever sent you the document what they accept.\n\nFor a fuller checklist, read [how to e-sign a PDF safely](/blog/how-to-e-sign-a-pdf-safely).",
      },
      {
        heading: "Keeping your signature private",
        body: "Your PDF and signature are handled entirely in your browser. They never leave your device and are never stored on Snapdeft's servers. If you switch on *Remember on this device*, the signature is saved only in this browser so you can reuse it next time; turn it off on a shared or public computer.\n\n> Prefer a quick one-off? The **Sign** tab in [Scan & PDF](/tools/pdf-scanner) also lets you draw or type a signature, tap where it goes and download the signed copy.",
      },
    ],
    faqs: [
      { q: "Can I sign on my phone?", a: "Yes. Drawing with your finger on a phone screen works well. Turn the phone sideways for a wider signing area." },
      { q: "Can someone move or remove my signature after I send it?", a: "When you export, the signature is flattened into the page rather than left as a loose layer, so it can't simply be dragged off in a PDF reader." },
      { q: "Can I add initials on several pages?", a: "Yes. Create a typed or drawn mark once, then place it on each page that needs it before exporting." },
    ],
    relatedGuides: ["scan-documents-with-phone", "merge-pdf-files", "reduce-pdf-size"],
    relatedPairs: ["jpg-to-pdf", "pdf-to-jpg"],
  },
  {
    slug: "remove-background-from-photo",
    title: "How to remove the background from a photo for free",
    description:
      "Cut out a person, pet or object and get a transparent PNG. Snapdeft's free Background Remover runs on your device, with an optional HD cutout using AI.",
    h1: "How to remove the background from a photo",
    intro:
      "Whether it's a profile picture, a sticker or a slide, a clean cut-out makes the subject stand out. Snapdeft's **Background Remover** finds the subject automatically and lets you save it transparent or on a new backdrop.",
    tool: "background-remover",
    emoji: "scissors",
    totalTime: "PT1M",
    needs: ["A JPG, PNG or WebP photo", "A phone or computer with a modern browser"],
    steps: [
      { name: "Add your photo", text: "Open the Background Remover and drop in a photo, or several for batch editing." },
      { name: "Pick the engine", text: "Use the free on-device option, or choose HD cutout (AI ✦) for the cleanest edges if you're signed in." },
      { name: "Remove the background", text: "Press Remove background. If it keeps the wrong thing, tap the subject you want to keep." },
      { name: "Choose a backdrop", text: "Leave it transparent, pick a color, set a custom color or blur the original background." },
      { name: "Download", text: "Save as PNG to keep transparency, or JPG for a smaller file with a solid background." },
    ],
    sections: [
      {
        heading: "Free on-device removal vs. HD cutout",
        body: "The free option runs a model directly in your browser. Photos never leave your device and are never stored on Snapdeft's servers, and it's unlimited. You can choose **Best quality** for any subject, **People** for portraits with fine hair, or **Fast** for older phones. The first run downloads the model once.\n\n**HD cutout (AI ✦)** uses AI credits — you get a few free each day when signed in. Only the photo you choose is sent to an AI provider when you press Remove background, and it isn't stored by Snapdeft. It's worth it for tricky edges like fur, glass or busy backgrounds.",
      },
      {
        heading: "Getting a clean cut-out",
        body: "- **Contrast helps.** A subject that's clearly separated from the background, in decent light, gives the sharpest edge.\n- **Hair and fur:** try the People model for portraits, or HD cutout for pets.\n- **Wrong subject picked?** Tap the person or object you want to keep and it'll focus on that.\n- **Need it for a listing?** The *One-tap product shot* option makes a square image on white with a soft shadow — see [how to make product photos with a white background](/how-to/make-product-photos-white-background).",
      },
    ],
    faqs: [
      { q: "Which format keeps the background transparent?", a: "PNG. If you download a JPG, transparent areas are filled with white because JPG doesn't support transparency." },
      { q: "Can I replace the background with a scene?", a: "Yes. The AI background option (AI ✦) generates a new scene from a short description or style. Only your text prompt is sent, not your photo." },
      { q: "How many photos can I do at once?", a: "You can add a batch, edit each one, then download them all together as a ZIP." },
    ],
    relatedGuides: ["make-product-photos-white-background", "passport-photo-size", "convert-iphone-photos-to-jpg"],
    relatedPairs: ["jpg-to-png", "png-to-jpg", "webp-to-png"],
  },
  {
    slug: "make-product-photos-white-background",
    title: "How to make product photos with a white background",
    description:
      "Turn phone snaps into clean, square product photos on white with a soft shadow. Snapdeft's One-tap product shot is free, batch-friendly and on-device.",
    h1: "How to make product photos with a white background",
    intro:
      "Marketplaces and online shops look more trustworthy when every product sits on the same clean backdrop. Snapdeft's **One-tap product shot** cuts out the item, centers it on white with a soft shadow and sizes it for listings.",
    tool: "background-remover",
    emoji: "sparkles",
    totalTime: "PT5M",
    needs: ["Photos of your products", "A phone or computer", "Soft, even light when shooting"],
    steps: [
      { name: "Add your product photos", text: "Open the Background Remover and drop in all the shots for your catalog at once." },
      { name: "Remove backgrounds", text: "Press Remove background to process the whole batch on your device." },
      { name: "Use One-tap product shot", text: "Turn on One-tap product shot for a square, centered image with breathing room around the item." },
      { name: "Pick backdrop and size", text: "Choose the White or soft gray studio backdrop, keep the soft shadow on, and select 2000 px for marketplaces." },
      { name: "Download all", text: "Export everything as a ZIP of JPGs or PNGs ready to upload." },
    ],
    sections: [
      {
        heading: "Shoot for an easy cut-out",
        body: "The cleaner the original, the cleaner the result. Place the product on a plain surface that contrasts with it, shoot near a window for soft light, and fill most of the frame. Avoid strong shadows from overhead lights; Snapdeft adds its own subtle contact shadow so the item doesn't look like it's floating.\n\nShiny, transparent or very fluffy products are the hardest. For those, the **HD cutout (AI ✦)** option, which uses AI credits, usually gives crisper edges. More ideas in [product photo background removal tips](/blog/product-photo-background-removal-tips).",
      },
      {
        heading: "Marketplace image rules to check",
        body: "Many marketplaces prefer a square image with a pure white or neutral background and the product filling most of the frame, and some require a minimum size. The 2000 × 2000 option covers the common zoom requirements, while 1080 px suits social posts. Requirements change and differ by store, so check your marketplace's current seller guidelines.\n\n- Keep the same backdrop and size across your catalog for a consistent shop.\n- Download PNG if you'll edit further, JPG for smaller uploads.\n\nThe free on-device path keeps your product photos private: they never leave your device and are never stored on Snapdeft's servers.",
      },
    ],
    faqs: [
      { q: "Can I put products on something other than white?", a: "Yes. Choose the soft gray backdrop for a studio look, any color swatch or custom color, or generate a scene with AI background (AI ✦)." },
      { q: "Will every photo get the same framing?", a: "Yes. One-tap product shot centers each item on a square canvas with similar padding, so your listing grid looks consistent." },
      { q: "Do I need an account?", a: "No for the free on-device removal and product shots. Signing in is only needed for AI features like HD cutout and AI backgrounds." },
    ],
    relatedGuides: ["remove-background-from-photo", "compress-images-for-email", "create-qr-code-for-wifi"],
    relatedPairs: ["png-to-jpg", "jpg-to-webp"],
  },
  {
    slug: "create-qr-code-for-wifi",
    title: "How to create a QR code for your Wi-Fi network",
    description:
      "Let guests join your Wi-Fi by scanning a code instead of typing a password. Make a Wi-Fi QR code in Snapdeft, style it, then download or print it.",
    h1: "How to create a QR code for Wi-Fi",
    intro:
      "Spelling out a long Wi-Fi password to every guest gets old fast. With Snapdeft's **QR & Barcode** tool you can turn your network name and password into a code that phones join with a single scan.",
    tool: "qr-barcode",
    emoji: "phone",
    totalTime: "PT2M",
    needs: ["Your Wi-Fi network name (SSID)", "The Wi-Fi password and security type"],
    steps: [
      { name: "Choose Wi-Fi", text: "Open QR & Barcode, go to Create and pick the Wi-Fi type." },
      { name: "Enter network details", text: "Type the network name exactly as it appears, the password, and the security type (usually WPA / WPA2 / WPA3)." },
      { name: "Style it", text: "Optionally adjust colors, size, error correction or add a center logo." },
      { name: "Download or print", text: "Save it as PNG or SVG, or print it to stick near the door or on a table card." },
      { name: "Test it", text: "Scan the code with your phone camera before putting it up to make sure it joins." },
    ],
    sections: [
      {
        heading: "Get the details exactly right",
        body: "The code simply stores your network name, password and security type, so a single typo means it won't connect. Network names are case-sensitive, and spaces count. If your router hides the network name, switch on *Hidden network*. Choose *None (open network)* only if your Wi-Fi really has no password.\n\nIf you're not sure of the security type, check your router's admin page or the sticker on the router; most home networks today use WPA2 or WPA3. Copy the password from there rather than from memory.\n\n> Changed your Wi-Fi password? The old code stops working — make and print a new one.",
      },
      {
        heading: "Security and design tips",
        body: "Anyone who can see the code can join your network, so for a shop or rental consider a separate guest network on your router and put the code for that one on display.\n\n- **Keep contrast high:** dark code on a light background scans best; avoid light-on-light colors.\n- **Raise error correction** (Quartile or High) if you add a logo or the print might get scuffed.\n- **Print big enough** to scan from where people will stand.\n\nThe code is generated in your browser, so your Wi-Fi password is never sent to or stored on Snapdeft's servers. More ideas in [QR code tips for small businesses](/blog/qr-code-tips-for-small-businesses).",
      },
    ],
    faqs: [
      { q: "Do phones need an app to scan a Wi-Fi QR code?", a: "Most recent iPhones and Android phones can scan Wi-Fi codes with the built-in camera and offer to join the network." },
      { q: "Does the QR code expire?", a: "No. It works as long as your network name, password and security type stay the same." },
      { q: "Should I download PNG or SVG?", a: "PNG is easiest for sharing and documents. SVG stays sharp at any size, which is better for posters and professional printing." },
    ],
    relatedGuides: ["read-barcode-online", "make-product-photos-white-background", "remove-location-from-photos"],
    relatedPairs: ["svg-to-png", "png-to-pdf"],
  },
  {
    slug: "read-barcode-online",
    title: "How to read a barcode or QR code online",
    description:
      "Scan a barcode or QR code with your camera, or read one from a screenshot. Snapdeft decodes EAN, UPC, Code 128, Data Matrix and more right in your browser.",
    h1: "How to read a barcode online",
    intro:
      "Sometimes you need to know what a code says without installing an app — or the code is in a screenshot on the same phone. Snapdeft's **QR & Barcode** scanner reads codes from your camera or from an image you pick.",
    tool: "qr-barcode",
    emoji: "phone",
    totalTime: "PT1M",
    needs: ["The barcode or QR code (printed, on screen or in a photo)", "A device with a camera or a saved image"],
    steps: [
      { name: "Open the scanner", text: "Open QR & Barcode and go to the Scan tab." },
      { name: "Point your camera", text: "Allow camera access and hold the code inside the frame; switch cameras or turn on the light if your device supports it." },
      { name: "Or scan from an image", text: "Drop, paste or pick a screenshot or photo of the code instead of using the camera." },
      { name: "Use the result", text: "Copy the content, open the link, or add a note so you can find it later in History." },
    ],
    sections: [
      {
        heading: "Which codes it reads",
        body: "Snapdeft reads QR codes and the common product and shipping barcodes: **EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF, Codabar, Data Matrix, PDF417 and Aztec**. It uses your browser's built-in barcode detector where available and a fallback reader otherwise, so it works across Chrome, Safari, Edge and Firefox.\n\nDecoding happens on your device. Images and camera frames never leave it and are never stored on Snapdeft's servers; your scan history is kept in this browser. Codes inside a photo or screenshot work too, as long as the code is reasonably sharp and not cut off at the edge.",
      },
      {
        heading: "When a code won't scan",
        body: "- **Move back a little.** Phones struggle to focus very close up; let the code fill about half the frame.\n- **Cut the glare.** Tilt shiny packaging or screens slightly away from the light.\n- **Damaged or tiny barcodes:** a sharp photo taken in good light, then scanned from the image, often works better than the live camera.\n- **Dark room?** Turn on the light if your device offers it, or move the item closer to a window.\n\n> Be careful with QR codes on stickers in public places. Check the link Snapdeft shows you before opening it.",
      },
      {
        heading: "Checking a product's price (AI ✦)",
        body: "For product barcodes, **Price check (AI ✦)** looks up offers from online stores. It uses AI credits — a few are free each day when you're signed in. Only the barcode number is sent to an AI provider for the lookup, and it isn't stored by Snapdeft. Prices and availability come from third-party stores, so treat them as a starting point and confirm on the store's own page.\n\nScanning and decoding stay free and unlimited. Price check only runs when you ask for it, so you can read any number of codes without using credits.",
      },
    ],
    faqs: [
      { q: "Can I scan a QR code that's on my own screen?", a: "Yes. Take a screenshot, then use Scan from an image and pick or paste the screenshot." },
      { q: "Where are my past scans saved?", a: "In the History tab in this browser. You can search them, filter by type and add notes; clearing browser data removes them." },
      { q: "Why doesn't my barcode show a product name?", a: "Most barcodes only store a number. Price check (AI ✦) can look up matching products and offers for many retail barcodes." },
    ],
    relatedGuides: ["create-qr-code-for-wifi", "extract-text-from-image", "scan-documents-with-phone"],
    relatedPairs: [],
  },
  {
    slug: "record-meeting-notes",
    title: "How to record a meeting and get notes automatically",
    description:
      "Record a meeting in your browser, get a transcript with speaker labels and a summary with action items, then export to Word, Markdown or plain text.",
    h1: "How to record meeting notes automatically",
    intro:
      "Taking notes while also trying to take part in a meeting rarely works well. Snapdeft's **Voice Recorder** lets you record, then turns the audio into a transcript and a short summary with action items using AI.",
    tool: "voice-recorder",
    emoji: "mic",
    totalTime: "PT5M",
    needs: ["A device with a microphone (or an existing recording)", "Permission from the people being recorded"],
    steps: [
      { name: "Start recording", text: "Open the Voice Recorder, tap the red button and allow microphone access; add bookmarks at key moments." },
      { name: "Stop and review", text: "Stop to save the recording in this browser, then play it back or trim the start and end." },
      { name: "Transcribe (AI ✦)", text: "Choose Meeting, set the language or Detect automatically, and switch on speaker labels to tell voices apart." },
      { name: "Summarize (AI ✦)", text: "Ask for a summary to get the key points and a list of who agreed to do what." },
      { name: "Export", text: "Rename speakers, then download the notes as Word (.docx), Markdown (.md) or text (.txt)." },
    ],
    sections: [
      {
        heading: "Ask before you record",
        body: "Laws on recording conversations vary by country and state: some places require everyone's consent, others only one participant's. Workplace policies may add their own rules. The simplest habit is to say at the start that you're recording and why, and stop if anyone objects. Let people know if the recording will be transcribed or shared afterward.\n\nAlready recorded the meeting in Zoom, Teams or a phone app? Use **Upload a file** instead of recording; M4A, MP3, WAV, WebM, OGG and MP4 audio are supported.",
      },
      {
        heading: "What's free and what uses AI credits",
        body: "Recording, playback, trimming and bookmarks are free and happen on your device. The recording is kept only in this browser and is never uploaded unless you transcribe it.\n\n**Transcription and summaries (AI ✦)** use AI credits, and you get a few free each day when signed in. Only the recording you choose to transcribe is sent to an AI provider, and Snapdeft doesn't store it. Longer recordings use more credits, so trim silence first. For a full workflow, see [meeting notes workflow with AI](/blog/meeting-notes-workflow-with-ai).",
      },
      {
        heading: "Tips for a clearer transcript",
        body: "- Put the device in the middle of the table, away from laptop fans and coffee machines.\n- Ask people not to talk over each other; speaker labels work best with distinct turns.\n- Pick the right language (English or Arabic) rather than auto-detect if most of the meeting is in one language.\n- Use bookmarks during the meeting to mark decisions, so you can jump back to them when checking the notes.\n- Download a copy of the recording, because browser storage can be cleared.\n\nA quick read-through of the transcript before you send the notes catches misheard names and figures.",
      },
    ],
    faqs: [
      { q: "Can I record a lecture instead of a meeting?", a: "Yes. Choose Lecture or class when transcribing so the summary focuses on the main ideas instead of action items." },
      { q: "Can I edit the speaker names?", a: "Yes. Tap a speaker label (Speaker 1, Speaker 2…) to rename it, and the exports use your names." },
      { q: "Where is my recording saved?", a: "In this browser under My files. Download it if you want a permanent copy." },
    ],
    relatedGuides: ["voice-notes-to-todo-list", "compress-video-for-whatsapp", "extract-text-from-image"],
    relatedPairs: [],
  },
  {
    slug: "voice-notes-to-todo-list",
    title: "How to turn voice notes into a to-do list",
    description:
      "Say what's on your mind and get a tidy to-do list with due dates and priorities. Review it before saving; your notes and to-dos stay on your device.",
    h1: "How to turn voice notes into a to-do list",
    intro:
      "Talking through your day is often faster than typing it. Snapdeft's **Notes & To-do** has a *Voice → to-do* option that listens to a short voice note and turns it into separate tasks you can check, edit and save.",
    tool: "notes",
    emoji: "notepad",
    totalTime: "PT3M",
    needs: ["A device with a microphone", "A few minutes to talk through your tasks"],
    steps: [
      { name: "Open Voice → to-do", text: "In Notes & To-do, open Voice → to-do (AI ✦) and choose Speak, or Paste text if you already have notes." },
      { name: "Say what you need to do", text: "Talk naturally for up to 10 minutes, mentioning names and days, like “email Ali on Monday”." },
      { name: "Review the list", text: "Untick, edit or remove anything that isn't right; due dates, priorities and steps are suggested where you mentioned them." },
      { name: "Save and set reminders", text: "Save the to-dos into a list and add reminder times to anything time-sensitive." },
    ],
    sections: [
      {
        heading: "Speak in a way that turns into good tasks",
        body: "The AI pulls out actions, so give it something to work with. Start each task with a verb (“call”, “book”, “send”), mention who it involves and when it's due, and say if something is urgent. A rambling brain dump is fine — it ignores small talk — but clear sentences give cleaner to-dos.\n\nIf you're somewhere you can't talk, **Paste text** works the same way with meeting notes, a long message or a list you typed elsewhere. More examples in [voice notes to to-do lists](/blog/voice-notes-to-to-do-lists).",
      },
      {
        heading: "Privacy and AI credits",
        body: "Voice → to-do (AI ✦) uses AI credits — a few are free each day when you're signed in. Only the recording or text you choose is sent to an AI provider to make the list; your audio isn't stored by Snapdeft and the result comes straight back to you.\n\nEverything else — notes, lists, reminders — is free and lives on your device, not on Snapdeft's servers. You can back it up to your own drive from Settings. Reminders show a notification, or play a tone while Snapdeft is open if notifications are blocked.",
      },
    ],
    faqs: [
      { q: "What if it misses a task or invents one?", a: "Nothing is saved until you review it. Untick or edit anything wrong, and add missed tasks by hand." },
      { q: "Can I use it for a recorded meeting?", a: "For long meetings, use the Voice Recorder to transcribe and summarize, then paste the action items into Voice → to-do with Paste text." },
      { q: "Is there a length limit?", a: "Spoken notes can be up to 10 minutes. For longer sessions, split them into a few shorter notes." },
    ],
    relatedGuides: ["record-meeting-notes", "extract-text-from-image", "scan-documents-with-phone"],
    relatedPairs: [],
  },
  {
    slug: "convert-iphone-photos-to-jpg",
    title: "How to convert iPhone photos (HEIC) to JPG",
    description:
      "Convert iPhone HEIC photos to JPG so they open on Windows, Android and upload forms. Batch convert in your browser; location data is removed by default.",
    h1: "How to convert iPhone photos to JPG",
    intro:
      "iPhones save photos as **HEIC** to save space, but many websites and Windows apps still expect JPG. Snapdeft's **Image Converter** turns a whole batch into JPGs in your browser, with no uploads.",
    tool: "image-converter",
    toolQuery: "?from=heic&to=jpg",
    emoji: "camera",
    totalTime: "PT2M",
    needs: ["Your HEIC photos (from AirDrop, iCloud or a USB cable)", "A phone or computer with a modern browser"],
    steps: [
      { name: "Add your photos", text: "Open the Image Converter and drop in your HEIC files; you can add many at once." },
      { name: "Choose JPG", text: "Under Convert to, pick JPG and leave quality around the default for a good size-to-detail balance." },
      { name: "Check privacy settings", text: "Leave Remove hidden info on to strip GPS location, camera details and dates." },
      { name: "Convert and download", text: "Press Convert, then save each JPG or download them all as a .zip." },
    ],
    sections: [
      {
        heading: "Why iPhones use HEIC",
        body: "HEIC stores photos at roughly half the size of a similar JPG, which saves a lot of space on your phone. The catch is compatibility: Apple devices open it natively, but many upload forms, older Windows PCs and some Android apps don't. JPG works almost everywhere, which is why converting before you share saves headaches.\n\nSafari decodes HEIC itself; in other browsers Snapdeft loads a decoder the first time, which may take a moment. Learn more in [HEIC vs JPG explained](/blog/heic-vs-jpg-explained).",
      },
      {
        heading: "Stop the problem at the source",
        body: "If you'd rather your iPhone took JPGs in the first place, go to **Settings → Camera → Formats** and choose *Most Compatible*. New photos will be JPG, at the cost of more storage. Alternatively, iPhones often convert to JPG automatically when you share via some apps or email, but that behavior varies.\n\n- Need transparency or editing headroom? Convert to PNG instead.\n- Posting on a website? WebP or AVIF are smaller still.\n\nAll conversions run on your device: your photos never leave it and are never stored on Snapdeft's servers.",
      },
    ],
    faqs: [
      { q: "Will converting reduce the quality?", a: "JPG is lossy, but at the default quality the difference is very hard to see. The JPG will usually be larger than the HEIC file." },
      { q: "Do Live Photos convert?", a: "The still image converts to a JPG. The short video part of a Live Photo isn't included." },
      { q: "Can I resize while converting?", a: "Yes. The Resize options include social presets and custom sizes, so you can convert and shrink in one go." },
    ],
    relatedGuides: ["remove-location-from-photos", "compress-images-for-email", "passport-photo-size"],
    relatedPairs: ["heic-to-jpg", "heic-to-png", "webp-to-jpg"],
  },
  {
    slug: "passport-photo-size",
    title: "How to resize a photo to passport photo size",
    description:
      "Crop and resize a photo to common passport sizes like 35×45 mm or 2×2 in, ready to print at 300 dpi. Always check your government's official photo rules.",
    h1: "How to make a passport-size photo",
    intro:
      "Many passport and visa applications reject photos that are the wrong size or framing. Snapdeft's **Image Converter** has passport presets that crop and resize your photo to the exact dimensions for printing or uploading.",
    tool: "image-converter",
    emoji: "camera",
    totalTime: "PT5M",
    needs: ["A recent, well-lit photo against a plain light background", "Your country's official photo requirements"],
    steps: [
      { name: "Add your photo", text: "Open the Image Converter and drop in the portrait photo you want to use." },
      { name: "Crop around your face", text: "Use Crop to center your head and shoulders, leaving a little space above your head." },
      { name: "Choose the passport preset", text: "Under Resize, pick Passport photo · 35×45 mm or US passport · 2×2 in, depending on what your country asks for." },
      { name: "Export for print or upload", text: "Convert to JPG and download it; print at actual size (300 dpi) or upload it to the online form." },
    ],
    sections: [
      {
        heading: "Rules vary by country — check first",
        body: "There's no single passport size. Many countries use **35 × 45 mm**, the US uses **2 × 2 inches**, and others differ again. Rules also cover head size, background color, expression, glasses and how recent the photo must be. Always check your government's official passport or visa website before printing, and re-check if you're applying for a visa to another country. Online applications sometimes have their own pixel and file-size limits that differ from the printed size.\n\nSee our [passport photo size guide](/blog/passport-photo-size-guide) for an overview of common sizes.",
      },
      {
        heading: "Taking a photo that passes",
        body: "- Stand about a meter from a plain, light wall and face the camera straight on.\n- Use soft, even light so there are no shadows on your face or behind you.\n- Keep a neutral expression with your eyes open and hair away from your face.\n- Ask someone else to take it at eye level — selfies distort features.\n\nIf your wall isn't plain, the [Background Remover](/tools/background-remover) has a Passport layout and white or light blue backdrops. Photos are processed on your device and never stored on Snapdeft's servers.",
      },
    ],
    faqs: [
      { q: "Can I print the photo at home?", a: "Yes. Print at actual size (100%, no “fit to page”) on photo paper. Many print shops will also print a JPG at a set size." },
      { q: "Is the US 2×2 inch preset the right pixel size for online uploads?", a: "The preset gives a 600 × 600 pixel image, a common requirement for US online forms. Check the specific form's instructions, as requirements change." },
      { q: "Does Snapdeft check whether my photo meets the rules?", a: "No. It handles size and cropping. Judging head size, background, lighting and expression is up to you, using your government's official guidance." },
    ],
    relatedGuides: ["remove-background-from-photo", "convert-iphone-photos-to-jpg", "compress-images-for-email"],
    relatedPairs: ["heic-to-jpg", "png-to-jpg", "jpg-to-pdf"],
  },
  {
    slug: "compress-images-for-email",
    title: "How to compress photos for email attachments",
    description:
      "Shrink a batch of photos so they fit in one email. Pick the Email (25 MB) preset or a custom size in Snapdeft's Compressor and download a .zip in minutes.",
    h1: "How to compress images for email",
    intro:
      "Phone photos are often several megabytes each, so a handful can exceed an email attachment limit. Snapdeft's **Compressor** shrinks a whole batch to a size you choose, right on your device.",
    tool: "compressor",
    emoji: "clamp",
    totalTime: "PT2M",
    needs: ["The photos you want to send", "Your email provider's attachment limit"],
    steps: [
      { name: "Add the photos", text: "Open the Compressor and drop in all the photos you plan to attach." },
      { name: "Set a target", text: "Choose “Email (25 MB)”, “Small (≈ 40%)” or a Custom size per file." },
      { name: "Pick format and size", text: "Save photos as JPG for compatibility, and set Max photo size to Full HD · 1920 px for screen viewing." },
      { name: "Compress and download", text: "Press Compress, then download everything as a single .zip to attach." },
    ],
    sections: [
      {
        heading: "How big can an email attachment be?",
        body: "At the time of writing, Gmail allows up to **25 MB** of attachments per message, and many other providers allow less. The recipient's mail server may have a lower limit too. Note that the Compressor's targets apply *per file*, so if you're sending ten photos, a custom size of 2 MB each keeps the total comfortably under 25 MB.\n\nFor very large sets, a shared link from your cloud storage is often better than attachments. If a message bounces even though the total looks fine, try fewer photos per email or a smaller custom size.",
      },
      {
        heading: "Choosing the right settings",
        body: "- **Max photo size** has the biggest effect. Phone photos are often 4000 pixels or more across, far more than any screen needs; 1920 px looks sharp on laptops and phones.\n- **JPG vs WebP:** JPG opens everywhere; WebP is smaller but some older email clients and apps can't preview it.\n- **Location is removed automatically** from compressed photos, so you don't accidentally share where they were taken.\n\nCompression runs in your browser: photos never leave your device and are never stored on Snapdeft's servers. For web use, see [the best image format for websites](/blog/best-image-format-for-websites).",
      },
    ],
    faqs: [
      { q: "Will the recipient notice lower quality?", a: "On a phone or laptop screen, a 1920 px JPG looks essentially the same as the original. Keep the originals if anyone needs to print large." },
      { q: "Can I compress HEIC photos?", a: "Yes in Safari. Other browsers may not open HEIC in the Compressor; convert them to JPG first with the Image Converter." },
      { q: "Does it work for PDFs and videos too?", a: "Yes. You can mix photos, videos and PDFs in the same batch, and each is compressed to your chosen target." },
    ],
    relatedGuides: ["reduce-pdf-size", "compress-video-for-whatsapp", "convert-iphone-photos-to-jpg"],
    relatedPairs: ["png-to-jpg", "jpg-to-webp", "heic-to-jpg"],
  },
  {
    slug: "merge-pdf-files",
    title: "How to merge PDF files into one document",
    description:
      "Combine several PDFs into one file in the order you choose. Snapdeft merges PDFs in your browser for free — nothing is uploaded or stored on a server.",
    h1: "How to merge PDF files",
    intro:
      "Application forms, invoices and reports often need to be sent as a single PDF. Snapdeft's **Scan & PDF** tool has a Merge tab that combines two or more PDFs into one, in whatever order you set.",
    tool: "pdf-scanner",
    emoji: "page",
    totalTime: "PT2M",
    needs: ["Two or more PDF files", "A phone or computer with a modern browser"],
    steps: [
      { name: "Open the Merge tab", text: "Open Scan & PDF and switch to Merge." },
      { name: "Add your PDFs", text: "Pick two or more PDFs, or drop them in; use Add more PDFs for any you forgot." },
      { name: "Put them in order", text: "Drag the files into the order you want them to appear in the final document." },
      { name: "Merge and save", text: "Merge them into one PDF and download or share the result." },
    ],
    sections: [
      {
        heading: "Before you merge",
        body: "- **Photos aren't PDFs.** The Merge tab only accepts PDF files. To include photos or scans, turn them into a PDF first with [Make PDF](/how-to/make-a-pdf-from-photos), then merge.\n- **Locked PDFs** that your browser can't open can't be merged; remove the password in the original app first.\n- **Name files clearly** (for example 01-cover.pdf, 02-form.pdf) so the order is obvious when you arrange them.\n\nMerging happens entirely in your browser. Your PDFs never leave your device and are never stored on Snapdeft's servers.",
      },
      {
        heading: "After merging: size, signatures and questions",
        body: "Combining several scans can create a large file. If it's too big to email or upload, run it through the [Compressor](/how-to/reduce-pdf-size) with a target size. If the merged document needs a signature, use the **Sign** tab or [PDF Studio](/how-to/sign-a-pdf-online).\n\nWorking through a long merged report? **Chat with PDF (AI ✦)** lets you ask questions about it. It uses AI credits, a few of which are free each day when signed in; only the PDF you choose is sent to an AI provider, and Snapdeft doesn't store it.",
      },
    ],
    faqs: [
      { q: "Does merging reduce quality?", a: "No. Pages are copied into the new PDF as they are, so text stays sharp and selectable." },
      { q: "Can I merge only some pages of a PDF?", a: "The Merge tab combines whole files. To pick or reorder individual pages, use PDF Studio's page tools." },
      { q: "Is there a limit on how many PDFs I can merge?", a: "There's no fixed limit; very large documents just depend on your device's memory." },
    ],
    relatedGuides: ["make-a-pdf-from-photos", "reduce-pdf-size", "sign-a-pdf-online"],
    relatedPairs: ["jpg-to-pdf", "png-to-pdf"],
  },
  {
    slug: "remove-location-from-photos",
    title: "How to remove location data from photos",
    description:
      "Strip GPS location, camera details and dates from photos before sharing them online. Snapdeft's Image Converter cleans them in your browser for free.",
    h1: "How to remove location data from photos",
    intro:
      "Most phone photos quietly record where they were taken, down to the street. Snapdeft's **Image Converter** strips that hidden information — GPS location, camera details and dates — before you post or send a photo.",
    tool: "image-converter",
    emoji: "lock",
    totalTime: "PT1M",
    needs: ["The photos you want to share", "A phone or computer with a modern browser"],
    steps: [
      { name: "Add your photos", text: "Open the Image Converter and drop in the photos you plan to share." },
      { name: "Keep hidden info removal on", text: "Under Name & info, make sure Remove hidden info (recommended) is switched on." },
      { name: "Choose a format", text: "Pick JPG for the widest compatibility, or keep the format you need." },
      { name: "Convert and share", text: "Press Convert and share the cleaned copies instead of the originals." },
    ],
    sections: [
      {
        heading: "What hidden photo data can reveal",
        body: "Photos carry EXIF metadata alongside the image. On phones with location services on, that often includes **GPS coordinates** precise enough to identify a home, school or workplace, plus the date and time and the phone model. Some social networks strip this when you post, but email attachments, messaging apps sending files as documents, marketplaces and cloud links frequently don't.\n\nRemoving it is a simple habit for photos taken at home, of children, or of items you're selling. See [keeping files private with on-device processing](/blog/keep-your-files-private-on-device-processing).",
      },
      {
        heading: "Good to know",
        body: "- Hidden info is removed by default for every format. When converting JPG to JPG you can choose to keep it; other formats always start clean.\n- The cleaning happens in your browser, so the original photos never leave your device and are never stored on Snapdeft's servers.\n- The [Compressor](/tools/compressor) also removes location and camera details from photos automatically while shrinking them.\n\n> To stop recording location in the first place, turn off location access for your camera app in your phone's privacy settings.",
      },
    ],
    faqs: [
      { q: "Does removing metadata change how the photo looks?", a: "No. Only hidden information is removed. The image itself is re-encoded in the format you chose." },
      { q: "Will the date the photo was taken be lost?", a: "Yes. Dates are part of the hidden info that's stripped, so the cleaned copy may sort differently in photo apps. Keep your originals for your own library." },
      { q: "Can I check that the location is gone?", a: "Open the cleaned file's properties or info panel on your computer or phone; the GPS fields should be empty." },
    ],
    relatedGuides: ["convert-iphone-photos-to-jpg", "compress-images-for-email", "remove-background-from-photo"],
    relatedPairs: ["heic-to-jpg", "png-to-jpg", "jpg-to-webp"],
  },
  {
    slug: "make-a-pdf-from-photos",
    title: "How to make a PDF from photos or images",
    description:
      "Combine photos, screenshots or scans into one PDF. Reorder and rotate pages, choose A4, Letter or fit-to-photo, and save it — free, in your browser.",
    h1: "How to make a PDF from photos",
    intro:
      "Many forms and portals want a single PDF, not a folder of pictures. Snapdeft's **Make PDF** turns JPG, PNG, WebP or HEIC images into one PDF, in the order you choose, without uploading anything.",
    tool: "pdf-scanner",
    emoji: "page",
    totalTime: "PT2M",
    needs: ["The photos or images you want in the PDF", "A phone or computer with a modern browser"],
    steps: [
      { name: "Add your images", text: "Open Scan & PDF on the Make PDF tab and drop, paste or pick your images." },
      { name: "Arrange the pages", text: "Move pages earlier or later, rotate any that are sideways and remove extras." },
      { name: "Choose page options", text: "Pick A4, Letter or Fit to photo, set margins to None, Small or Normal, and name the file." },
      { name: "Create the PDF", text: "Build the PDF and download it, or share it straight from your phone." },
    ],
    sections: [
      {
        heading: "Which page size to choose",
        body: "- **A4** is standard in most of the world and the safest choice for documents that might be printed.\n- **Letter** is the US and Canada standard.\n- **Fit to photo** makes each page exactly the shape of its image, which suits screenshots, artwork and photo albums viewed on screen.\n\nMargins add white space around each image, which looks tidier when printed. For edge-to-edge photos, choose *None*. Pages keep the order you set, so double-check before you create the file.",
      },
      {
        heading: "Keep the file small and private",
        body: "Modern phone photos are large, so a PDF of twenty photos can quickly hit an email limit. If it's too big, use the [Compressor](/how-to/reduce-pdf-size) with a target size afterward. Choosing *Fit to photo* with no margins doesn't make the file smaller; the photos themselves account for most of the size.\n\nEverything happens in your browser: your images never leave your device and are never stored on Snapdeft's servers. If you'd rather convert many images in one step, the [Image Converter](/tools/image-converter) can also export to PDF, either as one PDF for all images or one PDF per image.",
      },
    ],
    faqs: [
      { q: "Can I add a PDF to the images?", a: "Make PDF only accepts images. Create the PDF from your photos first, then use the Merge tab to combine it with other PDFs." },
      { q: "Will text in the photos be searchable?", a: "Not yet — the pages are images. Use Read text in Scan & PDF to extract the text from your photos or PDF." },
      { q: "Can I take the photos with my camera directly?", a: "Yes. On a phone, tap Take a photo to snap each page and they're added in order." },
    ],
    relatedGuides: ["scan-documents-with-phone", "merge-pdf-files", "extract-text-from-image"],
    relatedPairs: ["jpg-to-pdf", "png-to-pdf", "heic-to-jpg"],
  },
  {
    slug: "extract-text-from-image",
    title: "How to extract text from an image or scanned PDF",
    description:
      "Copy text out of a photo, screenshot or scanned PDF. Snapdeft reads English and Arabic on your device for free, with an optional enhanced AI reader.",
    h1: "How to extract text from an image",
    intro:
      "Retyping text from a photo, receipt or scanned letter is slow and error-prone. Snapdeft's **Read text** tool recognizes the words in an image or PDF so you can copy, edit or save them.",
    tool: "pdf-scanner",
    emoji: "robot",
    totalTime: "PT2M",
    needs: ["A clear photo, screenshot or scanned PDF", "An internet connection the first time (to download language data)"],
    steps: [
      { name: "Open Read text", text: "Open Scan & PDF and switch to the Read text tab." },
      { name: "Add your file", text: "Drop in a photo, screenshot or PDF; for PDFs every page is read." },
      { name: "Pick the language", text: "Choose English, Arabic (العربية) or Both to match the text." },
      { name: "Read the text", text: "Press Read text and wait while it reads each page on your device." },
      { name: "Copy or save", text: "Fix any small mistakes in the text box, then copy it or download it as a .txt file." },
    ],
    sections: [
      {
        heading: "On-device reading vs. Enhanced AI OCR",
        body: "The standard reader runs entirely in your browser and is free. Your image or PDF never leaves your device and is never stored on Snapdeft's servers; only the language data downloads once the first time.\n\n**Enhanced AI OCR (AI ✦)** is better with handwriting, tables and mixed Arabic and English. It uses AI credits — a few are free each day when you're signed in — and covers a limited number of pages per run. Only the page images you choose are sent to an AI provider for reading, and Snapdeft doesn't store them.",
      },
      {
        heading: "Getting accurate results",
        body: "- **Sharp, straight and well lit** beats everything else. Retake blurry or angled photos.\n- **Choose the right language.** Picking *Both* for an English-only page can introduce odd characters.\n- **Crop out clutter.** Busy backgrounds and other documents in the frame confuse the reader.\n- **No text found?** Try a sharper photo or the other language setting, then the enhanced reader.\n\nFor long PDFs, check a page or two of the result before copying everything, so you can adjust the settings early. Scanning receipts for expenses? See [how to scan receipts](/blog/how-to-scan-receipts).",
      },
    ],
    faqs: [
      { q: "Which languages are supported?", a: "The on-device reader handles English and Arabic, separately or together. Enhanced AI OCR (AI ✦) also copes well with mixed text." },
      { q: "Can it read handwriting?", a: "The on-device reader works best with printed text. For handwriting, try Enhanced AI OCR (AI ✦)." },
      { q: "Does it keep the layout or tables?", a: "The free reader returns plain text. Enhanced AI OCR (AI ✦) does a better job of keeping table rows together, but you may still need to tidy the result." },
    ],
    relatedGuides: ["scan-documents-with-phone", "make-a-pdf-from-photos", "read-barcode-online"],
    relatedPairs: ["pdf-to-png", "heic-to-jpg"],
  },
];
