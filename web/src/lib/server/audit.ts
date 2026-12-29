import "server-only";
import { getStore } from "./store";

export async function audit(actor: string, action: string, target?: string, details?: Record<string, unknown>) {
  try {
    await getStore().addAudit({ at: new Date().toISOString(), actor, action, target, details });
  } catch (e) {
    console.error("[snapdeft] audit write failed", e);
  }
}
