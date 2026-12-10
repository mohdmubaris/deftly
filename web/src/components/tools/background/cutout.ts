"use client";
import type { Bitmap } from "./canvas";
import { makeCanvas } from "./canvas";
import { pixelsOf, type Matte } from "./engines";
import type { Size } from "./geometry";
import { adjustMatte, applyEdits, composeCutout, decontaminationRadius, estimateFB, resizeBilinear, type EdgeSettings } from "./matte";

const adjCache = new WeakMap<Matte, { key: string; alpha: Float32Array }>();

/** The matte with the edge settings applied (cached per matte + settings), before brush edits. */
export function adjustedAlpha(matte: Matte, edges: EdgeSettings): Float32Array {
  const key = `${edges.feather}|${edges.shift}|${edges.smooth}`;
  const hit = adjCache.get(matte);
  if (hit && hit.key === key) return hit.alpha;
  const base = new Float32Array(matte.alpha.length);
  for (let i = 0; i < base.length; i++) base[i] = matte.alpha[i] / 255;
  const alpha = adjustMatte(base, matte.w, matte.h, edges);
  adjCache.set(matte, { key, alpha });
  return alpha;
}

/**
 * The subject as a transparent canvas at `target` size (the photo's aspect ratio):
 * edge settings → brush edits → upscale → colour decontamination against the original.
 */
export function buildCutout(original: Bitmap, matte: Matte, edges: EdgeSettings, edit: Int8Array | null, target: Size, decontaminate = true): HTMLCanvasElement {
  const alphaM = applyEdits(adjustedAlpha(matte, edges), edit);
  const estSize = Math.max(target.w, target.h) <= Math.max(matte.w, matte.h) ? target : { w: matte.w, h: matte.h };
  const alphaE = resizeBilinear(alphaM, matte.w, matte.h, estSize.w, estSize.h);
  const rgbaE = pixelsOf(original, estSize);
  const est = decontaminate ? estimateFB(rgbaE, alphaE, estSize.w, estSize.h, decontaminationRadius(estSize.w, estSize.h)) : null;
  const same = estSize.w === target.w && estSize.h === target.h;
  const alphaT = same ? alphaE : resizeBilinear(alphaM, matte.w, matte.h, target.w, target.h);
  const rgbaT = same ? rgbaE : pixelsOf(original, target);
  const out = composeCutout(rgbaT, alphaT, target.w, target.h, est);
  const c = makeCanvas(target.w, target.h);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't create an image canvas.");
  ctx.putImageData(new ImageData(out, target.w, target.h), 0, 0);
  return c;
}

/** A flat (finished) cut-out image drawn at `target` size. */
export function flatCutout(img: Bitmap, target: Size): HTMLCanvasElement {
  const c = makeCanvas(target.w, target.h);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't create an image canvas.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, target.w, target.h);
  return c;
}
