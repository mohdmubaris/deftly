"use client";
import type { CodecRequest, CodecResult } from "./codec-core";

/** Runs encoders in a Web Worker (keeps the page smooth); falls back to the main thread if workers fail. */

let worker: Worker | null = null;
let broken = false;
let seq = 0;
const pending = new Map<number, { resolve: (v: CodecResult) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (broken || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./codec.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: CodecResult; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.result!);
      else p.reject(new Error(e.data.error || "Encoding failed."));
    };
    worker.onerror = () => {
      broken = true;
      worker?.terminate();
      worker = null;
      for (const [id, p] of pending) {
        pending.delete(id);
        p.reject(new Error("worker-crashed"));
      }
    };
    return worker;
  } catch {
    broken = true;
    return null;
  }
}

async function onMainThread(req: CodecRequest): Promise<CodecResult> {
  const { runCodec } = await import("./codec-core");
  return runCodec(req);
}

/** Encodes in the worker. The pixel buffer is transferred (don't reuse `req.data` afterwards). */
export async function codec(req: CodecRequest): Promise<CodecResult> {
  const w = getWorker();
  if (!w) return onMainThread(req);
  const id = ++seq;
  try {
    return await new Promise<CodecResult>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      w.postMessage({ id, req }, [req.data.buffer]);
    });
  } catch (e) {
    if ((e as Error).message === "worker-crashed") throw new Error("This browser couldn't run the encoder. Try another format.");
    throw e;
  }
}

export function disposeCodec() {
  worker?.terminate();
  worker = null;
}
