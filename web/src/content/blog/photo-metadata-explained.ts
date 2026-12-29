import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "photo-metadata-explained",
  title: "Photo Metadata Explained: What Your Pictures Say About You",
  description:
    "Photos carry hidden EXIF data: where you were, when, and with which phone. See what's stored, which apps keep it, and how to remove it before you share.",
  category: "privacy",
  tags: ["exif", "metadata", "location", "privacy", "photos"],
  published: "2026-12-10",
  emoji: "lock",
  tools: ["image-converter"],
  body: `Every photo your phone takes is really two things: the picture, and a small block of notes about the picture. Those notes are useful when you search your own library. They are less useful when they travel with a photo you send to a stranger, because they can include the exact spot where you were standing.

## What is stored in a photo

The notes are called **metadata**. In photos most of it follows a standard named **EXIF**, which cameras have written for decades. A typical phone photo can contain:

| Field | Example | Who might care |
|---|---|---|
| GPS position | Latitude and longitude, often to within a few meters | Anyone who shouldn't know where you live |
| Date and time | When the shutter was pressed | Someone checking your story or your routine |
| Device | Phone make and model | Mostly harmless, sometimes identifying |
| Camera settings | Aperture, shutter speed, ISO | Photographers |
| Orientation | Which way is up | The app that displays it |
| Editing software | The app that last saved it | People checking whether a photo was edited |

Location is only recorded if the camera app has permission to use it. Many people allow it once, for map albums, and forget about it.

## When it matters

Holiday photos sent to family are not a problem. These situations deserve a second look:

- **Selling something online.** A photo of a bicycle taken in your garage can carry the coordinates of that garage.
- **Photos of children**, especially at home or at school.
- **Sending original files** by email, by cloud link or as a "document" in a chat app.
- **Publishing images on your own website**, where anyone can download the file and read it.

## Which apps remove it for you

Large social networks and most chat apps re-compress pictures sent as normal photos, and the location data is usually dropped along the way. That is a side effect, not a promise, and it can change. Files sent as documents, email attachments and shared folders generally arrive exactly as they left, metadata included.

If it matters, don't rely on the app. Remove the data yourself first.

## How to see what a photo contains

- **iPhone:** open the photo and swipe up, or tap the info button. A map appears if a location is stored.
- **Android:** open the photo in Google Photos and swipe up.
- **Windows:** right-click the file, choose Properties, then Details.
- **Mac:** open it in Preview, then Tools and Show Inspector.

## How to remove it

Snapdeft's [Image Converter](/tools/image-converter) has a setting called "Remove hidden info", and it is on by default. Add your photos, keep the format you already have or pick another, and save. The new files hold the picture without the GPS position, camera details or dates. It happens in your browser, so you are not uploading the photo in order to protect it. There is a step-by-step version in [how to remove location from photos](/how-to/remove-location-from-photos).

You can also stop the problem at the source by turning off location for your camera app. On iPhone that is Settings, Privacy & Security, Location Services, Camera. On most Android phones it is a "Location tags" or "Save location" switch in the camera settings. You lose map albums, and old photos keep what they already have.

## What metadata removal can't do

Stripping EXIF does not change the picture. A street sign, a house number, a school logo or a reflection in a window can say just as much as coordinates. Before posting something sensitive, look at the background as carefully as the subject, and crop if you need to.

Keep your originals too. Dates and places are what make a photo library searchable years later, so clean the copies you share and leave your own files alone. For the wider picture, read [how on-device processing keeps files private](/blog/keep-your-files-private-on-device-processing).`,
  faq: [
    { q: "Do screenshots contain location data?", a: "Screenshots don't normally include GPS coordinates because the camera isn't involved. They can still show private things on screen, and the file may record when it was made." },
    { q: "Does removing metadata lower the image quality?", a: "Removing the data itself doesn't touch the picture. If the photo is saved again as a JPG there is a small amount of new compression, which is hard to see at 85% quality or higher." },
    { q: "Can someone recover the data after I remove it?", a: "Not from the cleaned copy, because the information is no longer in the file. Anyone who already has the original still has everything in it." },
  ],
};
