import { post as avifExplained } from "./avif-explained";
import { post as bestImageFormatForWebsites } from "./best-image-format-for-websites";
import { post as compressPdfForEmail } from "./compress-pdf-for-email";
import { post as dailyToDoListHabit } from "./daily-to-do-list-habit";
import { post as eanVsUpcBarcodeTypes } from "./ean-vs-upc-barcode-types";
import { post as heicVsJpgExplained } from "./heic-vs-jpg-explained";
import { post as howToESignAPdfSafely } from "./how-to-e-sign-a-pdf-safely";
import { post as howToScanReceipts } from "./how-to-scan-receipts";
import { post as keepYourFilesPrivateOnDeviceProcessing } from "./keep-your-files-private-on-device-processing";
import { post as meetingMinutesTemplate } from "./meeting-minutes-template";
import { post as meetingNotesWorkflowWithAi } from "./meeting-notes-workflow-with-ai";
import { post as mp4VsMovVsWebm } from "./mp4-vs-mov-vs-webm";
import { post as openHeicFilesOnWindows } from "./open-heic-files-on-windows";
import { post as passportPhotoRequirementsByCountry } from "./passport-photo-requirements-by-country";
import { post as passportPhotoSizeGuide } from "./passport-photo-size-guide";
import { post as pdfCompressionExplained } from "./pdf-compression-explained";
import { post as photoMetadataExplained } from "./photo-metadata-explained";
import { post as productPhotoBackgroundRemovalTips } from "./product-photo-background-removal-tips";
import { post as qrCodeTipsForSmallBusinesses } from "./qr-code-tips-for-small-businesses";
import { post as qrCodesForRestaurants } from "./qr-codes-for-restaurants";
import { post as reduceImageSizeForWebsites } from "./reduce-image-size-for-websites";
import { post as removeBackgroundForAmazonShopifyListings } from "./remove-background-for-amazon-shopify-listings";
import { post as scanMultiplePagesIntoOnePdf } from "./scan-multiple-pages-into-one-pdf";
import { post as sendLargeVideosOnWhatsapp } from "./send-large-videos-on-whatsapp";
import { post as signAPdfOnIphoneAndAndroid } from "./sign-a-pdf-on-iphone-and-android";
import { post as svgVsPng } from "./svg-vs-png";
import { post as transcribeVoiceMemos } from "./transcribe-voice-memos";
import { post as voiceNotesToToDoLists } from "./voice-notes-to-to-do-lists";
import { post as webpToJpgGuide } from "./webp-to-jpg-guide";
import { post as wifiQrCodeGuide } from "./wifi-qr-code-guide";
import type { BlogPost } from "./types";

/** Every post, newest first. Add a post: create the file, import it here, add its cover line in cover-lines.ts. */
export const POSTS: BlogPost[] = [
  avifExplained,
  bestImageFormatForWebsites,
  compressPdfForEmail,
  dailyToDoListHabit,
  eanVsUpcBarcodeTypes,
  heicVsJpgExplained,
  howToESignAPdfSafely,
  howToScanReceipts,
  keepYourFilesPrivateOnDeviceProcessing,
  meetingMinutesTemplate,
  meetingNotesWorkflowWithAi,
  mp4VsMovVsWebm,
  openHeicFilesOnWindows,
  passportPhotoRequirementsByCountry,
  passportPhotoSizeGuide,
  pdfCompressionExplained,
  photoMetadataExplained,
  productPhotoBackgroundRemovalTips,
  qrCodeTipsForSmallBusinesses,
  qrCodesForRestaurants,
  reduceImageSizeForWebsites,
  removeBackgroundForAmazonShopifyListings,
  scanMultiplePagesIntoOnePdf,
  sendLargeVideosOnWhatsapp,
  signAPdfOnIphoneAndAndroid,
  svgVsPng,
  transcribeVoiceMemos,
  voiceNotesToToDoLists,
  webpToJpgGuide,
  wifiQrCodeGuide,
].sort((a, b) => b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));

export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug);

export const readingMinutes = (p: BlogPost) => Math.max(1, Math.round(p.body.split(/\s+/).length / 220));

/** Same category first, then posts about the same tools. */
export function relatedPosts(p: BlogPost, n = 3): BlogPost[] {
  const score = (o: BlogPost) => (o.category === p.category ? 2 : 0) + o.tools.filter((t) => p.tools.includes(t)).length + o.tags.filter((t) => p.tags.includes(t)).length;
  return POSTS.filter((o) => o.slug !== p.slug)
    .map((o) => ({ o, s: score(o) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.o);
}

export const postsForTool = (toolSlug: string, n = 4) => POSTS.filter((p) => p.tools.includes(toolSlug)).slice(0, n);
