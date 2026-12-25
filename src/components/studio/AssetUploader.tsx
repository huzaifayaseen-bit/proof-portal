"use client";
import { UpgradePrompt } from "./UpgradePrompt";
import { useRef, useState } from "react";
import { UploadCloud, RotateCw, CheckCircle2, AlertCircle } from "lucide-react";
import { uploadResumable } from "./upload-resumable";

type UploadItem = {
  localId: string;
  file: File;
  status: "queued" | "uploading" | "processing" | "done" | "failed";
  progress: number;
  error?: string;
  upgrade?: boolean;
};

type UploadResponse = {
  id: string;
  assetId: string;
  versionNumber: number;
};

function uploadForm(item: UploadItem, assetId?: string) {
  const data = new FormData();
  data.set("file", item.file);
  data.set("uploadId", item.localId);
  if (assetId) data.set("assetId", assetId);
  return data;
}

function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (percent: number, phase: "uploading" | "processing") => void,
) {
  return new Promise<UploadResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
      onProgress(pct, pct >= 99 ? "processing" : "uploading");
    };
    xhr.upload.onload = () => {
      onProgress(100, "processing");
    };
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as UploadResponse);
      } else {
        const errObj = (data as { error?: { message?: string; code?: string } })
          ?.error;
        const err = new Error(
          errObj?.message ?? "Upload failed. Please try again.",
        ) as Error & { upgrade?: boolean };
        err.upgrade = ["PLAN_LIMIT", "BILLING_LOCKED"].includes(
          errObj?.code ?? "",
        );
        if (["PENDING", "PREVIEW_FAILED"].includes(errObj?.code ?? ""))
          err.name = "Stored";
        reject(err);
      }
    };
    xhr.onerror = () => {
      reject(new Error("Network interruption during upload. Retry this file."));
    };
    xhr.send(formData);
  });
}

export function AssetUploader({
  projectId,
  videoSeconds,
  cloudUploads = false,
  reload,
  mediaType,
  assetId,
  buttonLabel,
  compact = false,
  onPublish,
  onBatch,
}: {
  projectId: string;
  videoSeconds: number;
  cloudUploads?: boolean;
  mediaType?: "video" | "image" | "pdf";
  reload: () => Promise<void>;
  assetId?: string | undefined;
  buttonLabel?: string;
  compact?: boolean;
  onBatch?: (state: "busy" | "failed" | "done", count: number) => void;
  onPublish: (versionId: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const running = useRef(false);
  const [queue, setQueue] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  async function processItems(
    itemsToUpload: UploadItem[],
    batch = itemsToUpload,
  ) {
    if (running.current) return;
    running.current = true;
    onBatch?.("busy", itemsToUpload.length);
    let failed = batch.some(
      (item) => item.status === "failed" && !itemsToUpload.includes(item),
    );
    setBusy(true);
    let lastPublishedVersionId: string | null = null;
    try {
      for (const item of itemsToUpload) {
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? { ...q, status: "uploading", progress: 0 }
              : q,
          ),
        );
        try {
          const url = `/api/projects/${projectId}/assets`;
          function progress(pct: number, phase: "uploading" | "processing") {
              setQueue((prev) =>
                prev.map((q) =>
                  q.localId === item.localId
                    ? { ...q, status: phase, progress: pct }
                    : q,
                ),
              );
          }
          const result = cloudUploads
            ? await uploadResumable<UploadResponse>(url + "/uploads", item, assetId, progress)
            : await uploadWithProgress(url, uploadForm(item, assetId), progress);
          lastPublishedVersionId = result.id;
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId
                ? { ...q, status: "done", progress: 100 }
                : q,
            ),
          );
        } catch (err) {
          if (err instanceof Error && err.name === "Stored") {
            setQueue((prev) => prev.filter((q) => q.localId !== item.localId));
            await reload();
            failed = true;
            continue;
          }
          failed = true;
          void reload();
          const e = err as Error & { upgrade?: boolean };
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId
                ? {
                    ...q,
                    status: "failed",
                    error: e.message || "Upload failed. Try again.",
                    upgrade: Boolean(e.upgrade),
                  }
                : q,
            ),
          );
        }
      }
      if (lastPublishedVersionId) {
        onPublish(lastPublishedVersionId);
      }
    } finally {
      if (!failed) setQueue([]);
      onBatch?.(failed ? "failed" : "done", batch.length);
      running.current = false;
      setBusy(false);
    }
  }

  function enqueueFiles(files: FileList | File[]) {
    const selected = Array.from(files);
    if (!selected.length || running.current) return;
    const batch = assetId ? selected.slice(0, 1) : selected;
    const items: UploadItem[] = batch.map((file) => ({
      localId: crypto.randomUUID(),
      file,
      status: "queued",
      progress: 0,
    }));
    setQueue(items);
    if (input.current) input.current.value = "";
    void processItems(items);
  }

  function retryFailed(singleId?: string) {
    if (running.current) return;
    const toRetry = queue.filter(
      (q) => q.status === "failed" && (!singleId || q.localId === singleId),
    );
    if (!toRetry.length) return;
    void processItems(toRetry, queue);
  }

  const failedItems = queue.filter((q) => q.status === "failed");
  const doneCount = queue.filter((q) => q.status === "done").length;

  return (
    <div className={compact ? "version-upload" : "flex-1 min-w-52"}>
      <input
        ref={input}
        aria-label={assetId ? "Choose new version" : "Choose pages"}
        type="file"
        hidden
        multiple={!assetId}
        accept={
          mediaType === "image"
            ? ".jpg,.jpeg,.webp,.png"
            : mediaType === "video"
              ? ".mp4"
              : mediaType === "pdf"
                ? ".pdf"
                : ".jpg,.jpeg,.webp,.png,.mp4,.pdf"
        }
        onChange={(e) => {
          if (e.target.files?.length) enqueueFiles(e.target.files);
        }}
      />
      <div className={compact ? "sr-only" : "upload-limits"}>
        {(!mediaType || mediaType === "image") && "PNG, JPEG, WebP up to 25 MB"}
        {!mediaType && " · "}
        {(!mediaType || mediaType === "pdf") && "PDF up to 50 MB (50 pages)"}
        {!mediaType && " · "}
        {(!mediaType || mediaType === "video") && (
          <>H.264 MP4 up to {cloudUploads ? 50 : 250} MB · {videoSeconds}s · 8.3 MP</>
        )}
      </div>
      <button
        type="button"
        className={
          compact
            ? "btn-secondary w-full"
            : "upload-drop"
        }
        data-drag-over={dragOver || undefined}
        disabled={busy}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer.types.includes("Files")) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) enqueueFiles(e.dataTransfer.files);
        }}
        onClick={() => input.current?.click()}
      >
        <UploadCloud size={compact ? 16 : 20} />
        {busy
          ? "Uploading & watermarking…"
          : (buttonLabel ??
            (assetId
              ? "Upload next version"
              : "Drop or select pages / assets"))}
      </button>

      {queue.length > 0 && (!compact || busy || failedItems.length > 0) && (
        <div
          className="mt-3 rounded-xl border border-line bg-paper/50 p-3 space-y-2"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
            <span>
              {doneCount} of {queue.length} uploaded
              {failedItems.length > 0 ? ` · ${failedItems.length} failed` : ""}
            </span>
            <div className="flex items-center gap-2">
              {failedItems.length > 0 && !busy && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => retryFailed()}
                >
                  <RotateCw size={13} />
                  Retry failed
                </button>
              )}
              {!busy && failedItems.length === 0 && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setQueue([])}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {queue.map((item) => (
            <div
              key={item.localId}
              className="rounded-lg bg-white border border-line px-3 py-2 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold truncate" title={item.file.name}>
                  {item.file.name}
                </span>
                {item.status === "done" && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 shrink-0">
                    <CheckCircle2 size={14} />
                    Uploaded
                  </span>
                )}
                {item.status === "failed" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                      <AlertCircle size={14} />
                      Failed
                    </span>
                    {!busy && (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => retryFailed(item.localId)}
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
                {(item.status === "uploading" ||
                  item.status === "processing" ||
                  item.status === "queued") && (
                  <span className="text-xs font-semibold text-action shrink-0">
                    {item.status === "queued"
                      ? "Queued"
                      : item.status === "processing"
                        ? "Processing preview…"
                        : `${item.progress}%`}
                  </span>
                )}
              </div>
              {(item.status === "uploading" ||
                item.status === "processing") && (
                <progress
                  className="w-full h-1.5 mt-1.5 accent-action"
                  aria-label={"Upload progress for " + item.file.name}
                  max={100}
                  value={item.progress}
                />
              )}
              {item.status === "failed" && item.error && (
                <p role="alert" className="text-xs mt-1">
                  {item.error}
                  {item.upgrade && <UpgradePrompt />}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
