import { z } from "zod";
import { settingsSchema } from "./config-schema";

export const pdfChatSchema = z
  .object({
    documentName: z.string().max(200).optional().default("document.pdf"),
    documentText: z.string().min(1, "The PDF has no readable text").max(2_000_000),
    messages: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
      .min(1)
      .max(20),
  })
  .refine((v) => v.messages[v.messages.length - 1].role === "user", { message: "The last message must be from the user", path: ["messages"] })
  .refine((v) => v.messages[0].role === "user", { message: "The first message must be from the user", path: ["messages"] });

export const ocrSchema = z.object({
  image: z.string().min(16).max(7_200_000, "Image is too large (max 5 MB)"),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  languages: z.array(z.string().regex(/^[a-z]{2,3}$/)).min(1).max(4).optional().default(["ar", "en"]),
});

export const formFillSchema = z.object({
  fields: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        label: z.string().max(300).optional(),
        type: z.enum(["text", "checkbox", "dropdown", "radio", "date"]),
        options: z.array(z.string().max(200)).max(100).optional(),
      }),
    )
    .min(1)
    .max(200),
  profile: z.record(z.string().max(60), z.string().max(500)).refine((p) => Object.keys(p).length <= 60, "Too many profile fields"),
});

export const summarizeSchema = z.object({
  transcript: z.string().min(1).max(200_000),
  kind: z.enum(["meeting", "lecture", "note"]).optional().default("meeting"),
  segments: z.array(z.object({ speaker: z.string().nullable(), start: z.number(), end: z.number(), text: z.string() })).max(20_000).optional(),
});

export const generateBackgroundSchema = z.object({
  prompt: z.string().max(500).optional().default(""),
  style: z.enum(["studio", "nature", "luxury", "minimal", "festive"]).optional().default("studio"),
  size: z.enum(["1024x1024", "1024x1536", "1536x1024"]).optional().default("1024x1024"),
});

export const deviceSchema = z.object({
  token: z.string().min(20).max(4096),
  platform: z.enum(["ios", "android", "web"]),
  locale: z.string().max(20).optional(),
  appVersion: z.string().max(20).optional(),
});

export const deviceDeleteSchema = z.object({ token: z.string().min(20).max(4096) });

export const barcodeQuerySchema = z.object({ code: z.string().regex(/^\d{8,14}$/, "Barcode must be 8–14 digits") });

// ───────── Admin ─────────
export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const addAdminSchema = z.object({ email: emailSchema });

export const integrationIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{1,40}$/, "Use lowercase letters, numbers, - or _");

export const saveIntegrationSchema = z.object({
  id: integrationIdSchema,
  label: z.string().trim().min(2).max(60).optional(),
  secret: z.string().trim().min(8, "That key looks too short").max(4000).optional(),
  enabled: z.boolean().optional().default(true),
  notes: z.string().max(500).optional(),
});

export const userActionSchema = z.object({ uid: z.string().min(1).max(128), disabled: z.boolean() });

/** Editing or taking back a message that was already sent. */
export const notificationPatchSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  title: z.string().trim().min(1).max(80).optional(),
  body: z.string().trim().min(1).max(240).optional(),
  deeplink: z.lazy(() => notificationSchema.shape.deeplink),
  revoked: z.boolean().optional(),
});

export const notificationSchema = z.object({
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(240),
  audience: z.enum(["all", "ios", "android"]),
  deeplink: z
    .string()
    .trim()
    .regex(/^(snapdeft:\/\/[a-z0-9/_-]*|https:\/\/\S+)$/i, "Use a snapdeft:// link or an https:// URL")
    .max(300)
    .nullable()
    .optional(),
});

export const settingsUpdateSchema = settingsSchema;
