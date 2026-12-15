"use client";
import { Action, api } from "./client";
import { useState } from "react";
export type ReviewLink = {
  id: string;
  label: string;
  expiresAt: string;
  tokenPreview: string;
  revokedAt: string | null;
  downloadsLocked: boolean;
};
export function LinkManager({
  path,
  links,
  reload,
}: {
  path: string;
  links: ReviewLink[];
  reload: () => Promise<void>;
}) {
  const [issued, set] = useState<{ id: string; url: string }>();
  const [copied, mark] = useState(false);
  const endpoint = path + "/review-links";
  return (
    <details className="sheet">
      <summary>Share with client · Manage links</summary>
      <Action
        label="Create review link"
        submit={async (v) => {
          const result = await api<{ id: string; url: string }>(endpoint, {
            ...v,
            expiresInDays: Number(v.expiresInDays),
          });
          set(result);
          mark(false);
          await reload();
        }}
      >
        <div className="flex flex-wrap gap-3">
          <label className="flex-1">
            Link name
            <input
              name="label"
              defaultValue="Client review"
              required
              maxLength={100}
            />
          </label>
          <label>
            Days until expiry
            <input
              name="expiresInDays"
              defaultValue={7}
              type="number"
              min={1}
              max={365}
              required
            />
          </label>
        </div>
      </Action>
      {issued && (
        <div className="my-4">
          <label>
            Copy this link now. It’s only shown once.
            <input
              value={issued.url}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(issued.url);
                mark(true);
              } catch {
                mark(false);
              }
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      )}
      {links.map((l) => (
        <div className="row" key={l.id}>
          <div>
            {l.label} · …{l.tokenPreview}
            <p>
              {l.revokedAt
                ? "Revoked"
                : "Expires " + new Date(l.expiresAt).toLocaleString()}
            </p>
          </div>
          {!l.revokedAt && (
            <>
              <Action
                label={
                  l.downloadsLocked ? "Remove download lock" : "Lock downloads"
                }
                submit={async () => {
                  await api(
                    endpoint + "/" + l.id,
                    { downloadsLocked: !l.downloadsLocked },
                    "PATCH",
                  );
                  await reload();
                }}
              />
              <Action
                label="Revoke"
                submit={async () => {
                  if (confirm("Revoke this review link?")) {
                    await api(
                      endpoint + "/" + l.id,
                      { revoked: true },
                      "PATCH",
                    );
                    if (issued?.id === l.id) set(undefined);
                    await reload();
                  }
                }}
              />
            </>
          )}
        </div>
      ))}
    </details>
  );
}
