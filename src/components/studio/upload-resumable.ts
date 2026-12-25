import { UPLOAD_CHUNK_BYTES } from "@/adapters/storage";
import { validateFile } from "@/domain/validation/asset";

class UploadError extends Error {
  readonly upgrade: boolean;
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.upgrade = ["PLAN_LIMIT", "BILLING_LOCKED"].includes(code);
    if (["PENDING", "PREVIEW_FAILED"].includes(code)) this.name = "Stored";
  }
}

function send<T>(
  method: "POST" | "PATCH" | "PUT",
  url: string,
  data: object | Blob,
  onProgress?: (loaded: number) => void,
) {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    const binary = data instanceof Blob;
    xhr.setRequestHeader("Content-Type", binary ? "application/octet-stream" : "application/json");
    xhr.timeout = binary ? 120_000 : 360_000;
    if (onProgress) xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response as T);
        return;
      }
      const error = xhr.response?.error;
      reject(new UploadError(xhr.status, error?.code ?? "", error?.message ?? "Upload failed. Try again."));
    };
    xhr.onerror = xhr.ontimeout = () => {
      reject(new UploadError(0, "", "Upload interrupted. Retry to resume."));
    };
    xhr.responseType = "json";
    xhr.send(binary ? data : JSON.stringify(data));
  });
}

async function retry<T>(operation: () => Promise<T>) {
  for (const delay of [0, 400, 1000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      return await operation();
    } catch (error) {
      if (delay === 1000 || !(error instanceof UploadError) ||
        (error.status && error.status < 500)) throw error;
    }
  }
  throw new Error("Upload interrupted. Retry to resume.");
}

export async function uploadResumable<T>(
  url: string,
  { file, localId }: { file: File; localId: string },
  assetId: string | undefined,
  progress: (percent: number, phase: "uploading" | "processing") => void,
): Promise<T> {
  validateFile(file, true);
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const storageKey = `proof-upload:${url}:${assetId ?? ""}:${encodeURIComponent(file.name)}:${sha256}`;
  let uploadId = localId;
  try {
    uploadId = sessionStorage.getItem(storageKey) ?? localId;
    sessionStorage.setItem(storageKey, uploadId);
  } catch {
    // In-memory retry still works when session storage is unavailable.
  }
  const forget = () => {
    try { sessionStorage.removeItem(storageKey); } catch { /* Browser storage may be disabled. */ }
  };
  try {
    const session = await retry(() => send<{ offset: number; published?: T }>("POST", url, {
      uploadId, assetId, name: file.name, type: file.type, size: file.size, sha256,
    }));
    if (session.published) {
      forget();
      return session.published;
    }
    let offset = session.offset;
    while (offset < file.size) {
      const start = offset;
      const chunk = file.slice(start, start + UPLOAD_CHUNK_BYTES);
      const written = await retry(() => send<{ offset: number }>(
        "PATCH", url + "?id=" + uploadId + "&offset=" + start, chunk,
        (loaded) => progress(Math.min(99, Math.round(100 * (start + loaded) / file.size)), "uploading"),
      ));
      if (written.offset <= start || written.offset > file.size)
        throw new Error("Upload could not resume. Try again.");
      offset = written.offset;
    }
    progress(100, "processing");
    const published = await retry(() => send<T>("PUT", url, { uploadId }));
    forget();
    return published;
  } catch (error) {
    if (error instanceof UploadError && (error.name === "Stored" || [400, 404, 409, 413].includes(error.status)))
      forget();
    throw error;
  }
}
