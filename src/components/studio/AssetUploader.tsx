"use client";
import { UpgradePrompt } from "./UpgradePrompt";
import { useRef, useState } from "react";
import { ApiError, api } from "./client";
import { UploadCloud } from "lucide-react";
export function AssetUploader({
  projectId,
  assetId,
  onPublish,
}: {
  projectId: string;
  assetId?: string | undefined;
  onPublish: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [upgrade, promptUpgrade] = useState(false);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function send(file?: File) {
    if (!file || busy) return;
    wait(true);
    fail("");
    promptUpgrade(false);
    try {
      const data = new FormData();
      data.set("file", file);
      if (assetId) data.set("assetId", assetId);
      const result = await api<{ id: string }>(
        "projects/" + projectId + "/assets",
        data,
      );
      onPublish(result.id);
    } catch (e) {
      promptUpgrade(e instanceof ApiError && e.upgrade);
      fail(e instanceof Error ? e.message : "Upload failed. Try again.");
    } finally {
      wait(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="flex-1 min-w-48">
      <input
        ref={input}
        type="file"
        hidden
        accept=".jpg,.jpeg,.webp,.png,.mov,.mp4,.webm"
        onChange={(e) => void send(e.target.files?.[0])}
      />
      <button
        className="flex items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-action w-full"
        disabled={busy}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void send(e.dataTransfer.files[0]);
        }}
        onClick={() => input.current?.click()}
      >
        <UploadCloud size={20} />
        {busy
          ? "Creating preview…"
          : assetId
            ? "Upload next version"
            : "Drop or select a new asset"}
      </button>
      {error && (
        <p role="alert">
          {error}
          {upgrade && <UpgradePrompt />}
        </p>
      )}
    </div>
  );
}
