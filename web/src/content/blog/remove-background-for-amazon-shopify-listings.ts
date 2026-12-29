import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "remove-background-for-amazon-shopify-listings",
  title: "Remove Backgrounds for Amazon and Shopify Product Listings",
  description:
    "Prepare marketplace product photos: white main images, square framing, padding, image size, batch background removal and the right file format to upload.",
  category: "images",
  tags: ["ecommerce", "product photos", "background removal", "amazon", "shopify"],
  published: "2026-11-17",
  emoji: "scissors",
  cover: "/blog/remove-background-for-amazon-shopify-listings.webp",
  tools: ["background-remover", "image-converter"],
  body: `On a marketplace, your main product photo does most of the selling before anyone reads a word. Shoppers scroll past dozens of thumbnails, and the ones that look clean and consistent tend to feel more trustworthy. For most sellers, that starts with removing a messy background: a kitchen counter, a living room floor, a cardboard box. This guide covers what Amazon and Shopify generally expect from product images, and a practical workflow for turning ordinary phone photos into listing-ready images.

## What marketplaces expect from the main image

Every marketplace sets its own rules, and they change over time, so treat the points below as a starting point and check the current seller documentation before you upload.

### Amazon

Amazon is known for strict main-image requirements. Its guidelines for most categories have long asked for a **pure white background** (often described as RGB 255, 255, 255) behind the main image, with the product filling most of the frame and no added text, logos, borders or watermarks. Secondary images can usually show the product in use, in context or with infographics. Requirements differ by category, and some categories have extra rules, so read the current product image requirements in Seller Central for your category.

### Shopify

Shopify is your own store, so there is no single marketplace rule. You choose the look. What matters most is **consistency**: if every product on a collection page has the same background color, framing and aspect ratio, the grid looks orderly and professional. Many stores pick white or a very light neutral. Shopify themes often display product images in a square or fixed-ratio grid, so mixed shapes can be cropped or padded unevenly. Check your theme's documentation for its recommended image ratio and size.

### Other channels

eBay, Etsy, Google Shopping and social shops each have their own guidance. A clean white or light background and a square main image are a safe default for many of them, but again, check each channel's current rules.

## Step 1: shoot with the cutout in mind

Background removal works best when the photo gives it a fair chance:

- **Use soft, even light.** Daylight near a window or a cheap softbox avoids harsh shadows that confuse edge detection.
- **Separate product and background.** A plain wall or sheet in a contrasting color makes the outline easier to find.
- **Keep it sharp.** Rest the phone on something steady and tap to focus on the product.
- **Shoot a little wider.** Leave space around the product so you can frame and pad it later without cutting off edges.

Our post on [product photo background removal tips](/blog/product-photo-background-removal-tips) has more detail on lighting and tricky materials like glass and fur.

## Step 2: remove the background

Snapdeft's [Background Remover](/tools/background-remover) runs on your device in the browser, so your product photos aren't uploaded to Snapdeft's servers. It is designed for exactly this job:

1. Add your photos. You can drop in a whole batch.
2. Choose **Product shot**. This places the cutout on a **White** or **Soft grey** backdrop, with an optional **Soft shadow** so the product doesn't look like it is floating.
3. Check the edges. If the model missed a strap or kept a bit of the table, use the brush to restore or erase those areas.
4. Pick the framing and size, then export.

If a photo is particularly difficult, such as fine hair, transparent packaging or low contrast, the optional HD cutout ✦ uses an AI model and AI credits. Only the photo you choose is sent to the AI provider, and Snapdeft doesn't store it. The standard on-device removal is free and unlimited.

> Tip: for Amazon main images, use the plain White backdrop. A drop shadow is often acceptable for secondary images, but check your category's current rules before using one on the main image.

## Step 3: frame it square with consistent padding

Framing is where many listings look amateur. One product fills the whole square, the next sits small in a corner.

- **Use a 1:1 square** for main images. The Background Remover has a 1:1 option labeled for marketplaces, and a **Crop to subject** option that trims tightly around the product with padding.
- **Keep the product large.** Amazon's guidance has generally asked for the product to fill most of the image area. A margin of roughly 5 to 15 percent on each side usually looks balanced.
- **Be consistent.** Use the same framing and padding for every product in a collection, so the grid lines up.
- **Center the product** unless you have a reason not to. For tall items like bottles, let the height define the fill and accept more space on the sides.

## Step 4: choose size and file format

Larger images let shoppers zoom, which many marketplaces encourage. A long edge of 2000 px is a sensible target for main images, and the Background Remover offers **Full size**, **2000 px** and **1080 px** output. Check your marketplace's current minimum and maximum dimensions and file size limits.

| Format | Best for | Notes |
|---|---|---|
| JPG | Marketplace uploads, white backgrounds | Small files, universally accepted |
| PNG | Transparent cutouts, further editing | Larger files, keeps transparency |
| WebP | Your own website | Smaller than JPG, but not accepted everywhere |

For a white-background main image, JPG is usually the practical choice: it is widely accepted and much smaller than PNG. Keep a PNG with a transparent background as your master copy, so you can place the product on a different color later without cutting it out again.

If you need to switch formats afterward, the [Image Converter](/tools/image-converter) handles it in the browser, for example [PNG to JPG](/convert/png-to-jpg) for uploads or [JPG to WebP](/convert/jpg-to-webp) for your own store pages. It can also remove hidden metadata such as location from photos before you publish them.

## Step 5: batch the whole catalog

If you are listing dozens of products, do the work in batches rather than one at a time:

- Shoot every product in the same setup during one session, so the lighting matches.
- Add the whole set to the Background Remover, apply the same mode, backdrop, framing and size, and fix the odd edge by hand.
- Download everything as a ZIP and name files clearly, such as \`sku-1042-main.jpg\`, so they are easy to match to listings.

There is a step-by-step version of this workflow in [how to make product photos with a white background](/how-to/make-product-photos-white-background).

## Common mistakes to avoid

- **Off-white backgrounds.** A light grey that looks white on your screen may not meet a pure-white rule.
- **Halos around the product.** Zoom in on the edges after removal, especially on dark products against white.
- **Text or badges on the main image.** Save "bestseller" banners and feature callouts for secondary images.
- **Mixed aspect ratios** in the same collection, which make store grids look uneven.
- **Over-compression.** A tiny file that looks blocky when zoomed undermines a quality product.

## Wrapping up

Marketplace-ready product photos come down to a few habits: shoot in even light, remove the background cleanly, frame every product square with the same padding, export at a generous size, and use JPG for uploads while keeping a transparent PNG master. Rules differ between Amazon, Shopify and other channels and they change, so check the current requirements before a big upload, then apply the same settings across your whole catalog.`,
  faq: [
    {
      q: "Does Amazon require a white background for product photos?",
      a: "Amazon's guidelines have long required a pure white background for the main image in most categories, while secondary images can show context. Requirements vary by category and change over time, so check the current rules in Seller Central.",
    },
    {
      q: "What size should product images be for Shopify?",
      a: "It depends on your theme, but square images around 2000 px on the long edge are a common choice because they allow zoom and display well in grids. Check your theme's documentation for its recommended ratio and size.",
    },
    {
      q: "Should I upload product photos as PNG or JPG?",
      a: "For white-background images, JPG is usually best because it is widely accepted and much smaller. Keep a transparent PNG as your master copy so you can change the background later.",
    },
  ],
};
