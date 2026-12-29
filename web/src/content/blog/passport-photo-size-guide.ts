import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "passport-photo-size-guide",
  title: "Passport Photo Size Guide: Dimensions, Rules and Common Mistakes",
  description:
    "A practical guide to passport and visa photo sizes, head proportions, lighting and backgrounds, plus how to crop, resize and print your photo at the right size.",
  category: "images",
  tags: ["passport photo", "visa", "photo size", "printing", "travel"],
  published: "2026-11-12",
  emoji: "camera",
  tools: ["image-converter", "background-remover"],
  body: `Passport and visa photos look simple, but they are one of the most common reasons applications get delayed. The rules are strict, they differ from country to country, and a photo that looks perfectly fine to you can still be rejected for a shadow, a tilted head or the wrong proportions.

This guide covers the general principles that apply in most places, how to take a photo at home that has a good chance of passing, and how to crop, resize and print it accurately.

> **Important:** The official rules of the country you are applying to always win. Requirements differ between countries and between passports, visas and ID cards, and they change. Before you take or submit a photo, read the current guidance on your government's official website or the embassy's site, and follow it over anything here.

## Common passport photo sizes

Two sizes cover a large share of applications, but they are far from universal.

| Size | Where it's commonly used | Notes |
|---|---|---|
| 35 × 45 mm | Many countries, including the UK and Schengen/EU countries | Portrait format; widely used for passports and visas |
| 2 × 2 in (51 × 51 mm) | United States | Square; used for US passports and visas |

Plenty of countries use other dimensions, and some visa applications ask for a size that differs from the same country's passport photo. Don't assume; check the exact size listed on the form or official page for the document you are applying for.

## Head size and position

Most authorities specify how large your head should be in the frame, usually measured from the bottom of the chin to the top of the head (or the crown, excluding hair in some rules). For a 35 × 45 mm photo, guidance often puts the head at roughly 70 to 80 percent of the photo's height. US rules for 2 × 2 in photos describe a head size range in inches. Whatever the numbers in your country, the common principles are:

- Your face is centered horizontally, looking straight at the camera.
- Your head is upright, not tilted or turned.
- There is a little space between the top of your head and the top edge of the photo.
- Your shoulders are visible and level.

Getting the proportion wrong is one of the easiest mistakes to make when cropping at home, so compare your result with the official template if one is provided.

## Expression, glasses and appearance

Rules here are surprisingly consistent across many countries, though details vary:

- **Neutral expression**, mouth closed, eyes open and clearly visible.
- **No glasses** is a common rule in a number of countries, including the US and the UK, at the time of writing. Even where glasses are allowed, glare and frames covering the eyes can cause a rejection, so taking them off is the safer choice.
- **No hats or head coverings**, except for religious or medical reasons, which usually need to leave the full face visible and may require a signed statement.
- **Hair away from the eyes**, and nothing obscuring the face.
- **Recent photo**, typically taken within the last six months, showing how you look now.
- **No filters or beauty edits.** Smoothing skin or changing features can get a photo rejected.

## Background and lighting

Most countries require a plain, light, even background, often white, off-white or light grey. Some specify a particular shade. The background must have no patterns, objects or shadows.

To get there at home:

1. Stand about half a meter to a meter in front of a plain, light-colored wall, so your shadow falls behind you rather than on the wall.
2. Face a window with soft daylight, or use two lamps placed at equal distances on either side of the camera to light your face evenly.
3. Avoid overhead lights that create shadows under the eyes, nose and chin.
4. Have someone else take the photo from about 1 to 1.5 meters away at eye level, rather than taking a selfie. Selfies at arm's length distort facial proportions.
5. Use the main camera, turn off portrait or beauty modes, and take several shots.

If your wall isn't plain enough, Snapdeft's [Background Remover](/tools/background-remover) can place you on a white or custom-colored backdrop. Be careful, though: some authorities don't allow photos to be digitally altered, and an edited background with uneven edges around the hair can itself be a reason for rejection. A real plain wall is always the safest option. Our [step-by-step on removing a photo background](/how-to/remove-background-from-photo) explains how to check the edges if you do go this route.

## Digital photo uploads

Many applications are now online, and digital photo rules are often different from print rules. They can include:

- a minimum and maximum size in pixels
- a specific aspect ratio
- a file type, usually JPG
- a maximum file size
- a requirement that the photo is unedited

These requirements vary widely, so read the upload page carefully. If your phone saves photos as HEIC, convert to JPG first; see [how to convert iPhone photos to JPG](/how-to/convert-iphone-photos-to-jpg) or use the [HEIC to JPG converter](/convert/heic-to-jpg).

## Cropping and resizing with Snapdeft

Snapdeft's [Image Converter](/tools/image-converter) has a **Passport photo · 35×45 mm** preset. It produces an image of 413 × 531 pixels, which is exactly 35 × 45 mm at 300 DPI, a common print resolution. It's free, and it runs in your browser, so the photo isn't uploaded.

1. Start with a photo where your face is already roughly centered and there is space around your head and shoulders.
2. Open the Image Converter and pick the passport preset.
3. Choose **Fill (crop)**. The preset crops from the center to the right shape, so if your face is off-center in the original, crop it to center first.
4. Pick JPG as the output format and download.
5. Compare the result with your country's head-size guidance. If your head is too small or too large in the frame, re-crop the original more tightly or loosely and try again.

The preset is designed for 35 × 45 mm photos. For a square format such as the US 2 × 2 in size, a square preset gives you the right shape, but you'll need to check the head proportion yourself and make sure the pixel dimensions meet the official digital requirements. Many people find it simpler to use the official photo tool their government provides, where one exists. There's more detail in our [passport photo size how-to](/how-to/passport-photo-size).

## Printing at the correct physical size

A correct digital file can still come out the wrong size on paper. To print accurately:

- **Print at actual size (100%).** Turn off "fit to page" or "fill" options in the print dialog, which stretch the image.
- **Use a print layout or photo service** that lets you place several 35 × 45 mm photos on one sheet, then cut them out carefully along straight lines.
- **Use matte or glossy photo paper** as your authority requires; some specify a type of paper, and ordinary printer paper is rarely accepted.
- **Measure the printed photo with a ruler** before you submit it. If it's off by even a millimeter or two, adjust and print again.

Many pharmacies and photo shops also print passport photos and are familiar with local rules, which can be worth it if you're unsure.

## Wrapping up

A passport photo passes when it matches the official rules exactly: the right size, the right head proportion, a plain light background, even lighting and a neutral expression. Take the photo against a real plain wall with someone else holding the camera, crop and resize carefully, print at 100% and measure the result. Most of all, read your government's current official requirements first. Applications can be rejected or delayed over small details, and those rules always take priority over any general guide, including this one.`,
  faq: [
    {
      q: "Is 35 × 45 mm the same as the US passport photo size?",
      a: "No. Many countries use 35 × 45 mm, but the United States uses a square 2 × 2 in (51 × 51 mm) photo. Always check the exact size for the document and country you're applying to.",
    },
    {
      q: "How many pixels is a 35 × 45 mm photo?",
      a: "At 300 DPI, 35 × 45 mm is 413 × 531 pixels, which is what Snapdeft's passport preset produces. Online applications may ask for different pixel dimensions, so check the official upload requirements.",
    },
    {
      q: "Can I wear glasses in my passport photo?",
      a: "Many countries, including the US and the UK at the time of writing, ask you to remove glasses except for medical reasons. Rules vary, so check your government's official guidance.",
    },
  ],
};
