import type { ToolId } from "@/lib/tools";

/** Pages for the people who search by who they are rather than by file type (/for/[slug]). */
export interface UseCase {
  slug: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  jobs: { tool: ToolId; title: string; text: string }[];
  links: { href: string; label: string }[];
  faqs: { q: string; a: string }[];
}

export const USE_CASES: UseCase[] = [
  {
    slug: "students",
    name: "Students",
    title: "Free file tools for students: scan notes, merge PDFs, record lectures",
    description: "Scan handwritten notes to PDF, merge assignments into one file, shrink it to the upload limit and record lectures. Free, with no watermark.",
    h1: "Hand it in as one clean PDF",
    intro: "Most coursework ends the same way: photos of pages, three separate files and an upload box with a size limit. These tools turn that into one readable PDF, on your phone or in the library's browser.",
    jobs: [
      { tool: "scanner", title: "Scan handwritten pages", text: "Photograph the pages, put them in order and save one PDF. You can also read the text out of a page in English or Arabic." },
      { tool: "compressor", title: "Get under the upload limit", text: "Set a custom size and shrink a heavy scan or video until the portal accepts it." },
      { tool: "recorder", title: "Record the lecture", text: "Recording is free. A transcript and summary use AI credits, and you get some free every day." },
      { tool: "notes", title: "Keep track of deadlines", text: "Write or speak your to-dos and set a reminder for each one." },
    ],
    links: [
      { href: "/how-to/scan-documents-with-phone", label: "Scan documents with your phone" },
      { href: "/how-to/merge-pdf-files", label: "Merge PDF files" },
      { href: "/blog/scan-multiple-pages-into-one-pdf", label: "Put many pages in one PDF" },
      { href: "/convert/heic-to-jpg", label: "HEIC to JPG" },
    ],
    faqs: [
      { q: "Is it free for students?", a: "Yes. Scanning, merging, compressing, converting and recording are free for everyone, with no watermark and no account. Only AI features use credits." },
      { q: "May I record a lecture?", a: "Ask first. Many universities and countries require the speaker's permission, and some lecturers share their own recordings." },
    ],
  },
  {
    slug: "small-business",
    name: "Small businesses",
    title: "File tools for small businesses: receipts, contracts and QR codes",
    description: "Scan receipts, sign contracts, make Wi-Fi and contact QR codes and turn meetings into action items. Files stay on your own device.",
    h1: "The paperwork side of a small business",
    intro: "Receipts, quotes, contracts and the Wi-Fi password customers keep asking for. Snapdeft handles the small file jobs without another monthly office subscription, and the documents stay on your device.",
    jobs: [
      { tool: "scanner", title: "Scan receipts and invoices", text: "Turn a pile of paper into one PDF your accountant can open." },
      { tool: "pdf-editor", title: "Sign and send back", text: "Draw, type or photograph your signature, add the date and return the PDF." },
      { tool: "qr", title: "Make QR codes", text: "Share your Wi-Fi, a link or your contact details, and download the code as PNG or SVG for print." },
      { tool: "recorder", title: "Turn meetings into tasks", text: "Record for free. AI credits add a transcript, a summary and a list of action items." },
    ],
    links: [
      { href: "/blog/how-to-scan-receipts", label: "How to scan receipts" },
      { href: "/how-to/sign-a-pdf-online", label: "Sign a PDF online" },
      { href: "/how-to/create-qr-code-for-wifi", label: "Make a Wi-Fi QR code" },
      { href: "/blog/qr-code-tips-for-small-businesses", label: "QR code tips for small businesses" },
    ],
    faqs: [
      { q: "Do my documents get uploaded?", a: "Scanning, signing, merging and compressing run on your device. Only the optional AI features send the content you choose, and Snapdeft doesn't keep it afterwards." },
      { q: "Is a drawn signature legally binding?", a: "It is accepted for many everyday agreements, but some documents need a certified or in-person signature. Check the rules that apply to yours." },
    ],
  },
  {
    slug: "online-sellers",
    name: "Online sellers",
    title: "Product photo tools for online sellers: white backgrounds, resize, WebP",
    description: "Cut out product photos, put them on white, resize them for your shop and convert up to 30 at a time. Free on your device.",
    h1: "Product photos that are ready to list",
    intro: "A listing needs a clean background, the right dimensions and a small file. You can do all three here with photos taken on a phone, and process a whole batch together.",
    jobs: [
      { tool: "background", title: "Put products on white", text: "Remove the background on your device for free, then choose white, a colour or transparent." },
      { tool: "converter", title: "Resize and convert in bulk", text: "Drop in up to 30 photos and save them as JPG, PNG, WebP or AVIF at the size your shop asks for." },
      { tool: "compressor", title: "Make pages load faster", text: "Shrink photos and product videos before you upload them." },
      { tool: "qr", title: "Read and make codes", text: "Scan a barcode from a photo, or make a QR code for your packaging." },
    ],
    links: [
      { href: "/how-to/make-product-photos-white-background", label: "White background product photos" },
      { href: "/blog/remove-background-for-amazon-shopify-listings", label: "Photos for Amazon and Shopify listings" },
      { href: "/convert/jpg-to-webp", label: "JPG to WebP" },
      { href: "/blog/ean-vs-upc-barcode-types", label: "EAN and UPC barcodes explained" },
    ],
    faqs: [
      { q: "How many photos can I do at once?", a: "Up to 30 in one batch." },
      { q: "Will the photos have a watermark?", a: "No. Files you save from Snapdeft never carry a watermark." },
    ],
  },
  {
    slug: "freelancers",
    name: "Freelancers",
    title: "Tools for freelancers: sign PDFs, record calls, send smaller files",
    description: "Sign client contracts, send files that fit in an email, keep call notes and remember follow-ups. One set of free tools for solo work.",
    h1: "Less admin between projects",
    intro: "When you work alone you are also the office manager. Snapdeft covers the small jobs around client work: a contract to sign, a video that's too big to email and a follow-up you can't forget.",
    jobs: [
      { tool: "pdf-editor", title: "Sign the contract", text: "Your signature is remembered on your device, so the next one takes seconds." },
      { tool: "compressor", title: "Send large files", text: "Presets fit a file under 25 MB for email or 16 MB for WhatsApp." },
      { tool: "recorder", title: "Keep a record of the call", text: "Record with permission, then use AI credits for a transcript and summary." },
      { tool: "notes", title: "Remember the follow-up", text: "Say what you need to do and get a checklist with reminders." },
    ],
    links: [
      { href: "/blog/how-to-e-sign-a-pdf-safely", label: "How to e-sign a PDF safely" },
      { href: "/blog/compress-pdf-for-email", label: "Compress a PDF for email" },
      { href: "/how-to/voice-notes-to-todo-list", label: "Turn voice notes into to-dos" },
      { href: "/blog/meeting-minutes-template", label: "Meeting minutes template" },
    ],
    faqs: [
      { q: "Do I need an account?", a: "Not for the tools that run on your device. An account is only needed for AI features and paid plans." },
      { q: "Can I use it on my phone and laptop?", a: "Yes. The website works in any modern browser, and the iPhone and Android apps have the same tools." },
    ],
  },
  {
    slug: "teachers",
    name: "Teachers",
    title: "Free tools for teachers: worksheets to PDF, QR codes, smaller videos",
    description: "Scan worksheets to PDF, make QR codes for class links, shrink lesson videos and pull text out of a page. Free and without an account.",
    h1: "From paper worksheet to shared link",
    intro: "Good teaching material often lives on paper or in a file that is too large to share. These tools get it into a form a class can open, without asking anyone to sign up.",
    jobs: [
      { tool: "scanner", title: "Scan worksheets", text: "Turn pages from a folder into one PDF, or read the text so you can edit it." },
      { tool: "qr", title: "Share links by QR code", text: "Put a code on the board or the handout and let the class scan it." },
      { tool: "compressor", title: "Shrink lesson videos", text: "Reduce a recording until it fits your school's platform or a chat group." },
      { tool: "converter", title: "Fix photo formats", text: "Turn iPhone HEIC photos into JPG so they open on every school computer." },
    ],
    links: [
      { href: "/how-to/extract-text-from-image", label: "Extract text from an image" },
      { href: "/how-to/make-a-pdf-from-photos", label: "Make a PDF from photos" },
      { href: "/blog/open-heic-files-on-windows", label: "Open HEIC files on Windows" },
      { href: "/convert/pdf-to-jpg", label: "PDF to JPG" },
    ],
    faqs: [
      { q: "Are pupils' files stored anywhere?", a: "Tools that run on the device don't upload files. Avoid the AI features for documents that contain pupils' personal details unless your school allows it." },
      { q: "Does it read Arabic?", a: "Yes. Text recognition works in English and Arabic." },
    ],
  },
  {
    slug: "job-seekers",
    name: "Job seekers",
    title: "Tools for job applications: one PDF, passport photo, signed forms",
    description: "Combine your CV and certificates into one PDF, size a passport photo, sign offer letters and stay under the upload limit. Free to use.",
    h1: "An application without file trouble",
    intro: "Job and visa portals are strict: one PDF, a photo at an exact size and nothing above a few megabytes. Here is each of those jobs, done on your own device.",
    jobs: [
      { tool: "scanner", title: "Combine your documents", text: "Merge your CV, certificates and ID scans into a single PDF in the right order." },
      { tool: "converter", title: "Size your photo", text: "Resize to passport and visa dimensions with ready-made presets." },
      { tool: "background", title: "Get a plain background", text: "Replace a busy background with white." },
      { tool: "pdf-editor", title: "Sign the offer", text: "Add your signature and the date, then save a finished PDF." },
    ],
    links: [
      { href: "/how-to/passport-photo-size", label: "Make a passport-size photo" },
      { href: "/blog/passport-photo-requirements-by-country", label: "Passport photo rules by country" },
      { href: "/how-to/reduce-pdf-size", label: "Reduce PDF size" },
      { href: "/how-to/merge-pdf-files", label: "Merge PDF files" },
    ],
    faqs: [
      { q: "Will an edited passport photo be accepted?", a: "It depends on the country. Some authorities reject photos with a digitally changed background, so check the official rules first." },
      { q: "Is my ID uploaded when I scan it?", a: "No. Making and merging PDFs happens on your device." },
    ],
  },
];
export const findUseCase = (slug: string) => USE_CASES.find((u) => u.slug === slug);
