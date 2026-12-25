"use client";
import Link from "next/link";
import { useState } from "react";
import type { WatermarkLibrary } from "@/domain/validation/watermark";
import { api, Action } from "./client";
export type Pending = {
  id: string;
  fileName: string;
  versionNumber: number;
  error: string | null;
};
export function Recovery({
  items,
  path,
  reload,
  published,
}: {
  items: Pending[];
  path: string;
  reload: () => Promise<void>;
  published: (id: string) => void;
}) {
  return items.map((v) => (
    <div key={v.id} className="sheet bar">
      <div className="min-w-0">
        <strong>
          {v.fileName} · v{v.versionNumber}
        </strong>
        <p>{v.error ?? "Processing preview…"}</p>
      </div>
      {v.error && (
        <div className="flex gap-2 flex-wrap">
          <Action
            label="Retry preview"
            submit={async () => {
              const form = new FormData();
              form.set("retry", v.id);
              try {
                const result = await api<{ id: string }>(
                  path + "/assets",
                  form,
                );
                published(result.id);
              } finally {
                await reload();
              }
            }}
          />
          <Action
            label="Discard failed upload"
            variant="secondary"
            submit={async () => {
              if (
                window.confirm(
                  "Remove this unpublished version and its stored original?",
                )
              ) {
                await api(
                  path + "/assets?discard=" + v.id,
                  undefined,
                  "DELETE",
                );
                await reload();
              }
            }}
          />
        </div>
      )}
    </div>
  ));
}
export function ProjectMarks({
  library,
  projectId,
  current,
  label,
  reload,
}: {
  library: WatermarkLibrary;
  projectId: string;
  current: string | null;
  label: string | null;
  reload: () => Promise<void>;
}) {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const fallback =
    library.presets.find((p) => p.id === library.defaultId)?.name ??
    (library.enabled ? label : null) ??
    library.label;
  return (
    <div className="project-mark">
      <label>
        Project watermark
        <select
          disabled={busy || !library.canManage || !library.enabled}
          value={library.enabled ? (current ?? "") : ""}
          onChange={async (e) => {
            const presetId = e.target.value || null;
            wait(true);
            fail("");
            try {
              await api(
                "workspace/watermarks",
                { projectId, presetId },
                "PATCH",
              );
              await reload();
            } catch (e) {
              fail((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <option value="">Default · {fallback}</option>
          {library.presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <small>
        {busy ? "Saving…" : "For new uploads and versions. "}
        {library.canManage && (
          <Link href="/settings/watermarks">Manage presets</Link>
        )}
      </small>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
