"use client";
import { Action, api } from "./client";
import { useState } from "react";
import { Copy, Check, Link2, Lock } from "lucide-react";

export type ReviewLink = {
  id: string;
  label: string;
  expiresAt: string;
  tokenPreview: string;
  revokedAt: string | null;
  downloadsLocked: boolean;
  passphraseProtected?: boolean;
  firstAccessedAt?: string | null;
  lastAccessedAt?: string | null;
  url?: string | null;
};

export function LinkManager({
  path,
  links,
  reload,
  canPassphrase = true,
}: {
  path: string;
  links: ReviewLink[];
  reload: () => Promise<void>;
  canPassphrase?: boolean;
}) {
  const [issued, setIssued] = useState<{ id: string; url: string }>();
  const [copyFailed, setCopyFailed] = useState(false);
  const [copiedId, setCopiedId] = useState<string>("");
  const [now] = useState(() => Date.now());
  const endpoint = path + "/review-links";

  const activeLinks = links.filter(
    (l) => !l.revokedAt && new Date(l.expiresAt).getTime() > now,
  );
  const primaryActive = activeLinks[0];
  const primaryUrl =
    (issued && primaryActive?.id === issued.id ? issued.url : null) ??
    primaryActive?.url ??
    null;

  async function copyUrl(id: string, url: string) {
    try {
      setCopyFailed(false);
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 2500);
    } catch {
      setCopyFailed(true);
      setCopiedId("");
    }
  }

  return (
    <section className="sheet" aria-label="Client review link">
      <div className="bar mb-3!">
        <div>
          <h2 className="m-0! flex items-center gap-2">
            <Link2 size={18} />
            Share with client
          </h2>
          <p className="text-sm mt-1">
            One no-login link opens the complete ordered set for review and
            approval.
          </p>
        </div>
        {primaryActive && primaryUrl && (
          <button
            type="button"
            className="btn"
            onClick={() => void copyUrl(primaryActive.id, primaryUrl)}
          >
            {copiedId === primaryActive.id ? (
              <Check size={16} />
            ) : (
              <Copy size={16} />
            )}
            {copiedId === primaryActive.id
              ? "Copied review link"
              : "Copy review link"}
          </button>
        )}
      </div>

      {copyFailed && (
        <p role="alert">Copy the review URL from the field below.</p>
      )}
      {primaryActive && primaryUrl && (
        <div className="mb-4 rounded-xl border border-line bg-paper/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs font-semibold text-muted">
            <span>
              Active link · {primaryActive.label} (…{primaryActive.tokenPreview}
              )
            </span>
            <span>
              {primaryActive.firstAccessedAt
                ? `Opened by client ${new Date(primaryActive.firstAccessedAt).toLocaleString()}`
                : "Created · Not opened by client yet"}
            </span>
          </div>
          <label>
            Copy this link to share with your client
            <input
              value={primaryUrl}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
      )}

      {!primaryActive && (
        <Action
          label="Create review link"
          submit={async (v) => {
            const result = await api<{ id: string; url: string }>(endpoint, {
              ...v,
              expiresInDays: Number(v.expiresInDays),
            });
            setIssued(result);
            setCopiedId("");
            await reload();
          }}
        >
          <div className="flex flex-wrap gap-3">
            <label className="flex-1 min-w-44">
              Link name
              <input
                name="label"
                defaultValue="Client review"
                required
                maxLength={100}
              />
            </label>
            <label className="w-40">
              Days until expiry
              <input
                name="expiresInDays"
                defaultValue={14}
                type="number"
                min={1}
                max={365}
                required
              />
            </label>
            <label className="flex-1 min-w-48">
              Passphrase / PIN ({canPassphrase ? "optional" : "Studio plan"})
              <input
                name="passphrase"
                type="password"
                minLength={4}
                maxLength={72}
                autoComplete="new-password"
                disabled={!canPassphrase}
                placeholder={
                  canPassphrase
                    ? "4+ characters to protect link"
                    : "Upgrade to Studio to add a passphrase"
                }
              />
            </label>
          </div>
        </Action>
      )}

      {links.length > 0 && (
        <details className="mt-3" open={!!primaryActive}>
          <summary>Manage links ({links.length})</summary>
          {primaryActive && (
            <div className="my-3">
              <Action
                label="Create additional link"
                variant="secondary"
                submit={async (v) => {
                  const result = await api<{ id: string; url: string }>(
                    endpoint,
                    {
                      ...v,
                      expiresInDays: Number(v.expiresInDays),
                    },
                  );
                  setIssued(result);
                  setCopiedId("");
                  await reload();
                }}
              >
                <div className="flex flex-wrap gap-3">
                  <label className="flex-1 min-w-44">
                    Link name
                    <input
                      name="label"
                      defaultValue="Client review"
                      required
                      maxLength={100}
                    />
                  </label>
                  <label className="w-40">
                    Days until expiry
                    <input
                      name="expiresInDays"
                      defaultValue={14}
                      type="number"
                      min={1}
                      max={365}
                      required
                    />
                  </label>
                </div>
              </Action>
            </div>
          )}
          {links.map((l) => {
            const linkUrl =
              (issued && issued.id === l.id ? issued.url : null) ??
              l.url ??
              null;
            return (
              <div className="row" key={l.id}>
                <div>
                  <strong className="inline-flex items-center gap-2 flex-wrap">
                    {l.label} · …{l.tokenPreview}
                    {l.passphraseProtected && (
                      <span className="pill">
                        <Lock size={11} /> Passphrase protected
                      </span>
                    )}
                  </strong>
                  <p className="text-sm">
                    {l.revokedAt
                      ? "Revoked"
                      : `Expires ${new Date(l.expiresAt).toLocaleDateString()}`}{" "}
                    ·{" "}
                    {l.firstAccessedAt
                      ? `Opened ${new Date(l.firstAccessedAt).toLocaleString()}`
                      : "Not opened yet"}
                  </p>
                </div>
                {!l.revokedAt && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {linkUrl && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void copyUrl(l.id, linkUrl)}
                      >
                        {copiedId === l.id ? "Copied" : "Copy link"}
                      </button>
                    )}
                    <Action
                      label={
                        l.downloadsLocked
                          ? "Remove download lock"
                          : "Lock downloads"
                      }
                      variant="secondary"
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
                      variant="danger"
                      submit={async () => {
                        if (confirm("Revoke this review link?")) {
                          await api(
                            endpoint + "/" + l.id,
                            { revoked: true },
                            "PATCH",
                          );
                          if (issued?.id === l.id) setIssued(undefined);
                          await reload();
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </details>
      )}
    </section>
  );
}
