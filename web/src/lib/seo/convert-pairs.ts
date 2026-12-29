import type { ConvertPair } from "./landing-types";

/**
 * File-format conversion landing pages (/convert/[slug]).
 * Facts here mirror what the converter code really does (src/components/tools/converter/*):
 * decoding and encoding run in the browser, EXIF is stripped by default, transparent areas get a
 * background color for formats without alpha, GIF/TIFF inputs use the first frame/page, ICO defaults to
 * 16/32/48/256 px PNG entries, SVG output is traced with Logo / Illustration / Photo poster presets.
 */
export const CONVERT_PAIRS: ConvertPair[] = [
  {
    slug: "heic-to-jpg",
    from: "HEIC",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=heic&to=jpg",
    title: "HEIC to JPG converter — free, private, in your browser",
    description:
      "Turn iPhone HEIC photos into JPGs that open anywhere. Batch convert in your browser — nothing is uploaded, location data is removed, and it's free.",
    h1: "Convert HEIC to JPG",
    intro:
      "iPhones save photos as **HEIC** to save space, but plenty of websites, Windows apps and older devices still can't open them. Snapdeft turns them into ordinary **JPGs** right in your browser, so your photos never leave your phone or computer.",
    why: [
      "Upload forms for jobs, visas and online shops often accept only JPG or PNG.",
      "Windows PCs and many Android apps can't preview HEIC without an extra codec.",
      "A JPG can be emailed, printed at a kiosk or dropped into a slide deck without anyone asking what the file is.",
      "Converting is a good moment to strip the GPS location your iPhone stored in the photo.",
    ],
    steps: [
      "Open the Image Converter and drop in your HEIC photos (you can add many at once).",
      "Choose JPG under “Convert to.”",
      "Set the quality slider — 85% is a good balance of size and detail.",
      "Press Convert, then save each JPG or download them all as a .zip.",
    ],
    about: {
      from: "HEIC (High Efficiency Image Container) is Apple's name for HEIF images compressed with the HEVC video codec. iPhones have used it by default since iOS 11 because it stores photos at roughly half the size of a comparable JPG. The catch is support: Safari and Apple devices open it natively, while many other browsers and apps don't.",
      to: "JPG (or JPEG) has been the default photo format since the early 1990s. Its lossy compression throws away detail the eye rarely notices, which keeps photos small, and virtually every device, browser, printer and website can read it. It doesn't support transparency.",
    },
    tips: [
      "Quality around 80–90% looks identical to the original for most phone photos; 100% makes files much bigger for little visible gain.",
      "Location and camera data (EXIF) is removed by default, which is what you want before posting or sending photos to strangers.",
      "If you'd rather never deal with HEIC again, set your iPhone to Settings → Camera → Formats → Most Compatible so new photos are saved as JPG.",
      "Live Photos and HEIC bursts convert as a single still image.",
    ],
    faqs: [
      {
        q: "Are my photos uploaded anywhere?",
        a: "No. Decoding and conversion happen inside your browser. The files are never uploaded to or stored on Snapdeft's servers.",
      },
      {
        q: "Will I lose quality converting HEIC to JPG?",
        a: "JPG is lossy, so a small amount of detail is discarded, but at 85% quality or higher the difference is very hard to see. Expect the JPG to be somewhat larger than the HEIC file.",
      },
      {
        q: "Does it work on Windows and Android?",
        a: "Yes. Safari can open HEIC on its own; in other browsers Snapdeft loads a HEIC decoder on the fly. The first conversion may take a moment while the decoder downloads.",
      },
      {
        q: "Is there a limit on how many photos I can convert?",
        a: "No. It's free and unlimited — very large batches simply depend on your device's memory and speed.",
      },
    ],
    related: ["heic-to-png", "jpg-to-webp", "png-to-jpg", "jpg-to-pdf"],
    guides: ["convert-iphone-photos-to-jpg", "compress-images-for-email"],
    emoji: "camera",
  },
  {
    slug: "heic-to-png",
    from: "HEIC",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=heic&to=png",
    title: "Convert iPhone HEIC photos to lossless PNG",
    description:
      "Save iPhone HEIC images as lossless PNG files for editing, design work or screenshots. Converts on your device, free, with no uploads and no sign-up.",
    h1: "HEIC to PNG, without losing detail",
    intro:
      "When you plan to edit, annotate or re-save an iPhone photo several times, a lossless **PNG** is a safer starting point than a JPG. Snapdeft decodes the **HEIC** file and writes a PNG locally, so nothing is sent over the internet.",
    why: [
      "PNG is lossless, so repeated edits and re-saves won't add compression artifacts.",
      "Design tools and documentation platforms that reject HEIC almost always accept PNG.",
      "Screenshots and screen recordings stills saved as HEIC keep their crisp text as PNG.",
      "You get a file that works the same on Windows, Linux, Android and the web.",
    ],
    steps: [
      "Open the Image Converter and add your HEIC files.",
      "Pick PNG under “Convert to.”",
      "Optionally resize or crop — large phone photos make very big PNGs.",
      "Press Convert and save the PNGs one by one or as a .zip.",
    ],
    about: {
      from: "HEIC stores a still image compressed with HEVC (H.265) inside an HEIF container. It's efficient and supports 16-bit color, depth maps and multiple images per file, but outside Apple's ecosystem support is patchy and often needs extra codecs.",
      to: "PNG (Portable Network Graphics) was created in the mid-1990s as a patent-free replacement for GIF. It compresses without discarding any data and supports full alpha transparency, which makes it ideal for screenshots, graphics and images that will be edited again.",
    },
    tips: [
      "PNG files from 12-megapixel photos can be 10–20 MB each. If you only need to share the picture, JPG or WebP is a better choice.",
      "Resizing to the longest side you actually need (for example 2000 px) cuts PNG size dramatically.",
      "HEIC photos are opaque, so the PNG won't gain transparency — use a background remover first if you need a cut-out.",
    ],
    faqs: [
      {
        q: "Why is my PNG so much bigger than the HEIC?",
        a: "HEIC uses modern lossy compression, while PNG is lossless. Photos have lots of fine detail that lossless compression can't shrink much, so the PNG is often 5–10 times larger.",
      },
      {
        q: "Is PNG better than JPG for iPhone photos?",
        a: "For editing and archiving master copies, PNG avoids extra quality loss. For sharing and uploading, JPG is usually the more practical choice because it's far smaller.",
      },
      {
        q: "Do my files leave my device?",
        a: "No. The conversion runs entirely in your browser and the files are never uploaded or stored by Snapdeft.",
      },
    ],
    related: ["heic-to-jpg", "png-to-jpg", "png-to-pdf", "jpg-to-png"],
    guides: ["convert-iphone-photos-to-jpg", "remove-background-from-photo"],
    emoji: "phone",
  },
  {
    slug: "png-to-jpg",
    from: "PNG",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=png&to=jpg",
    title: "PNG to JPG: shrink images for sharing and upload",
    description:
      "Convert PNG images to compact JPGs and pick the background color for transparent areas. Runs in your browser, free and unlimited, with nothing uploaded.",
    h1: "Turn PNG files into smaller JPGs",
    intro:
      "PNGs are perfect for graphics but needlessly heavy for photos. Converting to **JPG** often cuts the file size by 70% or more, which helps with email limits and upload forms. Snapdeft lets you choose what color fills any **transparent areas**, all without uploading a thing.",
    why: [
      "Photo PNGs are huge, and many sites cap uploads at 1–5 MB.",
      "Some forms and older systems accept only JPG.",
      "Smaller JPGs make web pages and slide decks load faster.",
      "Email attachments go through more reliably when they're smaller.",
    ],
    steps: [
      "Drop your PNG files into the Image Converter.",
      "Choose JPG under “Convert to.”",
      "Pick a background color for transparent areas (white by default).",
      "Adjust quality, press Convert, and save the results.",
    ],
    about: {
      from: "PNG is a lossless format with full alpha transparency. It shines for logos, UI screenshots and diagrams with sharp edges and flat colors, but its lossless compression makes photographs very large.",
      to: "JPG is the universal photo format. It uses lossy compression tuned to human vision, so photos shrink dramatically with little visible change. It has no transparency channel — every pixel is opaque.",
    },
    tips: [
      "JPG can't store transparency, so transparent pixels become the background color you choose. Pick white for documents, or match the page your image will sit on.",
      "Text-heavy screenshots and logos can show fuzzy “ringing” around edges as JPG. Keep those as PNG or try WebP instead.",
      "Start at 85% quality and only go higher if you see blocky areas in gradients like skies.",
    ],
    faqs: [
      {
        q: "What happens to the transparent background?",
        a: "JPG has no transparency, so those areas are filled with the background color you pick in the converter. White is the default.",
      },
      {
        q: "How much smaller will my JPG be?",
        a: "It depends on the image. Photos saved as PNG usually shrink a lot; simple graphics with few colors may barely change or even grow, in which case staying with PNG is better.",
      },
      {
        q: "Can I convert many PNGs at once?",
        a: "Yes. Add as many files as you like, convert them in one go, and download them together as a .zip.",
      },
    ],
    related: ["jpg-to-png", "png-to-avif", "jpg-to-webp", "png-to-pdf"],
    guides: ["compress-images-for-email"],
    emoji: "sparkles",
  },
  {
    slug: "jpg-to-png",
    from: "JPG",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=jpg&to=png",
    title: "Change JPG to PNG online — no upload needed",
    description:
      "Re-save JPG photos as PNG for editing, design tools or sites that require PNG. Free, unlimited and private — conversion happens on your phone or computer.",
    h1: "JPG to PNG converter",
    intro:
      "Sometimes a site, app or print shop asks specifically for **PNG**, or you want a lossless copy to edit without adding more compression. Snapdeft re-saves your **JPG** as a PNG right in the browser.",
    why: [
      "Some marketplaces, app stores and design tools require PNG uploads.",
      "Editing a PNG and saving it repeatedly won't stack up new JPG artifacts.",
      "You want to add transparency later in an editor that works best with PNG.",
    ],
    steps: [
      "Open the Image Converter and add your JPG files.",
      "Select PNG under “Convert to.”",
      "Optionally crop, rotate or resize.",
      "Convert, then save each PNG or grab them all as a .zip.",
    ],
    about: {
      from: "JPG uses lossy compression: each save discards some detail in exchange for small files. It's the default for cameras and phones and is supported everywhere, but it has no transparency.",
      to: "PNG is lossless and supports alpha transparency. It keeps every pixel exactly as saved, which makes it the safer format for images you'll edit, annotate or composite again.",
    },
    tips: [
      "Converting to PNG doesn't restore detail the JPG already lost — it only stops further loss.",
      "Expect the PNG to be larger than the JPG, often several times larger for photos.",
      "Converting alone won't make the background transparent. Use Snapdeft's background remover if you need a cut-out PNG.",
    ],
    faqs: [
      {
        q: "Does converting JPG to PNG improve quality?",
        a: "No. The PNG is an exact copy of what the JPG looks like now. It's useful because it won't lose any more quality when edited and re-saved.",
      },
      {
        q: "Will the PNG have a transparent background?",
        a: "Not automatically. JPGs have no transparency, so the PNG starts fully opaque. Remove the background separately if you need it.",
      },
      {
        q: "Is my photo uploaded?",
        a: "No. Everything runs in your browser; Snapdeft never receives or stores the file.",
      },
    ],
    related: ["png-to-jpg", "png-to-svg", "png-to-ico", "jpg-to-webp"],
    guides: ["remove-background-from-photo", "make-product-photos-white-background"],
    emoji: "gem",
  },
  {
    slug: "webp-to-jpg",
    from: "WebP",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=webp&to=jpg",
    title: "WebP to JPG — make web images open everywhere",
    description:
      "Saved a .webp image that won't open in your app? Convert WebP to JPG in your browser in seconds. Free, no uploads, works on phones and computers alike.",
    h1: "Convert WebP images to JPG",
    intro:
      "Many websites now serve images as **WebP**, so a right-click “Save image” often gives you a file older software won't open. Converting to **JPG** makes it usable in any editor, document or upload form.",
    why: [
      "Older photo viewers, Office versions and printing kiosks may not open WebP.",
      "Upload forms frequently accept only JPG and PNG.",
      "JPG is the safest choice for sending images to people on unknown devices.",
    ],
    steps: [
      "Drop your .webp files into the Image Converter.",
      "Choose JPG under “Convert to.”",
      "If the WebP has transparency, pick the background color to fill it.",
      "Press Convert and save the JPGs.",
    ],
    about: {
      from: "WebP is Google's image format, released in 2010. It supports both lossy and lossless compression plus transparency, and typically produces files 25–35% smaller than equivalent JPGs. All current major browsers support it, but some desktop software still doesn't.",
      to: "JPG is the most widely supported image format in the world. Its lossy compression suits photos, and it opens in essentially every app, operating system and printer driver — but it can't store transparency.",
    },
    tips: [
      "WebP images from websites are often already compressed, so use a fairly high JPG quality (85–92%) to avoid stacking artifacts.",
      "Transparent WebP stickers and logos get the background color you choose — or convert to PNG instead to keep transparency.",
      "Animated WebP files are converted as a single still frame.",
    ],
    faqs: [
      {
        q: "Why won't my WebP file open?",
        a: "Some older programs and operating system versions don't include a WebP decoder. Converting to JPG avoids the problem entirely.",
      },
      {
        q: "Should I pick JPG or PNG?",
        a: "Choose JPG for photos and when file size matters. Choose PNG if the image has transparency or sharp text and flat colors.",
      },
      {
        q: "Is it really free?",
        a: "Yes — free, unlimited and private. The conversion runs on your device, so there's no server cost to pass on.",
      },
    ],
    related: ["webp-to-png", "jpg-to-webp", "avif-to-jpg", "png-to-jpg"],
    guides: ["compress-images-for-email"],
    emoji: "laptop",
  },
  {
    slug: "webp-to-png",
    from: "WebP",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=webp&to=png",
    title: "WebP to PNG with transparency kept intact",
    description:
      "Convert WebP to PNG and keep transparent backgrounds for stickers, logos and graphics. Private in-browser conversion — free, unlimited, no account needed.",
    h1: "WebP to PNG converter that keeps transparency",
    intro:
      "Logos, stickers and product cut-outs on the web are often **transparent WebP** files. Converting to **PNG** keeps that transparency while making the image compatible with design tools and older software.",
    why: [
      "PNG preserves transparent backgrounds that JPG would fill in.",
      "Design and presentation apps handle PNG more reliably than WebP.",
      "Lossless PNG is a good working copy for further editing.",
    ],
    steps: [
      "Open the Image Converter and add your WebP files.",
      "Choose PNG under “Convert to.”",
      "Optionally crop or resize the image.",
      "Convert and download your PNGs, individually or as a .zip.",
    ],
    about: {
      from: "WebP supports lossy and lossless compression, alpha transparency and animation in a single format. Modern browsers display it natively, which is why many sites now serve it in place of JPG and PNG.",
      to: "PNG is the long-standing standard for lossless images with transparency. It's supported by every browser, operating system and design tool, which makes it the go-to format for graphics you'll reuse.",
    },
    tips: [
      "If the WebP was lossy, the PNG will faithfully preserve its artifacts — it can't add back lost detail.",
      "Photos converted from WebP to PNG get much larger. For photos, JPG is usually the better destination.",
      "Animated WebP becomes a single still PNG.",
    ],
    faqs: [
      {
        q: "Will the transparent background be kept?",
        a: "Yes. PNG supports full alpha transparency, so transparent and semi-transparent pixels carry over unchanged.",
      },
      {
        q: "Why is the PNG bigger than the WebP?",
        a: "WebP compresses more efficiently, and PNG is lossless. A larger PNG is normal, especially for photographic images.",
      },
      {
        q: "Does this work on my phone?",
        a: "Yes. It runs in any modern mobile browser, and files stay on your phone throughout.",
      },
    ],
    related: ["webp-to-jpg", "png-to-ico", "png-to-svg", "gif-to-png"],
    guides: ["remove-background-from-photo"],
    emoji: "scissors",
  },
  {
    slug: "avif-to-jpg",
    from: "AVIF",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=avif&to=jpg",
    title: "AVIF to JPG: open next-gen images in any app",
    description:
      "Convert AVIF images to standard JPG so they open in older apps, editors and upload forms. Runs locally in a modern browser — free, private and unlimited.",
    h1: "Convert AVIF files to JPG",
    intro:
      "**AVIF** is one of the most efficient image formats around, but plenty of desktop software, phones and websites still can't open it. Converting to **JPG** gives you a file that works everywhere, and Snapdeft does it without uploading anything.",
    why: [
      "Many image editors, document tools and upload forms don't accept AVIF yet.",
      "Older phones and operating systems may show AVIF files as unknown.",
      "JPG is the safest format to send when you don't know what the recipient uses.",
    ],
    steps: [
      "Drop your .avif files into the Image Converter.",
      "Select JPG under “Convert to.”",
      "Choose a background color if the AVIF has transparent areas, and set quality.",
      "Press Convert and save the JPGs.",
    ],
    about: {
      from: "AVIF is based on the AV1 video codec and was standardized by the Alliance for Open Media in 2019. It often beats both JPG and WebP on file size at the same visual quality and supports transparency and HDR. Current versions of Chrome, Edge, Firefox and Safari can display it.",
      to: "JPG is the classic lossy photo format and remains the most compatible image type there is. It's ideal for photos you need to share widely, but it can't store transparency.",
    },
    tips: [
      "Decoding AVIF uses your browser's built-in support, so use an up-to-date Chrome, Edge, Firefox or Safari. Older browsers may not be able to open the file.",
      "Expect the JPG to be noticeably larger than the AVIF — that's the price of compatibility.",
      "Transparent AVIF images get the background color you choose in the JPG.",
    ],
    faqs: [
      {
        q: "Why can't Snapdeft open my AVIF file?",
        a: "AVIF decoding relies on your browser. Recent Chrome, Edge, Firefox and Safari support it; an outdated browser or operating system may not. Updating usually fixes it.",
      },
      {
        q: "Will the JPG look worse than the AVIF?",
        a: "At 85–90% quality the difference is usually invisible, though the JPG file will be bigger.",
      },
      {
        q: "Are my images uploaded?",
        a: "No. The conversion runs in your browser and Snapdeft never stores or sees your files.",
      },
    ],
    related: ["jpg-to-avif", "webp-to-jpg", "png-to-avif", "heic-to-jpg"],
    guides: ["compress-images-for-email"],
    emoji: "rocket",
  },
  {
    slug: "jpg-to-avif",
    from: "JPG",
    to: "AVIF",
    tool: "image-converter",
    toolQuery: "?from=jpg&to=avif",
    title: "Make JPGs smaller: convert JPG to AVIF free",
    description:
      "Shrink JPG photos for faster websites by converting them to AVIF. The encoder runs right in your browser, so images stay private. Free with no limits.",
    h1: "JPG to AVIF for lighter, faster images",
    intro:
      "If you run a website or blog, **AVIF** can deliver the same-looking photo at a fraction of the **JPG** size, which means faster pages. Snapdeft encodes AVIF on your device, so you don't need to install anything or upload your photos.",
    why: [
      "Smaller images improve page speed, which matters for visitors and for Core Web Vitals.",
      "AVIF often holds up better than JPG at low bitrates, with fewer blocky artifacts.",
      "Lighter files save storage and bandwidth on image-heavy sites.",
    ],
    steps: [
      "Open the Image Converter and add your JPG photos.",
      "Choose AVIF under “Convert to.”",
      "Set the quality — around 60–75% is a common starting point for AVIF on the web.",
      "Press Convert; encoding takes a little longer than JPG. Then save your files.",
    ],
    about: {
      from: "JPG has been the web's photo format for three decades. It's fast to encode and decode and universally supported, but its compression is less efficient than modern codecs.",
      to: "AVIF (AV1 Image File Format) uses the AV1 codec to compress images, often producing files substantially smaller than JPG at similar quality. It supports transparency, wide color and HDR. All current major browsers display it, though some desktop apps and older devices still don't.",
    },
    tips: [
      "AVIF quality numbers aren't comparable to JPG ones — a lower AVIF setting can look as good as a higher JPG one. Compare the result visually.",
      "AVIF encoding is CPU-heavy, so large batches take longer, especially on phones.",
      "Keep your original JPGs, and serve AVIF with a JPG fallback (for example via the HTML picture element) for older browsers.",
      "Converting from an already-compressed JPG can't recover lost detail; start from the highest-quality source you have.",
    ],
    faqs: [
      {
        q: "Can every browser show AVIF?",
        a: "Current versions of Chrome, Edge, Firefox and Safari can. Older browsers and some email clients can't, so keep a JPG fallback where that matters.",
      },
      {
        q: "Why does AVIF conversion take longer?",
        a: "AVIF compression is computationally intensive, and Snapdeft runs it on your own device rather than a server. Speed depends on image size and your processor.",
      },
      {
        q: "Is my photo uploaded to encode it?",
        a: "No. The AVIF encoder runs inside your browser. Your files are never uploaded or stored by Snapdeft.",
      },
    ],
    related: ["png-to-avif", "avif-to-jpg", "jpg-to-webp", "png-to-jpg"],
    guides: ["compress-images-for-email"],
    emoji: "rocket",
  },
  {
    slug: "png-to-avif",
    from: "PNG",
    to: "AVIF",
    tool: "image-converter",
    toolQuery: "?from=png&to=avif",
    title: "PNG to AVIF converter with transparency support",
    description:
      "Convert heavy PNG images to compact AVIF while keeping transparent backgrounds. Encoded locally in your browser — free, unlimited and nothing is uploaded.",
    h1: "Compress PNG to AVIF and keep transparency",
    intro:
      "Big PNG hero images and product cut-outs can slow a site down. **AVIF** supports **transparency** like PNG, but usually at a much smaller size, so it's a strong choice for modern web pages.",
    why: [
      "Transparent product shots and illustrations stay transparent at a fraction of the size.",
      "Photographic PNGs shrink dramatically as AVIF.",
      "Faster image loading helps page speed on mobile connections.",
    ],
    steps: [
      "Drop your PNG files into the Image Converter.",
      "Pick AVIF under “Convert to.”",
      "Adjust the quality slider and check the preview.",
      "Convert, then save each AVIF or download them all as a .zip.",
    ],
    about: {
      from: "PNG is a lossless format with full alpha transparency, ideal for graphics and cut-outs. Because it never discards data, photo-like PNGs can be several megabytes each.",
      to: "AVIF is a modern format based on the AV1 codec that supports both lossy and lossless compression, alpha transparency and HDR. Major browsers support it today, though some editing apps and older systems do not.",
    },
    tips: [
      "Flat graphics with sharp text can show soft edges at low AVIF quality — raise the quality or keep those as PNG.",
      "For transparent images, check the edges of the cut-out after converting; very low quality can blur fine hair or shadows.",
      "Keep your PNG originals as editable masters.",
    ],
    faqs: [
      {
        q: "Does AVIF keep the transparent background?",
        a: "Yes. AVIF supports alpha transparency, and Snapdeft keeps it when converting from PNG.",
      },
      {
        q: "Is AVIF always smaller than PNG?",
        a: "Almost always for photos and detailed images. For tiny icons with only a few colors the savings are smaller, and PNG may be simpler to use.",
      },
      {
        q: "Where can I use AVIF files?",
        a: "On websites viewed in current browsers. Some apps, email clients and older devices can't display AVIF, so keep a PNG or JPG fallback.",
      },
    ],
    related: ["jpg-to-avif", "png-to-jpg", "avif-to-jpg", "png-to-svg"],
    guides: ["make-product-photos-white-background"],
    emoji: "gem",
  },
  {
    slug: "png-to-svg",
    from: "PNG",
    to: "SVG",
    tool: "image-converter",
    toolQuery: "?from=png&to=svg",
    title: "Trace PNG to SVG — vectorize logos in your browser",
    description:
      "Vectorize a PNG logo or icon into a scalable SVG with Logo, Illustration or Photo poster tracing. Runs privately in your browser, free and unlimited.",
    h1: "Convert PNG to SVG by tracing it",
    intro:
      "An **SVG** can scale to any size without getting blurry, which makes it ideal for logos on signs, shirts and websites. Snapdeft **traces** your PNG into vector shapes in the browser — it works best on flat artwork, not photos.",
    why: [
      "Printers, sign makers and embroidery shops often ask for a vector logo.",
      "SVG stays perfectly sharp on high-resolution screens and at large sizes.",
      "Simple vector graphics are usually tiny and can be styled with CSS on a website.",
    ],
    steps: [
      "Open the Image Converter and add your PNG.",
      "Choose SVG under “Convert to.”",
      "Pick a tracing style: Logo (few flat colors), Illustration (more colors, smoother curves) or Photo poster (bold posterized look).",
      "Press Convert, check the preview, and save the SVG.",
    ],
    about: {
      from: "PNG is a raster format: the image is a fixed grid of pixels. It's lossless and supports transparency, but enlarging it beyond its original size makes edges soft or jagged.",
      to: "SVG (Scalable Vector Graphics) is a W3C standard, first published in 2001, that describes images as shapes and paths in XML. Vectors scale to any size without losing sharpness and are supported by all modern browsers and design tools.",
    },
    tips: [
      "Tracing works best on logos, icons and flat illustrations with clear edges. Photos turn into a posterized, artistic look rather than a faithful copy.",
      "Start from the largest, cleanest PNG you have — blur and JPG artifacts get traced as extra shapes.",
      "Large images are scaled down to about 1200 px on the long side before tracing to keep it fast; the SVG still scales up cleanly.",
      "For professional print work, a designer may still want to tidy the traced paths in a vector editor.",
    ],
    faqs: [
      {
        q: "Is this a real vector file or a PNG inside an SVG?",
        a: "It's a real vector. The image is traced into colored paths, so it scales without pixelation.",
      },
      {
        q: "Can I vectorize a photo?",
        a: "You can, using the Photo poster style, but the result is a stylized, posterized image. Tracing can't reproduce photographic detail.",
      },
      {
        q: "Which tracing style should I choose?",
        a: "Use Logo for marks with a handful of solid colors, Illustration for drawings with more colors and gradients, and Photo poster for an artistic effect.",
      },
      {
        q: "Is my logo uploaded?",
        a: "No. Tracing runs in your browser and the file is never sent to or stored on Snapdeft's servers.",
      },
    ],
    related: ["svg-to-png", "png-to-ico", "jpg-to-png", "png-to-avif"],
    guides: ["remove-background-from-photo"],
    emoji: "sparkles",
  },
  {
    slug: "jpg-to-pdf",
    from: "JPG",
    to: "PDF",
    tool: "pdf-scanner",
    title: "JPG to PDF: combine photos into one document",
    description:
      "Combine JPG photos into a single PDF, reorder and rotate pages, and choose A4 or Letter. Built in your browser, so documents stay private. Free and unlimited.",
    h1: "Turn JPG images into a PDF",
    intro:
      "Need to send receipts, ID scans or a multi-page form as one file? Snapdeft's **Make PDF** tool puts your **JPG** photos into a single **PDF** in the order you choose, right in the browser.",
    why: [
      "Many applications, schools and employers ask for documents as one PDF.",
      "A single PDF is easier to email and keeps pages in the right order.",
      "PDFs print at a consistent page size, unlike loose photos.",
    ],
    steps: [
      "Open Scan & PDF — the Make PDF tab is selected.",
      "Add your JPG photos, or snap pages with your camera.",
      "Drag pages into order and rotate any that are sideways.",
      "Choose a page size (A4, Letter or Fit to photo) and margins.",
      "Build the PDF and save it.",
    ],
    about: {
      from: "JPG is the standard format for photos from phones and cameras. Each file holds one image, which makes multi-page documents awkward to send and keep in order.",
      to: "PDF (Portable Document Format) was created by Adobe in the early 1990s and became an open ISO standard in 2008. It keeps layout and page order fixed across devices, opens in every browser, and is the expected format for forms and official paperwork.",
    },
    tips: [
      "Choose A4 or Letter if the PDF will be printed; Fit to photo makes each page match the image's shape.",
      "Photograph documents in good, even light — or use the camera button to snap pages straight into the PDF.",
      "If the PDF is too big to email, run it through Snapdeft's PDF compressor afterward.",
    ],
    faqs: [
      {
        q: "Can I combine several JPGs into one PDF?",
        a: "Yes. Add as many images as you need; each becomes a page, in the order you arrange them.",
      },
      {
        q: "Will my photos be uploaded?",
        a: "No. The PDF is assembled in your browser, and your images are never uploaded to or stored on Snapdeft's servers.",
      },
      {
        q: "Can I mix JPG, PNG and iPhone photos?",
        a: "Yes. Make PDF accepts JPG, PNG, WebP and HEIC images in the same document, as long as your browser can open them.",
      },
    ],
    related: ["png-to-pdf", "pdf-to-jpg", "heic-to-jpg", "tiff-to-jpg"],
    guides: ["scan-documents-with-phone", "reduce-pdf-size"],
    emoji: "page",
  },
  {
    slug: "png-to-pdf",
    from: "PNG",
    to: "PDF",
    tool: "pdf-scanner",
    title: "Convert PNG screenshots and graphics to PDF",
    description:
      "Put PNG screenshots, charts or scans into one tidy PDF with your choice of page size and margins. Private, in-browser and free — no sign-up required.",
    h1: "PNG to PDF converter",
    intro:
      "Screenshots of receipts, charts and chat threads are usually **PNG** files. Snapdeft collects them into a single **PDF** you can attach, print or archive, without the images ever leaving your device.",
    why: [
      "Bundle a series of screenshots into one file for a report, claim or support ticket.",
      "Print graphics on standard A4 or Letter pages with proper margins.",
      "Share a single PDF instead of a pile of image attachments.",
    ],
    steps: [
      "Open Scan & PDF; Make PDF is the first tab.",
      "Add your PNG files (drop, paste or tap to choose).",
      "Reorder, rotate or remove pages as needed.",
      "Pick page size and margins, then build and save the PDF.",
    ],
    about: {
      from: "PNG is a lossless image format with transparency support, which is why screenshots and diagrams are usually saved as PNG. Text and lines stay crisp, but each file is still just one picture.",
      to: "PDF is a fixed-layout document format that looks the same on every device and printer. It can hold many pages in a single file and is the standard for sharing documents.",
    },
    tips: [
      "Transparent areas in a PNG show up as white on the PDF page.",
      "Long, scrolling screenshots fit better with Fit to photo than with A4, which would shrink them to a narrow strip.",
      "Use “None” for margins if you want images to fill the page edge to edge.",
    ],
    faqs: [
      {
        q: "Will the text in my screenshot stay sharp?",
        a: "Screenshot text is part of the image, so it stays as sharp as the original PNG. It won't become selectable text; use Snapdeft's Read text (OCR) tool if you need that.",
      },
      {
        q: "Is there a page limit?",
        a: "No fixed limit. Very large documents simply depend on your device's memory.",
      },
      {
        q: "Does it work offline-friendly and privately?",
        a: "The PDF is built entirely in your browser. Nothing is uploaded or stored on Snapdeft's servers.",
      },
    ],
    related: ["jpg-to-pdf", "pdf-to-png", "png-to-jpg", "heic-to-png"],
    guides: ["reduce-pdf-size", "scan-documents-with-phone"],
    emoji: "memo",
  },
  {
    slug: "pdf-to-jpg",
    from: "PDF",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=pdf&to=jpg",
    title: "PDF to JPG — save each page as an image",
    description:
      "Export PDF pages as JPG images at the resolution you choose, one file per page. Pages are rendered in your browser, so documents stay private. Free.",
    h1: "Convert PDF pages to JPG",
    intro:
      "Need a page of a PDF as a picture — for a social post, a slide, or an app that only takes images? Snapdeft renders each **PDF** page and saves it as a **JPG**, entirely on your device.",
    why: [
      "Post a flyer, menu or certificate on social media, which won't accept PDFs.",
      "Insert a page into a presentation or chat as an image.",
      "Upload forms that ask for an image rather than a document.",
      "Preview a page on devices that don't open PDFs well.",
    ],
    steps: [
      "Drop your PDF into the Image Converter.",
      "Choose JPG under “Convert to.”",
      "Pick which pages to export and the resolution (DPI).",
      "Press Convert and save the images — one JPG per page, or a .zip.",
    ],
    about: {
      from: "PDF stores pages as a mix of vector text, shapes and embedded images, so it can be rendered sharply at any size. That flexibility also means many apps and websites won't accept it where they expect a picture.",
      to: "JPG is a compact, universally supported photo format. It's well suited to scanned pages and photo-rich layouts, though very fine text can look slightly soft at low quality settings.",
    },
    tips: [
      "150 DPI is fine for screens and sharing; use 300 DPI for printing or when you'll zoom into small text.",
      "Page ranges like “1-3, 5” let you export only the pages you need.",
      "Pages are rendered on a white background, so transparent areas appear white.",
      "For text-heavy pages you'll edit or zoom into, PNG keeps lettering crisper than JPG.",
    ],
    faqs: [
      {
        q: "Will I get one image per page?",
        a: "Yes. Each selected page becomes its own JPG, named in page order, and you can download them all as a .zip.",
      },
      {
        q: "What DPI should I choose?",
        a: "About 150 DPI suits phones and the web. Choose 300 DPI for print or small text — the files will be roughly four times as many pixels.",
      },
      {
        q: "Can it open password-protected PDFs?",
        a: "Encrypted PDFs that require a password to open can't be rendered. Remove the password in the app that created it first.",
      },
      {
        q: "Is my PDF uploaded?",
        a: "No. Pages are rendered in your browser and nothing is uploaded to or stored on Snapdeft's servers.",
      },
    ],
    related: ["pdf-to-png", "jpg-to-pdf", "png-to-jpg", "jpg-to-webp"],
    guides: ["reduce-pdf-size", "sign-a-pdf-online"],
    emoji: "page",
  },
  {
    slug: "pdf-to-png",
    from: "PDF",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=pdf&to=png",
    title: "Export PDF pages as crisp, lossless PNG images",
    description:
      "Render PDF pages to sharp PNG images for slides, docs and design tools. Choose pages and DPI; everything happens in your browser. Free and unlimited.",
    h1: "PDF to PNG with sharp text and lines",
    intro:
      "Diagrams, charts and text-heavy pages look best as **PNG**, which keeps edges crisp with no compression blur. Snapdeft renders the **PDF** pages you choose and saves them as PNGs without uploading your document.",
    why: [
      "Lossless PNG keeps small text and thin lines crisp.",
      "Drop a chart or diagram from a report into slides or documentation.",
      "Wikis and design tools reliably accept PNG.",
    ],
    steps: [
      "Add your PDF to the Image Converter.",
      "Select PNG under “Convert to.”",
      "Choose the pages and the resolution (DPI).",
      "Convert and save the PNGs one by one or as a .zip.",
    ],
    about: {
      from: "PDF is a page description format that mixes vector graphics, fonts and images. Because it's resolution-independent, a page can be rendered at whatever pixel size you need.",
      to: "PNG is a lossless raster format with transparency support. It's the standard choice for screenshots, diagrams and anything with text, where JPG compression would create fuzzy edges.",
    },
    tips: [
      "Use 300 DPI if the PNG will be printed or cropped tightly; 150 DPI is usually enough for screens.",
      "High-DPI PNGs of full pages can be large. If size matters more than crispness, export JPG instead.",
      "Pages are rendered onto white, so the PNG won't have a transparent background.",
    ],
    faqs: [
      {
        q: "PNG or JPG for PDF pages?",
        a: "PNG for text, diagrams and line art; JPG for scanned photos or image-heavy pages where smaller files matter more.",
      },
      {
        q: "Can I convert just one page?",
        a: "Yes. Enter a page number or a range such as “2-4” to export only those pages.",
      },
      {
        q: "Do my files stay private?",
        a: "Yes. The PDF is opened and rendered in your browser and never uploaded or stored by Snapdeft.",
      },
    ],
    related: ["pdf-to-jpg", "png-to-pdf", "png-to-svg", "png-to-jpg"],
    guides: ["reduce-pdf-size"],
    emoji: "memo",
  },
  {
    slug: "svg-to-png",
    from: "SVG",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=svg&to=png",
    title: "Render SVG to PNG at high resolution, free",
    description:
      "Turn SVG logos and icons into high-resolution PNG images with transparent backgrounds. Rendered locally in your browser — no uploads, no account, no limits.",
    h1: "SVG to PNG converter",
    intro:
      "Many apps, social networks and email clients don't accept **SVG** files. Snapdeft renders your vector at a generous size and saves it as a **PNG** with its transparency intact, so it looks sharp wherever you paste it.",
    why: [
      "Social media, messaging apps and most email clients don't display SVG.",
      "Office documents and some presentation tools handle PNG more reliably.",
      "A PNG of your logo is handy for profile pictures and app stores.",
    ],
    steps: [
      "Drop your SVG into the Image Converter.",
      "Choose PNG under “Convert to.”",
      "Resize if you need an exact pixel size.",
      "Convert and save the PNG.",
    ],
    about: {
      from: "SVG is an XML-based vector format standardized by the W3C. It describes shapes, paths and text mathematically, so it stays sharp at any size and is often tiny. Browsers render it natively, but many non-web apps don't.",
      to: "PNG is a lossless raster format with full alpha transparency. Once rendered to PNG, an image has a fixed pixel size, but it can be opened by virtually any app or platform.",
    },
    tips: [
      "Small SVGs are rendered at least 1024 px on the long side (up to 4096 px), so the PNG is sharp enough for most uses.",
      "Transparent areas stay transparent in the PNG — great for logos placed on colored backgrounds.",
      "SVGs that rely on external fonts or linked images may render differently; outline text in your design tool first for exact results.",
    ],
    faqs: [
      {
        q: "What size will my PNG be?",
        a: "Snapdeft reads the SVG's width, height or viewBox and scales small drawings up to at least 1024 px on the long side. You can resize to an exact size before converting.",
      },
      {
        q: "Will the background stay transparent?",
        a: "Yes. PNG supports transparency, so any area your SVG leaves empty stays transparent.",
      },
      {
        q: "Is my file uploaded?",
        a: "No. The SVG is rendered in your browser and never sent to or stored on Snapdeft's servers.",
      },
    ],
    related: ["png-to-svg", "png-to-ico", "webp-to-png", "png-to-jpg"],
    guides: ["create-qr-code-for-wifi"],
    emoji: "sparkles",
  },
  {
    slug: "png-to-ico",
    from: "PNG",
    to: "ICO",
    tool: "image-converter",
    toolQuery: "?from=png&to=ico",
    title: "PNG to ICO favicon maker (16, 32, 48, 256 px)",
    description:
      "Create a multi-size .ico favicon or Windows icon from a PNG, with 16, 32, 48 and 256 px sizes in one file. Built in your browser, free and private.",
    h1: "Make an ICO favicon from a PNG",
    intro:
      "A website **favicon** or Windows app icon needs an **ICO** file that holds several sizes at once. Snapdeft builds one from your **PNG**, keeping transparency and downscaling each size carefully so small icons stay crisp.",
    why: [
      "Browsers still look for /favicon.ico on many sites and tools.",
      "Windows shortcuts and desktop apps use ICO icons.",
      "One file holds all the sizes, so the system picks the sharpest for each place.",
    ],
    steps: [
      "Open the Image Converter and add a square PNG (512 px or larger is ideal).",
      "Choose ICO under “Convert to.”",
      "Keep the default sizes — 16, 32, 48 and 256 px — or adjust them.",
      "Convert and save the .ico file.",
    ],
    about: {
      from: "PNG is a lossless format with alpha transparency, which makes it the natural source for logos and icons. A single PNG holds one size only.",
      to: "ICO is Microsoft's icon container from the early days of Windows. One file can hold several images at different sizes; modern ICOs store each size as a PNG, a method supported since Windows Vista and by every current browser for favicons.",
    },
    tips: [
      "Use a square source image. Non-square images are centered with transparent padding.",
      "Simplify the design for 16 px — thin lines and small text disappear at that size.",
      "16 and 32 px cover browser tabs, 48 px is used by Windows, and 256 px covers high-DPI desktops.",
      "Sizes are limited to 256 px, the maximum the ICO format allows.",
    ],
    faqs: [
      {
        q: "Which sizes does the ICO include?",
        a: "By default 16, 32, 48 and 256 px. Each is stored as a PNG inside the ICO file, with transparency preserved.",
      },
      {
        q: "Do I still need favicon.ico today?",
        a: "Modern browsers also accept PNG and SVG favicons, but an ICO remains a safe fallback for older browsers, bookmarks and tools that request /favicon.ico directly.",
      },
      {
        q: "Will my transparent background be kept?",
        a: "Yes. ICO supports transparency, and every size keeps it.",
      },
    ],
    related: ["svg-to-png", "png-to-svg", "webp-to-png", "jpg-to-png"],
    guides: ["create-qr-code-for-wifi"],
    emoji: "gem",
  },
  {
    slug: "jpg-to-webp",
    from: "JPG",
    to: "WebP",
    tool: "image-converter",
    toolQuery: "?from=jpg&to=webp",
    title: "JPG to WebP: lighter images for your website",
    description:
      "Convert JPG photos to WebP for faster-loading websites and smaller uploads. Batch conversion runs on your device — free, unlimited and fully private.",
    h1: "Convert JPG to WebP",
    intro:
      "**WebP** typically saves around a quarter to a third of the file size compared with **JPG** at similar quality, and every current major browser displays it. It's an easy win for blogs, online stores and portfolios.",
    why: [
      "Smaller images load faster, especially on mobile data.",
      "WebP is widely supported by browsers, CMSs and website builders.",
      "Converting a whole folder of product photos at once saves time.",
    ],
    steps: [
      "Add your JPG photos to the Image Converter.",
      "Select WebP under “Convert to.”",
      "Set the quality (75–85% works well for most web photos).",
      "Convert and download the WebP files, or all of them as a .zip.",
    ],
    about: {
      from: "JPG is the most common photo format and works everywhere, but its 1990s-era compression is less efficient than newer formats.",
      to: "WebP, introduced by Google in 2010, supports lossy and lossless compression, transparency and animation. Every current major browser supports it, and it's often accepted by website builders and CMS platforms, though some older desktop apps can't open it.",
    },
    tips: [
      "Resize before converting — a 4000 px photo in a 1200 px slot wastes far more bytes than the format choice saves.",
      "Very low quality settings can smear fine textures; check fabrics, hair and foliage in the preview.",
      "Keep your original JPGs if you might need to send the images to someone using older software.",
    ],
    faqs: [
      {
        q: "WebP or AVIF?",
        a: "AVIF usually compresses further, but WebP encodes faster and has been supported for longer. WebP is a dependable default; AVIF is worth it for heavily optimized sites.",
      },
      {
        q: "Will my photos lose quality?",
        a: "WebP is lossy at the settings most people use, like JPG. At 80% quality or higher the difference is rarely visible.",
      },
      {
        q: "Is anything uploaded?",
        a: "No. Conversion happens in your browser; Snapdeft never receives your photos.",
      },
    ],
    related: ["webp-to-jpg", "jpg-to-avif", "png-to-jpg", "heic-to-jpg"],
    guides: ["compress-images-for-email", "make-product-photos-white-background"],
    emoji: "rocket",
  },
  {
    slug: "tiff-to-jpg",
    from: "TIFF",
    to: "JPG",
    tool: "image-converter",
    toolQuery: "?from=tiff&to=jpg",
    title: "Convert TIFF scans to JPG for easy sharing",
    description:
      "Turn large TIFF scans and camera files into compact JPGs you can email or upload. Decoded right in your browser, so nothing is uploaded. Free and unlimited.",
    h1: "TIFF to JPG converter",
    intro:
      "Scanners and professional workflows often produce **TIFF** files that are huge and that most browsers can't display. Converting to **JPG** makes them small enough to email and easy to open anywhere — and Snapdeft decodes TIFF itself, so it works even where your browser can't preview it.",
    why: [
      "TIFF scans can be tens of megabytes, far too big for email.",
      "Most web browsers and many upload forms don't support TIFF.",
      "JPG previews of archived scans are quicker to browse and share.",
    ],
    steps: [
      "Drop your .tif or .tiff files into the Image Converter.",
      "Choose JPG under “Convert to.”",
      "Set quality and, if the TIFF has transparency, a background color.",
      "Convert and save the JPGs.",
    ],
    about: {
      from: "TIFF (Tagged Image File Format) dates back to 1986 and remains common in scanning, printing and archiving. It can store uncompressed or losslessly compressed images, high bit depths, layers and multiple pages, which makes it flexible but heavy. Browser support is limited to Safari.",
      to: "JPG compresses photos and scans efficiently and is accepted almost everywhere. It's lossy and has no transparency, which is fine for viewing and sharing but not for long-term archival masters.",
    },
    tips: [
      "Multi-page TIFFs are converted using the first page only. For multi-page scans, export the pages separately or keep the TIFF.",
      "Keep the original TIFF as your archival copy; use the JPG for sharing.",
      "For scanned text documents, 85–90% quality keeps lettering clean.",
    ],
    faqs: [
      {
        q: "What happens with multi-page TIFF files?",
        a: "Snapdeft converts the first page of a multi-page TIFF. Other pages are not included in the JPG.",
      },
      {
        q: "My browser can't open TIFF — will this still work?",
        a: "Yes. Snapdeft decodes TIFF with its own built-in decoder, so it works in Chrome, Edge and Firefox as well as Safari.",
      },
      {
        q: "Are my scans private?",
        a: "Yes. They're decoded and converted in your browser and never uploaded to or stored on Snapdeft's servers.",
      },
    ],
    related: ["jpg-to-pdf", "bmp-to-png", "png-to-jpg", "heic-to-jpg"],
    guides: ["scan-documents-with-phone", "compress-images-for-email"],
    emoji: "page",
  },
  {
    slug: "gif-to-png",
    from: "GIF",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=gif&to=png",
    title: "GIF to PNG — grab a still frame without color loss",
    description:
      "Convert a GIF to a high-quality PNG still image, keeping transparency. Uses the first frame of animated GIFs. Free, private and done in your browser.",
    h1: "Convert GIF to PNG",
    intro:
      "Old logos, icons and clip art often come as **GIFs**. Converting to **PNG** gives you a modern, lossless file that keeps transparency and is easier to edit. For animated GIFs, Snapdeft saves the **first frame** as a still image.",
    why: [
      "Edit an old GIF logo without being limited to a 256-color palette.",
      "Grab a still thumbnail from an animated GIF.",
      "PNG is the better format for reusing graphics in documents and design tools.",
    ],
    steps: [
      "Open the Image Converter and add your GIF.",
      "Choose PNG under “Convert to.”",
      "Optionally resize or crop.",
      "Convert and save the PNG.",
    ],
    about: {
      from: "GIF was introduced by CompuServe in 1987. It's lossless but limited to 256 colors per frame, supports simple on/off transparency and can contain animations, which is why it's still popular for short loops.",
      to: "PNG was designed as GIF's successor: lossless, with millions of colors and smooth alpha transparency. It doesn't do animation in its common form, but it's ideal for still graphics.",
    },
    tips: [
      "Animated GIFs are converted using the first frame only — the PNG will be a still image.",
      "Converting won't add colors the GIF never had; banding in gradients will carry over.",
      "Pixel-art GIFs look best if you keep the original size, or scale by whole multiples like 2x or 4x.",
    ],
    faqs: [
      {
        q: "Will my animated GIF stay animated?",
        a: "No. The PNG is a still image made from the GIF's first frame.",
      },
      {
        q: "Is the transparency kept?",
        a: "Yes. Transparent pixels in the GIF stay transparent in the PNG.",
      },
      {
        q: "Is the PNG better quality?",
        a: "It's an exact, lossless copy of the frame. It won't look better than the GIF, but it won't lose anything either, and it's easier to edit further.",
      },
    ],
    related: ["bmp-to-png", "webp-to-png", "png-to-ico", "png-to-svg"],
    guides: ["compress-images-for-email"],
    emoji: "party",
  },
  {
    slug: "bmp-to-png",
    from: "BMP",
    to: "PNG",
    tool: "image-converter",
    toolQuery: "?from=bmp&to=png",
    title: "Shrink BMP bitmaps to PNG without quality loss",
    description:
      "Convert bulky BMP bitmaps to lossless PNG files that are far smaller and open everywhere. In-browser conversion — free, unlimited and nothing is uploaded.",
    h1: "BMP to PNG: same pixels, smaller file",
    intro:
      "**BMP** files from old Windows apps, scanners and industrial software are usually uncompressed and very large. **PNG** keeps every pixel identical while compressing the data, so you get the same image at a fraction of the size.",
    why: [
      "BMPs are often several times larger than the same image as PNG.",
      "Web pages, wikis and email clients handle PNG far better than BMP.",
      "Lossless PNG means nothing changes visually — it's a pure size and compatibility win.",
    ],
    steps: [
      "Drop your .bmp files into the Image Converter.",
      "Choose PNG under “Convert to.”",
      "Press Convert.",
      "Save the PNGs individually or as a .zip.",
    ],
    about: {
      from: "BMP (bitmap) is a Windows image format from the late 1980s. It usually stores pixels uncompressed, which makes files simple to read but very large. It's still produced by some legacy software, scanners and embedded devices.",
      to: "PNG compresses images losslessly, so the decoded pixels are identical to the original. It's supported by every browser and operating system and adds optional transparency.",
    },
    tips: [
      "Screenshots and diagrams saved as BMP shrink the most, often by 90% or more.",
      "If the BMP is a photograph and you only need to share it, JPG will be smaller still.",
      "Converting is lossless: you can safely delete the BMP afterward if you no longer need the original format.",
    ],
    faqs: [
      {
        q: "Will I lose any quality?",
        a: "No. PNG is lossless, so the image is pixel-for-pixel identical to the BMP.",
      },
      {
        q: "Why is BMP so big?",
        a: "Most BMP files store every pixel without compression. PNG stores the same pixels with lossless compression.",
      },
      {
        q: "Is my file uploaded to convert it?",
        a: "No. Everything happens in your browser, and Snapdeft never stores your files.",
      },
    ],
    related: ["tiff-to-jpg", "gif-to-png", "png-to-jpg", "jpg-to-png"],
    guides: ["compress-images-for-email"],
    emoji: "laptop",
  },
];
