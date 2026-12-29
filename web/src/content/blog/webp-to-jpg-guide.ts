import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "webp-to-jpg-guide",
  title: "WebP to JPG: Why Saved Images Won't Open and How to Fix It",
  description:
    "Why websites serve WebP images, why saved copies fail in older apps, and how to convert WebP to JPG or PNG on your device while handling transparency.",
  category: "images",
  tags: ["webp", "jpg", "png", "image formats", "photo conversion"],
  published: "2026-10-14",
  emoji: "camera",
  cover: "/blog/webp-to-jpg-guide.webp",
  tools: ["image-converter"],
  body: `You right-click an image on a website, save it, and later find that your photo editor, slideshow software, or an upload form refuses to accept it. The file ends in .webp. Nothing is wrong with the image; it is simply in a format that the web adopted faster than some desktop software did. This guide explains why sites use WebP, how to turn a WebP file into a JPG or PNG that opens anywhere, and what to watch for along the way.

## Why websites serve WebP

WebP is an image format developed by Google and released in the early 2010s. It was designed for the web, where every kilobyte affects how quickly a page loads. Compared with JPG and PNG, WebP typically produces smaller files at similar visual quality, and it handles several jobs that used to need different formats:

- **Lossy compression** for photos, like JPG
- **Lossless compression** for graphics and screenshots, like PNG
- **Transparency** in both modes, which JPG cannot do
- **Animation**, as a lighter alternative to GIF

All major modern browsers support WebP, so site owners and content delivery networks often convert images to WebP automatically. Some sites even send WebP to browsers that support it and JPG to those that do not, which is why the same image can save as different formats on different machines. For the bigger picture on choosing formats for a site, see [the best image format for websites](/blog/best-image-format-for-websites).

## Why saved WebP files cause trouble

Browsers handle WebP well; the problems show up once the file leaves the browser:

- **Older desktop software.** Older versions of photo editors, office suites and slideshow tools may not recognize WebP at all.
- **Upload forms.** Many portals, marketplaces and application forms only accept JPG or PNG.
- **Print services.** Print kiosks and online print shops commonly expect JPG, PNG or PDF.
- **Messaging and email.** Some recipients' apps show a WebP attachment as a generic file rather than a picture.

Support is improving, and recent versions of most operating systems can preview WebP. But if you need a file that works everywhere, converting is still the dependable choice.

## How to convert WebP to JPG

Snapdeft's [Image Converter](/tools/image-converter) runs in your browser and processes images on your device, so the files are never stored on Snapdeft's servers. It is free to use; the optional AI ✦ features elsewhere in the app are not needed for conversion.

1. Open the [WebP to JPG converter](/convert/webp-to-jpg).
2. Drop in one or more WebP files.
3. Choose **JPG** and set the quality. Around 85 is a sensible default; go higher if you plan to print.
4. If the image has transparent areas, pick a **background color** to fill them (more on this below).
5. Optionally resize or crop, for example to meet an upload form's pixel limit.
6. Download the converted files.

The converted JPG is often larger than the WebP you started with. That is normal: JPG compression is less efficient, so it needs more bytes for a similar result.

## Transparency: JPG or PNG?

This is the main decision when converting WebP. JPG has no transparency, so any transparent pixels have to become a solid color. Logos, icons, product cutouts and stickers are often saved as WebP with transparent backgrounds, and converting them to JPG gives them a white (or whatever you choose) box behind them.

| If the WebP is... | Convert to | Why |
|---|---|---|
| A photo with no transparency | JPG | Small, universally supported |
| A logo, icon or cutout with transparency | PNG | Keeps transparent areas |
| A screenshot or graphic with sharp text | PNG | Lossless, no blurry edges |
| An animated WebP | Keep it as WebP if you can | JPG and PNG hold a single still frame |

For transparent images, use the [WebP to PNG converter](/convert/webp-to-png) instead. If you do need a JPG, choose a background color that matches where the image will be placed, so the fill looks intentional.

> If you are not sure whether an image has transparency, convert it to PNG first and open it in a viewer that shows a checkerboard pattern behind transparent areas.

## Quality tips

Every time a lossy image is re-saved in another lossy format, a little detail is lost. A few habits keep the damage small:

- **Convert once from the original**, rather than from a copy that has already been converted several times.
- **Use a high quality setting** for photos you will edit or print.
- **Do not upscale.** A small WebP thumbnail will not gain detail by being saved as a large JPG.
- **Resize down if size matters.** Reducing pixel dimensions shrinks files far more than lowering quality. The guide on [compressing images for email](/how-to/compress-images-for-email) covers this.

## Respect the image's owner

Being able to save an image from a web page does not mean you have the right to reuse it. Most images online are protected by copyright, and converting a file from WebP to JPG does not change that. It is generally fine to convert your own images, images you have a license for, or images that are clearly offered for download. For anything else, such as product photos from another shop or a photographer's portfolio, ask permission or look for a properly licensed alternative. When in doubt, check the site's terms or contact the owner.

## Going the other way

If you run a website and want the size benefits of WebP for your own photos, the reverse conversion is just as simple with the [JPG to WebP converter](/convert/jpg-to-webp). Keep your original JPGs as masters, and serve WebP to visitors.

## Wrapping up

WebP is a good format for the web, which is why so many sites use it. When a saved image will not open in another app or upload form, converting it to JPG solves the problem for photos, and converting to PNG is the better choice for anything with transparency or sharp text. Convert from the best copy you have, keep the quality high, and make sure you have the right to use the image.`,
  faq: [
    {
      q: "Why do images I save from websites end up as WebP?",
      a: "Many sites and content delivery networks serve WebP because it is usually smaller than JPG or PNG at similar quality. Some send WebP only to browsers that support it, so the format you get can depend on your browser.",
    },
    {
      q: "Does converting WebP to JPG lose quality?",
      a: "Slightly, because both are usually lossy and the image is re-compressed. At a high quality setting the difference is rarely visible. Convert from the original file once rather than repeatedly.",
    },
    {
      q: "What happens to transparent areas when I convert WebP to JPG?",
      a: "JPG cannot store transparency, so transparent pixels are filled with a solid background color. Convert to PNG instead if you need to keep transparent areas.",
    },
  ],
};
