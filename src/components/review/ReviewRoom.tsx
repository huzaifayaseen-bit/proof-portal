"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, Lock, MessageSquare, RefreshCw, X } from "lucide-react";
import { LiveRoom, FeedbackInput, FeedbackText } from "./LiveRoom";
import { PageRail, ProofStage } from "./ProofStage";
import { AuthorLabel, FeedbackPane } from "./FeedbackPane";
import { Brand } from "../ui/Brand";
import { Loading } from "@/components/ui/Loading";
import { RevisionTrackerBar } from "./RevisionTrackerBar";
import { ApproveUnlockDialog } from "./ApproveUnlockDialog";
import { Action, api, useData } from "../studio/client";

import { type Asset } from "../studio/VersionTimeline";
import {
  type MarkupTool,
  type Note,
  type Point,
  type ViewportMode,
} from "./MediaPinCanvas";
import { type Player, timecode, CutNotes } from "./VideoReviewPlayer";
import { useRealtimeReview } from "./useRealtimeReview";
import { formatProjectStatus } from "@/domain/proofing/project-workflow";

type Proof = {
  branding?: {
    workspaceName: string;
    logoUrl: string | null;
    accentColor: string | null;
    hidePoweredByBadge: boolean;
  };
  project: {
    title: string;
    clientName?: string;
    agreedDeliverables?: string | null;
    dueDate?: string | null;
    status: string;
    revisionsUsed: number;
    revisionLimit: number;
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
  assets: Asset[];
  annotations: Note[];
  rounds?: {
    roundNumber: number;
    submittedByName: string;
    summaryNote: string | null;
    createdAt: string;
  }[];
};

function latestKey(assets: Asset[]) {
  return assets.map((a) => `${a.id}:${a.versions.at(-1)?.id ?? ""}`).join("|");
}

export function ReviewRoom({ token }: { token: string }) {
  const path = "review/" + encodeURIComponent(token);
  const [acknowledgedKey, setAcknowledgedKey] = useState<string | null>(null);
  const { data, error, errorObj, reload } = useData<Proof>(path, (loaded) => {
    setAcknowledgedKey((prev) => prev ?? latestKey(loaded.assets));
  });
  const standalone = !!data && (!data.assets.some(a=>a.versions.length));
  const connection = useRealtimeReview(path, reload, standalone);
  const offline = standalone && connection === "Reconnecting";

  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [pdfPage, setPdfPage] = useState(1);
  const [websiteViewport, setWebsiteViewport] = useState<ViewportMode>("desktop");
  const [markupTool, setMarkupTool] = useState<MarkupTool>("pin");
  const [compare, setCompare] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState("");
  const [draft, setDraft] = useState<Point | null>(null);
  const [name, setName] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const player = useRef<Player>(null);

  useEffect(() => {
    if (data?.project.title) {
      document.title = `${data.project.title} — Client Review | Proof Portal`;
    }
  }, [data?.project.title]);

  if (errorObj?.code === "PASSPHRASE_REQUIRED") {
    const ws =
      (errorObj.payload?.workspace as
        | { name?: string; logoUrl?: string | null; accentColor?: string | null }
        | undefined) ?? {};
    return (
      <section className="pp-panel max-w-md mx-auto my-12 p-6 sm:p-8 bg-raised!">
        <div className="flex items-center gap-2 mb-5 text-sm font-semibold text-muted">
          {ws.logoUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ws.logoUrl}
                alt={ws.name ?? "Studio logo"}
                className="h-7 w-auto object-contain"
              />
              {ws.name && <span>{ws.name}</span>}
            </>
          ) : (
            <>
              <Brand />
              {ws.name && <span>· {ws.name}</span>}
            </>
          )}
        </div>
        <div className="inline-flex items-center justify-center size-11 rounded-full bg-subtle text-ink mb-4">
          <Lock size={20} />
        </div>
        <h1 className="text-2xl! m-0! mb-2!">This review is protected</h1>
        <p className="mb-5 text-sm">
          Enter the passphrase shared by the studio to view proofs and leave feedback.
        </p>
        <Action
          label="Unlock review"
          submit={async (v) => {
            await api(path + "/unlock", { passphrase: v.passphrase ?? "" });
            await reload();
          }}
        >
          <label>
            Passphrase or PIN
            <input
              type="password"
              name="passphrase"
              autoComplete="current-password"
              required
              minLength={1}
              maxLength={72}
              className="h-12!"
              placeholder="Enter passphrase"
            />
          </label>
        </Action>
      </section>
    );
  }

  if (error) {
    return (
      <section className="sheet mt-4">
        <h1>Review unavailable</h1>
        <p role="alert">
          This link may have expired or been revoked. Ask the studio for a new
          link.
        </p>
        <button
          type="button"
          className="btn mt-3"
          onClick={() => void reload()}
        >
          Try again
        </button>
      </section>
    );
  }
  if (!data) return <Loading label="Loading proofs" />;

  const { branding, project, assets, annotations, rounds } = data;
  const currentSetKey = latestKey(assets);
  const setChanged =
    acknowledgedKey !== null &&
    acknowledgedKey !== currentSetKey &&
    project.status !== "approved";

  const assetIndex = Math.max(
    0,
    assets.findIndex((a) => a.versions.some((v) => v.id === selectedVersionId)),
  );
  const asset = assets[assetIndex] ?? assets[0];
  const version =
    asset?.versions.find((v) => v.id === selectedVersionId) ??
    asset?.versions.at(-1);
  const notes = annotations.filter(
    (n) =>
      n.assetVersionId === version?.id &&
      (asset?.mediaType !== "pdf" || (n.pageNumber ?? 1) === pdfPage),
  );

  function selectVersion(id: string) {
    const nextAsset = assets.find((a) => a.versions.some((v) => v.id === id));
    if (nextAsset?.id !== asset?.id) setPdfPage(1);
    setSelectedVersionId(id);
    setCompare(false);
    setDraft(null);
    setSelectedNoteId("");
  }

  function acknowledgeLatest() {
    setAcknowledgedKey(latestKey(assets));
    const latestFirstChanged = assets.at(assetIndex)?.versions.at(-1)?.id;
    if (latestFirstChanged) selectVersion(latestFirstChanged);
  }

  const endpoint = path + "/annotations";
  const showApprovedDownloads = project.status === "approved";
  const canAnnotate =
    project.status !== "approved" && project.status !== "archived";

  function focusNote(n: Note, fromMedia = false) {
    setSelectedNoteId(n.id);
    setDraft(null);
    setDrawerOpen(fromMedia);
    setCompare(false);
    setSelectedVersionId(n.assetVersionId);
    if (n.pageNumber) setPdfPage(n.pageNumber);
    if (n.viewport) setWebsiteViewport(n.viewport);
    if (n.timestampMs !== null && version?.id === n.assetVersionId)
      player.current?.seek(n.timestampMs);
    document
      .getElementById(fromMedia ? "note-" + n.id : "proof")
      ?.scrollIntoView({ block: "nearest" });
  }

  function startDraft(point: Point) {
    if (!version || !canAnnotate) return;
    setSelectedVersionId(version.id);
    setDraft({
      operation: crypto.randomUUID(),
      ...point,
      pageNumber:
        point.pageNumber ?? (asset?.mediaType === "pdf" ? pdfPage : 1),
    });
    setSelectedNoteId("");
    setDrawerOpen(true);
  }

  const media = {
    url: version?.previewUrl ?? "",
    notes,
    selected: selectedNoteId,
    draft,
    readOnly: !canAnnotate,
    select: (n: Note) => focusNote(n, true),
    place: startDraft,
  };

  const authorInput = (
    <label key={name}>
      Your name
      <input
        defaultValue={name}
        name="authorName"
        autoComplete="name"
        maxLength={80}
        required
        placeholder="e.g. Maya Lin"
      />
    </label>
  );

  return (
    <div
      className="review-room"
      style={
        branding?.accentColor
          ? ({ "--color-action": branding.accentColor } as React.CSSProperties)
          : undefined
      }
    >
      <header className="client-head">
        <div className="brand">
          {branding?.logoUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoUrl}
                alt={branding.workspaceName}
                className="h-7 w-auto object-contain"
              />
              <span>{branding.workspaceName}</span>
            </>
          ) : (
            <Brand />
          )}
        </div>
        <div className="client-title">
          <h1>{project.title}</h1>
          <span className={`pill pill-${project.status}`}>
            {formatProjectStatus(project.status)}
          </span>
          {project.dueDate && (
            <span className="pill due-pill">
              <Calendar size={13} />
              Due{" "}
              {new Date(project.dueDate).toLocaleDateString(undefined, {
                timeZone: "UTC",
                month: "short",
                day: "numeric",
              })}
            </span>
          )}
        </div>
      </header>
      <RevisionTrackerBar
        path={path}
        project={project}
        studio={false}
        reload={reload}
        name={name}
        rightSlot={
          !showApprovedDownloads &&
          asset && (
            <ApproveUnlockDialog
              key={currentSetKey}
              project={project}
              assets={assets}
              token={token}
              name={name}
              staleNotice={setChanged}
              onConfirmed={() => setApprovalConfirmed(true)}
              onAcknowledgeLatest={acknowledgeLatest}
              reload={async () => {
                await reload();
                setAcknowledgedKey(null);
              }}
            />
          )
        }
      >
        {project.clientName && <p>Prepared for {project.clientName}</p>}
        {project.dueDate && (
          <p>
            Due{" "}
            {new Date(project.dueDate).toLocaleDateString(undefined, {
              timeZone: "UTC",
            })}
          </p>
        )}
        {project.agreedDeliverables && (
          <p className="whitespace-pre-wrap">{project.agreedDeliverables}</p>
        )}
        {rounds?.map((round) => (
          <p key={round.roundNumber}>
            Round {round.roundNumber} · {round.submittedByName}{" "}
            {round.summaryNote}
          </p>
        ))}
      </RevisionTrackerBar>
      {showApprovedDownloads && asset && (
        <ApproveUnlockDialog
          key={currentSetKey}
          project={project}
          assets={assets}
          token={token}
          name={name}
          justConfirmed={approvalConfirmed}
          reload={reload}
        />
      )}

      {setChanged && (
        <div
          role="status"
          className="sheet my-0! border-amber-300 bg-amber-50 flex items-center justify-between gap-3 flex-wrap"
        >
          <div>
            <strong className="text-amber-950">
              Proofs updated by the studio
            </strong>
            <p className="text-sm text-amber-900">
              Pages were added, reordered, or revised since you opened this
              review. Refresh to view the latest set before approving.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              acknowledgeLatest();
              void reload();
            }}
          >
            <RefreshCw size={15} />
            Review latest set
          </button>
        </div>
      )}

      {offline && (
        <p role="status" className="text-sm">
          Reconnecting to live feedback…
        </p>
      )}

      {asset && version ? (
        <LiveRoom key={version.id} path={path} reload={reload} version={version.id} guestName={name}>
        <div className="proof-grid">
          <PageRail
            assets={assets}
            asset={asset}
            annotations={annotations}
            choose={selectVersion}
            pdfPage={pdfPage}
            onPdfPageChange={(pg) => {
              setPdfPage(pg);
              setDraft(null);
              setSelectedNoteId("");
            }}
          />
          <ProofStage
            assets={assets}
            asset={asset}
            version={version}
            choose={selectVersion}
            media={media}
            player={player}
            compare={compare}
            pdfPage={pdfPage}
            onPdfPageChange={(pg) => {
              setPdfPage(pg);
              setDraft(null);
              setSelectedNoteId("");
            }}
            markupTool={markupTool}
            onMarkupToolChange={setMarkupTool}
            onCancelDraft={() => setDraft(null)}
            websiteViewport={websiteViewport}
            onWebsiteViewportChange={setWebsiteViewport}
            allVersionNotes={annotations.filter(
              (n) => n.assetVersionId === version.id,
            )}
            toggleCompare={() => {
              setDraft(null);
              setSelectedVersionId(version.id);
              setCompare(!compare);
            }}
            onFeedback={() => setDrawerOpen(true)}
          />
          <FeedbackPane
            contentKey={version.id}
            open={drawerOpen}
            close={() => {
              setDraft(null);
              setDrawerOpen(false);
            }}
          >
            <div className="feedback-heading shrink-0 flex items-center justify-between gap-2 pb-2">
              <h2 className="m-0! text-base! sm:text-lg!">
                <MessageSquare size={18} /> Feedback <span>{notes.length}</span>
              </h2>
              <button
                type="button"
                className="mobile-feedback btn-ghost"
                aria-label="Close feedback drawer"
                onClick={() => {
                  setDrawerOpen(false);
                  setDraft(null);
                }}
              >
                <X size={16} />
                Close
              </button>
            </div>

            <div className="feedback-context mono">
              Page {assetIndex + 1} · v{version.versionNumber}
              {asset.mediaType === "pdf" && (version.pageCount ?? 1) > 1
                ? ` · PDF Page ${pdfPage}/${version.pageCount}`
                : ""}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-2.5 space-y-2">
              {draft && (
                <div className="pb-3 border-b border-line">
                  <Action
                    label="Post comment"
                    submit={async (v) => {
                      const n = await api<Note>(endpoint, {
                        ...draft,
                        ...v,
                        assetVersionId: version.id,
                      });
                      setName(v.authorName ?? "");
                      setDraft(null);
                      setSelectedNoteId(n.id);
                      await reload();
                    }}
                  >
                    {authorInput}
                    <label>
                      {draft.timestampMs !== undefined
                        ? "At " + timecode(draft.timestampMs)
                        : "Pinned comment"}
                      <FeedbackInput
                        autoFocus={!!name && !drawerOpen}
                        required
                        name="body"
                        maxLength={2000}
                        rows={2}
                      />
                    </label>
                  </Action>
                  <button
                    type="button"
                    className="btn-ghost mt-1"
                    onClick={() => setDraft(null)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              {!draft && !notes.length && (
                <div className="empty-feedback">
                  <MessageSquare size={22} />
                  <strong>No feedback yet</strong>
                  <p>
                    {asset.mediaType === "video"
                      ? canAnnotate
                        ? "Pause on a frame and choose Add comment."
                        : "No comments on this cut."
                      : canAnnotate
                        ? "Tap the artwork to pin your first comment."
                        : `No pins recorded on v${version.versionNumber}.`}
                  </p>
                </div>
              )}

              <CutNotes
                asset={asset}
                current={version.id}
                annotations={annotations}
                jump={focusNote}
              />
              {notes.map((n) => (
                <article
                  className={
                    "thread " + (selectedNoteId === n.id ? "selected" : "")
                  }
                  key={n.id}
                  id={"note-" + n.id}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => focusNote(n)}
                    >
                      <b className="note-number">{n.pinNumber}</b>
                      <AuthorLabel authorName={n.authorName} authorType={n.authorType} />
                      {n.timestampMs !== null && (
                        <span className="timecode">
                          {timecode(n.timestampMs)}
                        </span>
                      )}
                      {n.viewport && (
                        <span className="pill">{n.viewport}</span>
                      )}
                    </button>
                    <span
                      className={
                        n.status === "resolved"
                          ? "pill pill-approved"
                          : "pill pill-changes_requested"
                      }
                    >
                      {n.status}
                    </span>
                  </div>
                  <button className="comment-body" onClick={() => focusNote(n)}>
                    <FeedbackText body={n.body} />
                  </button>
                  {n.replies.map((r) => (
                    <div
                      className="my-2 pl-3 border-l-2 border-line"
                      key={r.id}
                    >
                      <AuthorLabel authorName={r.authorName} authorType={r.authorType} />
                      <p className="text-sm text-ink"><FeedbackText body={r.body} /></p>
                    </div>
                  ))}
                  {canAnnotate && (
                    <details className="mt-2">
                      <summary>Reply</summary>
                      <Action
                        label="Send reply"
                        submit={async (v) => {
                          await api(endpoint + "/" + n.id + "/replies", v);
                          setName(v.authorName ?? "");
                          await reload();
                        }}
                      >
                        {authorInput}
                        <label>
                          Reply
                          <FeedbackInput
                            name="body"
                            required
                            maxLength={2000}
                            rows={2}
                          />
                        </label>
                      </Action>
                    </details>
                  )}
                </article>
              ))}
            </div>
          </FeedbackPane>
        </div>
        </LiveRoom>
      ) : (
        <div className="sheet">
          <h2>No proofs yet</h2>
          <p>The studio has not uploaded any proofs to this project yet.</p>
        </div>
      )}
      {!branding?.hidePoweredByBadge && (
        <footer className="mt-6 py-4 text-center text-[13px] text-muted">
          Proofed with{" "}
          <Link
            href="/?ref=guest-footer&utm_source=review_room&utm_medium=guest_footer"
            prefetch={false}
            className="font-semibold text-ink! underline-offset-4 hover:underline"
          >
            Proof Portal
          </Link>
        </footer>
      )}
    </div>
  );
}
