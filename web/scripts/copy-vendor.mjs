// Copies browser workers/wasm that must be served from our own origin into public/vendor.
import { cpSync, existsSync, mkdirSync } from "node:fs";
const out = "public/vendor";
mkdirSync(out, { recursive: true });
const copies = [
  ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `${out}/pdf.worker.min.mjs`],
  ["node_modules/@mediapipe/tasks-vision/wasm", `${out}/mediapipe-wasm`],
  // Image converter: AVIF / WebP wasm encoders (loaded via locateFile → /vendor/jsquash/*).
  ["node_modules/@jsquash/avif/codec/enc", `${out}/jsquash`],
  ["node_modules/@jsquash/webp/codec/enc", `${out}/jsquash`],
  // Text recognition: worker and the LSTM engine builds it picks from.
  ["node_modules/tesseract.js/dist/worker.min.js", `${out}/tesseract/worker.min.js`],
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((f) => [`node_modules/tesseract.js-core/tesseract-core-${f}.wasm.js`, `${out}/tesseract/tesseract-core-${f}.wasm.js`]),
  // Background remover: ONNX Runtime, loaded by matte.worker.ts from /vendor/ort/*.
  ...["ort-wasm-simd-threaded", "ort-wasm-simd-threaded.asyncify"].flatMap((f) => ["mjs", "wasm"].map((e) => [`node_modules/onnxruntime-web/dist/${f}.${e}`, `${out}/ort/${f}.${e}`])),
];
for (const [from, to] of copies) {
  if (existsSync(from)) cpSync(from, to, { recursive: true });
  else console.warn(`[copy-vendor] missing ${from}`);
}
console.log("[copy-vendor] done");
