import "server-only";
import { ApiError, limitBody } from "./http";

/** Reads one file field from multipart/form-data with a size limit and MIME allow-list. */
export async function readUpload(req: Request, field: string, maxMb: number, allowed: RegExp): Promise<{ file: File; form: FormData }> {
  const tooLarge = `Files can be up to ${maxMb} MB.`;
  const body = limitBody(req, maxMb * 1024 * 1024 + 64 * 1024, tooLarge);
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    throw new ApiError("invalid_request", "Send the file as multipart/form-data.");
  }
  let form: FormData;
  try {
    form = await body.formData();
  } catch (e) {
    const cause = e instanceof ApiError ? e : (e as { cause?: unknown }).cause;
    if (cause instanceof ApiError) throw cause;
    throw new ApiError("invalid_request", "Couldn't read the upload.");
  }
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) throw new ApiError("invalid_request", `Missing "${field}" file.`);
  if (file.size > maxMb * 1024 * 1024) throw new ApiError("payload_too_large", `Files can be up to ${maxMb} MB.`);
  const type = file.type || "application/octet-stream";
  if (!allowed.test(type) && !allowed.test(file.name.toLowerCase())) throw new ApiError("invalid_request", `Unsupported file type (${type}).`);
  return { file, form };
}
