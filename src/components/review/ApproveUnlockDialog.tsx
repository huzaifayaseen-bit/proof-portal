"use client";
import { useRef, useState } from "react";
import { CheckCircle2, Download, ExternalLink, FileCheck, Lock, RefreshCw } from "lucide-react";
import { Action, ApiError, api } from "../studio/client";
import type { Asset } from "../studio/VersionTimeline";

export function ApproveUnlockDialog({
  assets,
  project,
  token,
  name,
  staleNotice,
  justConfirmed = false,
  onConfirmed,
  onAcknowledgeLatest,
  reload,
}: {
  assets: Asset[];
  project: {
    status: string;
    downloadsLocked: boolean;
    downloadOverride?: boolean;
    releaseMode?: "auto" | "manual";
    releasedAt?: string | null;
    paymentRequired?: boolean;
    proofSubmitted?: boolean;
    paymentStatus?: "not_required" | "pending" | "paid";
    paymentUrl?: string | null;
    paymentAmountLabel?: string | null;
    paymentInstructions?: string | null;
  };
  token: string;
  name: string;
  staleNotice?: boolean;
  justConfirmed?: boolean;
  onConfirmed?: () => void;
  onAcknowledgeLatest?: () => void;
  reload: () => Promise<void>;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const screenshot = useRef<HTMLInputElement>(null);
  const [staleServerError, setStaleServerError] = useState(false);

  const waitingPayment = Boolean(
    project.paymentRequired && project.paymentStatus !== "paid",
  );
  const waitingManualRelease = Boolean(
    project.releaseMode === "manual" && !project.releasedAt,
  );
  const leavesDownloadsLocked = Boolean(
    project.downloadOverride || waitingPayment || waitingManualRelease,
  );

  if (project.status === "approved") {
    const approvedAssets = assets.filter((a) => a.approvedVersionId);
    const readyCount = approvedAssets.length;
    const lockedLabel = project.downloadOverride
      ? "Downloads locked"
      : waitingPayment
        ? "Awaiting payment confirmation"
        : waitingManualRelease
          ? "Awaiting studio release"
          : "Downloads locked";

    return (
      <section className="sheet" id="downloads" aria-label="Approved originals">
        <div className="bar mb-2!">
          <div>
            <h2 className="m-0! flex items-center gap-2">
              {project.downloadsLocked ? (
                <Lock size={18} />
              ) : (
                <CheckCircle2 size={18} className="text-green-700" />
              )}
              Approved originals
            </h2>
          </div>
          <span
            className={
              project.downloadsLocked
                ? project.downloadOverride
                  ? "pill pill-locked"
                  : "pill pill-changes_requested"
                : "pill pill-approved"
            }
          >
            {project.downloadsLocked ? lockedLabel : "Ready to download"}
          </span>
        </div>

        {justConfirmed && (
          <p
            role="status"
            className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-900"
          >
            Approval confirmed.{" "}
            {project.downloadsLocked
              ? `${lockedLabel}.`
              : "Originals are unlocked and ready to download."}
          </p>
        )}

        {project.downloadsLocked ? (
          <div className="space-y-3">
            {waitingPayment && project.proofSubmitted && (
              <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-900">
                Screenshot received. The studio will check your payment. No further payment is needed while you wait.
              </p>
            )}
            {waitingPayment && !project.proofSubmitted && !project.downloadOverride && (
              <div className="rounded-xl border border-amber-300 bg-raised p-4 space-y-3">
                <span className="pill pill-changes_requested">
                  Approved · Payment required
                </span>
                <p className="text-sm text-ink!">
                  If you haven’t paid yet, complete payment
                  {project.paymentAmountLabel ? (
                    <>
                      {" "}
                      of <strong>{project.paymentAmountLabel}</strong>
                    </>
                  ) : null}{" "}
                  before submitting your receipt. If you’ve already paid, just upload your screenshot.
                </p>
                {project.paymentInstructions && (
                  <p className="text-xs text-muted whitespace-pre-wrap">
                    {project.paymentInstructions}
                  </p>
                )}
                {project.paymentUrl && (
                  <a
                    className="btn"
                    href={project.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Pay{" "}
                    {project.paymentAmountLabel
                      ? project.paymentAmountLabel + " "
                      : ""}
                    online
                    <ExternalLink size={15} />
                  </a>
                )}
                <Action label="Submit payment proof" submit={async () => {
                  const file = screenshot.current?.files?.[0];
                  if (!file || file.size > 5 * 1024 * 1024)
                    throw new Error("Choose a screenshot up to 5 MB.");
                  const response = await fetch("/api/review/" + encodeURIComponent(token) + "/payment-proof", {
                    method: "POST", body: file,
                  });
                  if (!response.ok) {
                    const result = await response.json().catch(() => null);
                    throw new Error(result?.error?.message ?? "Upload failed. Please try again.");
                  }
                  await reload();
                }}>
                  <label>
                    Payment screenshot
                    <input ref={screenshot} type="file" required accept="image/png,image/jpeg,image/webp" />
                  </label>
                  <p className="text-xs text-muted">PNG, JPEG or WebP up to 5 MB. Keep the amount and transaction reference visible. Hide unrelated account details.</p>
                </Action>
              </div>
            )}
            <p className="text-sm text-ink!">
              {project.downloadOverride
                ? "Your approval is recorded, and downloads are currently locked by the studio."
                : waitingPayment
                  ? "Your approval is recorded. Final originals will unlock after the studio confirms payment" +
                    (waitingManualRelease ? " and releases the files." : ".")
                  : waitingManualRelease
                    ? "Your approval is recorded. Waiting for the studio to release the final high-resolution files."
                    : "The studio has locked downloads. Contact them to request access."}
            </p>
            <a
              className="btn-secondary"
              href={`/api/review/${encodeURIComponent(token)}/approval-certificate`}
            >
              <FileCheck size={16} />
              Download Approval Certificate (PDF)
            </a>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              {readyCount} approved {readyCount === 1 ? "file" : "files"}{" "}
              available in full resolution.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn" onClick={() => modal.current?.showModal()}>
                <Download size={16} />
                Download originals
              </button>
              <a
                className="btn-secondary"
                href={`/api/review/${encodeURIComponent(token)}/approval-certificate`}
              >
                <FileCheck size={16} />
                Download Approval Certificate (PDF)
              </a>
            </div>
            <dialog ref={modal} aria-label="Download originals">
              <div className="bar">
                <h2>Download originals</h2>
                <button
                  className="btn-ghost"
                  onClick={() => modal.current?.close()}
                >
                  Close
                </button>
              </div>
              {approvedAssets.map((a, index) => (
                <div className="row" key={a.id}>
                  <div>
                    <strong>
                      Page {index + 1} ·{" "}
                      {a.versions.find((v) => v.id === a.approvedVersionId)
                        ?.fileName ?? a.title}
                    </strong>
                    <p className="mono text-xs">
                      Approved v
                      {a.versions.find((v) => v.id === a.approvedVersionId)
                        ?.versionNumber ?? a.versions.at(-1)?.versionNumber}
                    </p>
                  </div>
                  <Action
                    label="Download high resolution"
                    submit={async () => {
                      const { url } = await api<{ url: string }>(
                        "assets/" +
                          a.approvedVersionId +
                          "/download?grant=1&token=" +
                          encodeURIComponent(token),
                      );
                      window.location.assign(url);
                    }}
                  />
                </div>
              ))}
            </dialog>
          </div>
        )}
      </section>
    );
  }

  if (
    !["in_review", "changes_requested", "revision_limit_reached"].includes(
      project.status,
    )
  ) {
    return null;
  }

  const versionIds = assets
    .map((a) => a.versions.at(-1)?.id)
    .filter((id): id is string => Boolean(id));

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setStaleServerError(false);
          modal.current?.showModal();
        }}
      >
        {leavesDownloadsLocked ? (
          <CheckCircle2 size={16} />
        ) : (
          <Download size={16} />
        )}
        Approve proofs
      </button>

      <dialog ref={modal} aria-label="Approve final versions">
        <div className="bar mb-2!">
          <h2 className="m-0!">Approve these final versions?</h2>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => modal.current?.close()}
          >
            Close
          </button>
        </div>

        {(staleNotice || staleServerError) && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <p className="font-semibold text-amber-900!">
              The proof set changed since you loaded this review (pages added,
              reordered, or revised). Refresh to confirm the current set.
            </p>
            <button
              type="button"
              className="btn-secondary mt-2"
              onClick={async () => {
                await reload();
                onAcknowledgeLatest?.();
                setStaleServerError(false);
              }}
            >
              <RefreshCw size={14} />
              Refresh &amp; confirm current set
            </button>
          </div>
        )}

        <div className="rounded-xl border border-line bg-paper/50 p-3 mb-3 space-y-1.5 max-h-48 overflow-auto">
          {assets.map((a, index) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="font-semibold">
                Page {index + 1} · {a.versions.at(-1)?.fileName ?? a.title}
              </span>
              <span className="mono pill pill-in_review shrink-0">
                v{a.versions.at(-1)?.versionNumber}
              </span>
            </div>
          ))}
        </div>

        <p className="text-sm mb-3">
          Approval is permanent and closes revision requests.{" "}
          {project.downloadOverride
            ? "The studio has currently locked downloads."
            : waitingPayment
              ? waitingManualRelease
                ? "Next, upload your payment screenshot. The studio will verify payment and release the files."
                : "Next, upload your payment screenshot. Originals unlock after the studio verifies payment."
              : waitingManualRelease
                ? "Originals stay locked until the studio releases the approved files."
                : "You’ll be able to download the unwatermarked originals immediately."}
        </p>

        {!staleNotice && !staleServerError && (
          <Action
            label="Confirm approval"
            submit={async (v) => {
              try {
                await api("review/" + encodeURIComponent(token) + "/approve", {
                  ...v,
                  confirm: true,
                  versionIds,
                });
                modal.current?.close();
                onConfirmed?.();
                await reload();
                setTimeout(() => {
                  document
                    .getElementById("downloads")
                    ?.scrollIntoView({ block: "nearest" });
                }, 60);
              } catch (err) {
                if (err instanceof ApiError && err.status === 409) {
                  setStaleServerError(true);
                  await reload();
                }
                throw err;
              }
            }}
          >
            <label>
              Your name
              <input
                required
                maxLength={80}
                defaultValue={name}
                name="approvedByName"
              />
            </label>
          </Action>
        )}
      </dialog>
    </>
  );
}
