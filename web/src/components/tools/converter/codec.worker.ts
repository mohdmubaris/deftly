/// <reference lib="webworker" />
/** Off-main-thread encoders for the image converter. Everything stays in this browser tab. */
import { runCodec, type CodecRequest } from "./codec-core";

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (e: MessageEvent<{ id: number; req: CodecRequest }>) => {
  const { id, req } = e.data;
  try {
    const result = await runCodec(req);
    if (typeof result === "string") ctx.postMessage({ id, ok: true, result });
    else ctx.postMessage({ id, ok: true, result }, [result]);
  } catch (err) {
    ctx.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
