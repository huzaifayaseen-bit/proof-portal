"use client";
import { useEffect, useRef, useState } from "react";
import { PageRail, ProofStage } from "../review/ProofStage";
import { LiveRoom, FeedbackInput, FeedbackText } from "../review/LiveRoom";
import { AuthorLabel, FeedbackPane } from "../review/FeedbackPane";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Images,
  LayoutDashboard,
  PackageCheck,
  Link2,
  X,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  Globe,
  Calendar,
  Lock,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { Action, api, useData } from "./client";
import { ProjectMarks, Recovery, type Pending } from "./ProjectMarks";
import type { WatermarkLibrary } from "@/domain/validation/watermark";
import { AssetUploader } from "./AssetUploader";
import { LinkManager, type ReviewLink } from "./LinkManager";
import { ProjectSecurityControls } from "./ProjectSecurityControls";
import { RevisionControls } from "./RevisionControls";

import { type Asset } from "./VersionTimeline";
import {
  type MarkupTool,
  type Note,
  type Point,
  type ViewportMode,
} from "../review/MediaPinCanvas";
import { type Player, timecode, CutNotes } from "../review/VideoReviewPlayer";
import { useRealtimeReview } from "../review/useRealtimeReview";
import {
  formatProjectStatus,
  isDeliveryUnlocked,
  type ProjectNextAction,
  type WorkspaceSection,
} from "@/domain/proofing/project-workflow";

type ProjectEvent = {
  id: string;
  eventType: string;
  actorType: string;
  actorName: string;
  summary: string;
  createdAt: string;
};

type WorkspaceProject = {
  id: string;
  title: string;
  clientName: string;
  clientEmail: string | null;
  brief: string | null;
  agreedDeliverables: string | null;
  dueDate: string | null;
  status: string;
  revisionLimit: number;
  revisionsUsed: number;
  watermarkPresetId: string | null;
  watermarkText: string | null;
  downloadsLocked: boolean;
  releaseMode: "auto" | "manual";
  releasedAt: string | null;
  paymentRequired: boolean;
  proofDigest?: string;
  paymentStatus: "not_required" | "pending" | "paid";
    paymentRecordedAt: string | null;
    paymentRecordedByUserId: string | null;
    paymentNote: string | null;
    paymentUrl: string | null;
    paymentAmountLabel: string | null;
    paymentInstructions: string | null;
    reminderEnabled: boolean;
    reminderIntervalDays: number;
    reminderMaxCount: number;
    reminderRecipientEmail: string | null;
    lastRemindedAt: string | null;
    remindersSentCount: number;
    approvedAt: string | null;
  approvedByName: string | null;
};

type WorkspaceData = {
  project: WorkspaceProject;
  assets: Asset[];
  watermarks: WatermarkLibrary;
  pending: Pending[];
  videoSeconds: number;
  annotations: Note[];
  links: ReviewLink[];
  rounds: {
    roundNumber: number;
    submittedByName: string;
    summaryNote: string | null;
    createdAt: string;
  }[];
  events: ProjectEvent[];
  planTier?: string;
  entitlements?: {
    internalNotes: boolean;
    passphraseLinks: boolean;
    whiteLabel: boolean;
  };
  userRole: "owner" | "admin" | "member";
  members?: { id: string; name: string; role: string }[];
  nextAction: ProjectNextAction;
};

function formatDateInput(iso: string | null) {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function formatBytes(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProjectWorkspace({ projectId, cloudUploads = false }: { projectId: string; cloudUploads?: boolean }) {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const validTab = (v: string | null): WorkspaceSection =>
    v === "overview" || v === "proofs" || v === "delivery" ? v : "proofs";

  const path = "projects/" + projectId;
  const targetVersionParam = searchParams.get("version");
  const targetNoteParam = searchParams.get("note");
  const deepLinkApplied = useRef(false);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [pdfPage, setPdfPage] = useState(1);
  const [websiteViewport, setWebsiteViewport] = useState<ViewportMode>("desktop");
  const [markupTool, setMarkupTool] = useState<MarkupTool>("pin");
  const [compare, setCompare] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState("");
  const [draft, setDraft] = useState<Point | null>(null);
  const [noteVisibility, setNoteVisibility] = useState<"public" | "internal">(
    "public",
  );
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<Record<string, Note["status"]>>({});

  const { data, error, reload } = useData<WorkspaceData>(path, (loaded) => {
    if (deepLinkApplied.current) return;
    if (!targetVersionParam && !targetNoteParam) return;
    deepLinkApplied.current = true;
    if (targetVersionParam) {
      setSelectedVersionId(targetVersionParam);
    }
    if (targetNoteParam) {
      const targetNote = loaded.annotations.find((n) => n.id === targetNoteParam);
      if (targetNote) {
        setSelectedVersionId(targetNote.assetVersionId);
        setSelectedNoteId(targetNote.id);
        if (targetNote.pageNumber) setPdfPage(targetNote.pageNumber);
        if (targetNote.viewport) setWebsiteViewport(targetNote.viewport);
        setFeedbackOpen(true);
      }
    }
  });
  const standalone = !!data && (validTab(initialTab) !== "proofs" || !data.assets.some(a=>a.versions.length));
  const connection = useRealtimeReview(path, reload, standalone);
  const offline = standalone && connection === "Reconnecting";

  const tab = validTab(initialTab);
  function setTab(next: WorkspaceSection) {
    const url = new URL(window.location.href);
    // Rapid keyboard navigation can run ahead of the router's next render.
    if (validTab(url.searchParams.get("tab")) === next) return;
    url.searchParams.set("tab", next);
    window.history.pushState(null, "", url);
  }
  const [reordering, setReordering] = useState(false);
  const [reorderError, setReorderError] = useState("");
  const [overviewSaved, setOverviewSaved] = useState(false);
  const [duePopoverOpen, setDuePopoverOpen] = useState(false);
  const [dueDraft, setDueDraft] = useState("");
  const [dueSaving, setDueSaving] = useState(false);
  const share = useRef<HTMLDialogElement>(null);
  const websiteDialog = useRef<HTMLDialogElement>(null);
  const [websiteTargetAssetId, setWebsiteTargetAssetId] = useState<string | null>(
    null,
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [batch, setBatch] = useState("");
  const [now] = useState(() => Date.now());
  const player = useRef<Player>(null);

  useEffect(() => {
    if (data?.project.title) {
      document.title = `${data.project.title} | Proof Portal`;
    }
  }, [data?.project.title]);

  const processing = data?.pending.some((v) => !v.error);
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void reload(), 3000);
    return () => clearInterval(timer);
  }, [processing, reload]);
  if (error) {
    return (
      <section className="sheet">
        <h1>Project unavailable</h1>
        <p role="alert">{error}</p>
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
  if (!data) return <Loading label="Loading project workspace" />;

  const { project, assets, annotations, links, rounds, events, nextAction } =
    data;
  const canManage = data.userRole === "owner" || data.userRole === "admin";
  const canEditProofs =
    project.status !== "approved" && project.status !== "archived";

  const asset =
    assets.find((a) => a.versions.some((v) => v.id === selectedVersionId)) ??
    assets[0];
  const version =
    asset?.versions.find((v) => v.id === selectedVersionId) ??
    asset?.versions.at(-1);
  const notes = annotations.filter(
    (n) =>
      n.assetVersionId === version?.id &&
      (asset?.mediaType !== "pdf" || (n.pageNumber ?? 1) === pdfPage),
  );

  // Compute feedback summary across all assets (both open notes and notes on any version)
  const pagesWithFeedback = assets
    .map((a, index) => {
      const versionIds = new Set(a.versions.map((v) => v.id));
      const assetNotes = annotations.filter((n) =>
        versionIds.has(n.assetVersionId),
      );
      const openNotes = assetNotes.filter((n) => n.status === "open");
      const latestOpenNotes = assetNotes.filter(
        (n) =>
          n.status === "open" && n.assetVersionId === a.versions.at(-1)?.id,
      );
      return {
        asset: a,
        index,
        totalCount: assetNotes.length,
        openCount: openNotes.length,
        latestOpenCount: latestOpenNotes.length,
        targetVersionId:
          latestOpenNotes.at(-1)?.assetVersionId ??
          openNotes.at(-1)?.assetVersionId ??
          assetNotes.at(-1)?.assetVersionId ??
          "",
      };
    })
    .filter((item) => item.openCount > 0 || item.totalCount > 0);

  const openFeedbackTotal =
    project.status === "approved" || project.status === "archived"
      ? 0
      : pagesWithFeedback.reduce((sum, item) => sum + item.latestOpenCount, 0);
  const deliveryUnlocked = isDeliveryUnlocked({
    status: project.status,
    downloadsLocked: project.downloadsLocked,
    releaseMode: project.releaseMode,
    releasedAt: project.releasedAt,
    paymentRequired: project.paymentRequired,
    paymentStatus: project.paymentStatus,
  });

  function selectVersion(id: string) {
    const nextAsset = assets.find((a) => a.versions.some((v) => v.id === id));
    if (nextAsset?.id !== asset?.id) setPdfPage(1);
    setSelectedVersionId(id);
    setCompare(false);
    setDraft(null);
    setSelectedNoteId("");
  }

  function handlePublished(id: string) {
    selectVersion(id);
    void reload();
  }

  function focusNote(n: Note, fromMedia = false) {
    setFeedbackOpen(fromMedia);
    setSelectedNoteId(n.id);
    setDraft(null);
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

  async function moveAsset(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= assets.length || reordering) return;
    const nextOrder = assets.map((a) => a.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved!);
    setReordering(true);
    setReorderError("");
    try {
      await api(`${path}/assets/reorder`, { assetIds: nextOrder }, "PATCH");
      await reload();
    } catch (e) {
      setReorderError(
        e instanceof Error ? e.message : "Could not reorder pages.",
      );
    } finally {
      setReordering(false);
    }
  }

  const index = asset ? assets.indexOf(asset) : 0;
  function triggerHeaderAction() {
    if (
      nextAction.key === "share_review_link" ||
      nextAction.key === "awaiting_client"
    )
      share.current?.showModal();
    if (nextAction.key === "upload_drafts") {
      setTab("proofs");
      document.querySelector<HTMLInputElement>(".batch input")?.click();
    }
    setTab(nextAction.section);
    if (nextAction.key === "review_feedback") {
      const firstOpen = pagesWithFeedback.find((p) => p.openCount > 0);
      if (firstOpen?.targetVersionId) {
        selectVersion(firstOpen.targetVersionId);
        setFeedbackOpen(true);
        requestAnimationFrame(() =>
          document
            .querySelector(".feedback-panel")
            ?.scrollIntoView({ block: "nearest" }),
        );
      }
    }
  }

  // Keep actions that open a dialog, file picker or feedback even on their own tab.
  const showNext =
    tab !== nextAction.section ||
    ["upload_drafts", "share_review_link", "awaiting_client"].includes(
      nextAction.key,
    ) ||
    (nextAction.key === "review_feedback" && openFeedbackTotal > 0);

  const endpoint = path + "/annotations";
  const media = {
    url: version?.previewUrl ?? "",
    notes,
    selected: selectedNoteId,
    draft,
    readOnly: !canEditProofs,
    select: (n: Note) => focusNote(n, true),
    place: (point: Point) => {
      if (!version || !canEditProofs) return;
      setSelectedVersionId(version.id);
      setDraft({
        operation: crypto.randomUUID(),
        ...point,
        pageNumber:
          point.pageNumber ?? (asset?.mediaType === "pdf" ? pdfPage : 1),
      });
      setSelectedNoteId("");
      setFeedbackOpen(true);
    },
  };

  return (
    <>
      <header className="workspace-head">
        <div className="bar">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1>{project.title}</h1>
              <span className={`pill pill-${project.status}`}>
                {formatProjectStatus(project.status)}
              </span>
              {canEditProofs ? (
                <div className="relative">
                  <button
                    type="button"
                    className="btn-due-inline"
                    aria-expanded={duePopoverOpen}
                    onClick={() => {
                      setDueDraft(formatDateInput(project.dueDate));
                      setDuePopoverOpen((o) => !o);
                    }}
                  >
                    <Calendar size={14} />
                    {project.dueDate
                      ? `Due ${new Date(project.dueDate).toLocaleDateString(undefined, {
                          timeZone: "UTC",
                          month: "short",
                          day: "numeric",
                        })}`
                      : "Add due date"}
                  </button>
                  {duePopoverOpen && (
                    <div
                      className="due-popover"
                      role="dialog"
                      aria-label="Project due date"
                    >
                      <label>
                        Due date
                        <input
                          type="date"
                          value={dueDraft}
                          onChange={(e) => setDueDraft(e.target.value)}
                        />
                      </label>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          className="btn"
                          disabled={dueSaving}
                          onClick={async () => {
                            setDueSaving(true);
                            try {
                              await api(
                                path,
                                { dueDate: dueDraft || null },
                                "PATCH",
                              );
                              setDuePopoverOpen(false);
                              await reload();
                            } finally {
                              setDueSaving(false);
                            }
                          }}
                        >
                          Save
                        </button>
                        {project.dueDate && (
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={dueSaving}
                            onClick={async () => {
                              setDueSaving(true);
                              try {
                                await api(path, { dueDate: null }, "PATCH");
                                setDuePopoverOpen(false);
                                await reload();
                              } finally {
                                setDueSaving(false);
                              }
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                project.dueDate && (
                  <span className="pill due-pill">
                    <Calendar size={13} />
                    Due{" "}
                    {new Date(project.dueDate).toLocaleDateString(undefined, {
                      timeZone: "UTC",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                )
              )}
            </div>
            <div className="project-meta">
              <strong>{project.clientName}</strong>
              <span className="mono">
                {project.status === "approved"
                  ? "Approved · Revisions closed"
                  : `${project.revisionsUsed} of ${project.revisionLimit} revisions used`}
              </span>
              {project.dueDate && (
                <span>
                  Due{" "}
                  {new Date(project.dueDate).toLocaleDateString(undefined, {
                    timeZone: "UTC",
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              )}
            </div>
          </div>
          <div className="head-actions">
            {assets.length > 0 &&
              nextAction.key !== "share_review_link" &&
              nextAction.key !== "awaiting_client" && (
                <button
                  className="btn-secondary"
                  onClick={() => share.current?.showModal()}
                >
                  <Link2 size={16} />
                  Share
                </button>
              )}
            {showNext && (
              <button
                className="btn"
                title={nextAction.description}
                onClick={triggerHeaderAction}
              >
                {nextAction.key === "share_review_link" && <Link2 size={16} />}
                {nextAction.key === "awaiting_client"
                  ? "Manage review link"
                  : nextAction.label}
              </button>
            )}
          </div>
        </div>
        {offline && (
          <p role="status" className="text-sm mt-2">
            Reconnecting to live updates…
          </p>
        )}

        <div
          role="tablist"
          aria-label="Workspace sections"
          className="tab-strip"
          onKeyDown={(e) => {
            const tabs = Array.from(
              e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]"),
            );
            const i = tabs.indexOf(e.target as HTMLButtonElement);
            if (
              i < 0 ||
              !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
            )
              return;
            e.preventDefault();
            const next =
              tabs[
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? tabs.length - 1
                    : (i + (e.key === "ArrowLeft" ? -1 : 1) + tabs.length) %
                      tabs.length
              ];
            next?.focus();
            next?.click();
          }}
        >
          <button
            type="button"
            role="tab"
            tabIndex={tab === "overview" ? 0 : -1}
            className="tab-btn"
            aria-selected={tab === "overview"}
            onClick={() => setTab("overview")}
          >
            <LayoutDashboard size={16} /> Overview
          </button>
          <button
            type="button"
            role="tab"
            tabIndex={tab === "proofs" ? 0 : -1}
            className="tab-btn"
            aria-selected={tab === "proofs"}
            onClick={() => setTab("proofs")}
          >
            <Images size={16} /> Proofs ({assets.length})
            {openFeedbackTotal > 0 && (
              <span className="open-total">{openFeedbackTotal} open</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            tabIndex={tab === "delivery" ? 0 : -1}
            className="tab-btn"
            aria-selected={tab === "delivery"}
            onClick={() => setTab("delivery")}
          >
            <PackageCheck size={16} /> Delivery
          </button>
          {tab === "proofs" && canEditProofs && assets.length > 0 && (
            <button
              className="add-pages"
              onClick={() => setUploadOpen(!uploadOpen)}
              aria-expanded={uploadOpen}
            >
              <Plus size={16} />
              {uploadOpen ? "Hide uploader" : "Add pages"}
            </button>
          )}
        </div>
      </header>
      <dialog ref={share} aria-label="Share with client" className="sharing">
        <button
          className="drawer-close"
          aria-label="Close sharing"
          onClick={() => share.current?.close()}
        >
          <X size={19} />
        </button>
        <LinkManager
          path={path}
          links={links}
          reload={reload}
          canPassphrase={data.entitlements?.passphraseLinks ?? true}
        />
      </dialog>

      {tab === "overview" && (
        <div className="studio-grid">
          <section className="sheet">
            <div className="bar mb-2!">
              <h2 className="m-0!">Project brief &amp; scope</h2>
              {overviewSaved && (
                <span
                  role="status"
                  className="text-sm font-semibold text-green-700"
                >
                  Saved changes
                </span>
              )}
            </div>
            {project.status === "approved" || project.status === "archived" ? (
              <div className="space-y-3 text-sm">
                <div>
                  <strong>Client</strong>
                  <p>
                    {project.clientName}
                    {project.clientEmail ? ` (${project.clientEmail})` : ""}
                  </p>
                </div>
                <div>
                  <strong>Project brief</strong>
                  <p className="whitespace-pre-wrap">
                    {project.brief || "No studio brief recorded."}
                  </p>
                </div>
                <div>
                  <strong>Agreed deliverables (client-visible)</strong>
                  <p className="whitespace-pre-wrap">
                    {project.agreedDeliverables ||
                      "No agreed deliverables summary recorded."}
                  </p>
                </div>
              </div>
            ) : (
              <Action
                label="Save project details"
                submit={async (v) => {
                  setOverviewSaved(false);
                  await api(
                    path,
                    {
                      title: v.title,
                      clientName: v.clientName,
                      clientEmail: v.clientEmail ? v.clientEmail : null,
                      dueDate: v.dueDate ? v.dueDate : null,
                      brief: v.brief ?? null,
                      agreedDeliverables: v.agreedDeliverables ?? null,
                      revisionLimit: Number(v.revisionLimit),
                      releaseMode:
                        v.releaseMode === "manual" ? "manual" : "auto",
                      paymentRequired: v.paymentRequired === "on",
                    },
                    "PATCH",
                  );
                  setOverviewSaved(true);
                  await reload();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Project title
                    <input
                      required
                      name="title"
                      defaultValue={project.title}
                      minLength={2}
                      maxLength={140}
                    />
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      name="dueDate"
                      defaultValue={formatDateInput(project.dueDate)}
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Client name
                    <input
                      required
                      name="clientName"
                      defaultValue={project.clientName}
                      maxLength={120}
                    />
                  </label>
                  <label>
                    Client email
                    <input
                      type="email"
                      name="clientEmail"
                      defaultValue={project.clientEmail ?? ""}
                    />
                  </label>
                </div>
                <label>
                  Project brief (studio notes)
                  <textarea
                    name="brief"
                    rows={3}
                    maxLength={4000}
                    defaultValue={project.brief ?? ""}
                    placeholder="Art direction, references, or internal notes"
                  />
                </label>
                <label>
                  Agreed deliverables (shown in client review room)
                  <textarea
                    name="agreedDeliverables"
                    rows={3}
                    maxLength={4000}
                    defaultValue={project.agreedDeliverables ?? ""}
                    placeholder="Scope, resolution, page count, and revision terms"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Revision allowance
                    <input
                      type="number"
                      name="revisionLimit"
                      min={Math.max(1, project.revisionsUsed)}
                      defaultValue={project.revisionLimit}
                      required
                    />
                  </label>
                  <label>
                    Release mode
                    <select
                      name="releaseMode"
                      defaultValue={project.releaseMode}
                    >
                      <option value="auto">Automatic</option>
                      <option value="manual">Studio-controlled</option>
                    </select>
                  </label>
                </div>
                <label className="inline-check">
                  <input
                    type="checkbox"
                    name="paymentRequired"
                    defaultChecked={project.paymentRequired}
                  />
                  Require external payment confirmation and a screenshot before release
                </label>
              </Action>
            )}

            <div className="mt-6 pt-4 border-t border-line flex items-center justify-between gap-3 flex-wrap">
              <div>
                <strong>
                  Revision allowance: {project.revisionsUsed} of{" "}
                  {project.revisionLimit} used
                </strong>
                <p className="text-sm">
                  {project.revisionsUsed >= project.revisionLimit
                    ? "Limit reached — grant an extra round if the client needs more changes."
                    : "Each submitted feedback batch uses one revision round."}
                </p>
              </div>
              {canEditProofs && (
                <RevisionControls
                  path={path}
                  limit={project.revisionLimit}
                  reload={reload}
                />
              )}
            </div>

            <details className="mt-6 pt-4 border-t border-line">
              <summary>Client Reminders</summary>
              <div className="mt-3 space-y-3">
                <p className="text-xs text-muted">
                  {project.status === "approved"
                    ? "Stopped (client approved)"
                    : !links.some(
                          (l) =>
                            !l.revokedAt &&
                            new Date(l.expiresAt).getTime() > now,
                        )
                      ? "Paused (create an active review link first)"
                      : project.remindersSentCount >= project.reminderMaxCount
                        ? `Completed (${project.remindersSentCount} of ${project.reminderMaxCount} reminders sent)`
                        : project.reminderEnabled
                          ? `Sent ${project.remindersSentCount} of ${project.reminderMaxCount} · Next scheduled: ${new Date(
                              new Date(
                                project.lastRemindedAt ?? now,
                              ).getTime() +
                                project.reminderIntervalDays * 86400000,
                            ).toLocaleDateString()}`
                          : "Reminders off"}
                </p>
                {canEditProofs && (
                  <Action
                    label="Save reminder settings"
                    variant="secondary"
                    submit={async (v) => {
                      await api(
                        path,
                        {
                          reminderEnabled: v.reminderEnabled === "on",
                          reminderIntervalDays: Number(
                            v.reminderIntervalDays || 3,
                          ),
                          reminderMaxCount: Number(v.reminderMaxCount || 3),
                          reminderRecipientEmail: v.reminderRecipientEmail
                            ? v.reminderRecipientEmail
                            : null,
                        },
                        "PATCH",
                      );
                      await reload();
                    }}
                  >
                    <label className="inline-check">
                      <input
                        type="checkbox"
                        name="reminderEnabled"
                        defaultChecked={project.reminderEnabled}
                      />
                      Auto-remind client if no response
                    </label>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label>
                        Interval
                        <select
                          name="reminderIntervalDays"
                          defaultValue={String(project.reminderIntervalDays)}
                        >
                          {[1, 2, 3, 5, 7].map((d) => (
                            <option key={d} value={d}>
                              Every {d} {d === 1 ? "day" : "days"}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Max reminders
                        <select
                          name="reminderMaxCount"
                          defaultValue={String(project.reminderMaxCount)}
                        >
                          {[1, 2, 3, 5].map((m) => (
                            <option key={m} value={m}>
                              Up to {m} {m === 1 ? "reminder" : "reminders"}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Recipient email
                        <input
                          type="email"
                          name="reminderRecipientEmail"
                          defaultValue={
                            project.reminderRecipientEmail ??
                            project.clientEmail ??
                            ""
                          }
                          placeholder="client@example.com"
                        />
                      </label>
                    </div>
                  </Action>
                )}
              </div>
            </details>
          </section>

          <aside className="space-y-4">
            <section className="sheet">
              <h2>Revision rounds ({rounds.length})</h2>
              {rounds.length === 0 ? (
                <p className="text-sm">No revision requests submitted yet.</p>
              ) : (
                rounds.map((r) => (
                  <div className="row" key={r.roundNumber}>
                    <div>
                      <strong>
                        Round {r.roundNumber} · {r.submittedByName}
                      </strong>
                      <p className="text-sm">
                        {r.summaryNote || "No summary note provided."}
                      </p>
                      <small>{new Date(r.createdAt).toLocaleString()}</small>
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="sheet timeline">
              <h2>Recent activity</h2>
              {events.length === 0 ? (
                <p className="text-sm">No activity recorded yet.</p>
              ) : (
                events.map((ev) => (
                  <div className="row" key={ev.id}>
                    <div>
                      <strong className="text-sm">{ev.summary}</strong>
                      <p className="text-xs">
                        {ev.actorName} ·{" "}
                        {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </section>
          </aside>
        </div>
      )}

      {tab === "proofs" && canEditProofs && (
        <Recovery
          items={data.pending}
          path={path}
          reload={reload}
          published={handlePublished}
        />
      )}
      {canEditProofs && (
        <section
          hidden={tab !== "proofs" || (!!assets.length && !uploadOpen)}
          className="sheet batch"
        >
          <h2>{assets.length ? "Add pages" : "No proofs yet"}</h2>
          <p className="mb-4">
            Upload images or videos in reading order. You can reorder pages
            after upload.
          </p>
          <ProjectMarks
            library={data.watermarks}
            projectId={projectId}
            current={project.watermarkPresetId}
            label={project.watermarkText}
            reload={reload}
          />
          <AssetUploader
            cloudUploads={cloudUploads}
            videoSeconds={data.videoSeconds}
            reload={reload}
            projectId={projectId}
            onPublish={handlePublished}
            onBatch={(state, count) => {
              setUploadOpen(state !== "done");
              setBatch(state === "done" ? `${count} of ${count} uploaded` : "");
            }}
          />
          <div className="mt-4 pt-4 border-t border-line flex items-center justify-between gap-3 flex-wrap">
            <div>
              <strong>Or review a live website</strong>
              <p className="text-sm text-muted">
                Capture & inspect a public https:// page across Desktop, Tablet, and Mobile viewports.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setWebsiteTargetAssetId(null);
                websiteDialog.current?.showModal();
              }}
            >
              <Globe size={16} />
              Add website URL
            </button>
          </div>
        </section>
      )}
      {tab === "proofs" && asset && version && (
        <LiveRoom key={version.id} path={path} reload={reload} version={version.id} privateDraft={noteVisibility === "internal"}>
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
          >
            {canEditProofs && !data.pending.length && assets.length > 1 && (
              <div className="reorder">
                <button
                  aria-label="Move page up"
                  title="Move page up"
                  disabled={index === 0 || reordering}
                  onClick={() => void moveAsset(index, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  aria-label="Move page down"
                  title="Move page down"
                  disabled={index === assets.length - 1 || reordering}
                  onClick={() => void moveAsset(index, 1)}
                >
                  <ArrowDown size={16} />
                </button>
              </div>
            )}
            {reorderError && <p role="alert">{reorderError}</p>}
          </PageRail>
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
            onFeedback={() => setFeedbackOpen(true)}
            toggleCompare={() => {
              setDraft(null);
              setSelectedVersionId(version.id);
              setCompare(!compare);
            }}
          >
            {canEditProofs &&
              (asset.mediaType === "website" ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setWebsiteTargetAssetId(asset.id);
                    websiteDialog.current?.showModal();
                  }}
                >
                  <Globe size={15} />
                  Add new website version
                </button>
              ) : (
                <AssetUploader
                  cloudUploads={cloudUploads}
                  key={asset.id}
                  videoSeconds={data.videoSeconds}
                  reload={reload}
                  mediaType={asset.mediaType}
                  projectId={projectId}
                  assetId={asset.id}
                  compact
                  buttonLabel="Upload new version"
                  onPublish={handlePublished}
                />
              ))}
          </ProofStage>
          <FeedbackPane
            contentKey={version.id}
            open={feedbackOpen}
            close={() => {
              setFeedbackOpen(false);
              setDraft(null);
            }}
          >
            <div className="feedback-heading shrink-0 flex items-center justify-between gap-2 pb-2">
              <h2 className="m-0!">
                <MessageSquare size={17} />
                Feedback <span>{notes.length}</span>
              </h2>
              <button
                type="button"
                className="mobile-feedback btn-ghost"
                aria-label="Close feedback drawer"
                onClick={() => {
                  setFeedbackOpen(false);
                  setDraft(null);
                }}
              >
                <X size={16} /> Close
              </button>
            </div>
            <div className="feedback-context mono">
              Page {index + 1} · v{version.versionNumber}
              {asset.mediaType === "pdf" && (version.pageCount ?? 1) > 1
                ? ` · PDF Page ${pdfPage}/${version.pageCount}`
                : ""}
            </div>
            {draft && (
              <div
                className={
                  "pb-4 " +
                  (noteVisibility === "internal"
                    ? "rounded-xl border border-amber-300 bg-[#FFF4DD] p-3 mb-3"
                    : "")
                }
              >
                <div
                  role="group"
                  aria-label="Note visibility"
                  className="visibility-switch mb-2"
                >
                  <button
                    type="button"
                    aria-pressed={noteVisibility === "public"}
                    onClick={() => setNoteVisibility("public")}
                  >
                    Client-visible
                  </button>
                  <button
                    type="button"
                    aria-pressed={noteVisibility === "internal"}
                    disabled={!(data.entitlements?.internalNotes ?? true)}
                    title={
                      (data.entitlements?.internalNotes ?? true)
                        ? "Only visible to studio team members"
                        : "Upgrade to Studio for internal studio notes"
                    }
                    onClick={() => setNoteVisibility("internal")}
                  >
                    <Lock size={12} />
                    Internal note
                    {!(data.entitlements?.internalNotes ?? true) && " (Studio)"}
                  </button>
                </div>
                {noteVisibility === "internal" && (
                  <p className="text-xs font-medium text-[#865000] mb-2 flex items-center gap-1.5">
                    <Lock size={12} />
                    Only visible to studio members.
                  </p>
                )}
                <Action
                  label="Post comment"
                  submit={async (v) => {
                    const n = await api<Note>(endpoint, {
                      ...draft,
                      ...v,
                      visibility: noteVisibility,
                      assetVersionId: version.id,
                    });
                    setDraft(null);
                    setNoteVisibility("public");
                    setSelectedNoteId(n.id);
                    await reload();
                  }}
                >
                  <label>
                    {draft.timestampMs !== undefined
                      ? "At " + timecode(draft.timestampMs)
                      : "Pinned comment"}
                    <FeedbackInput internal={noteVisibility === "internal"}
                      autoFocus
                      required
                      name="body"
                      maxLength={2000}
                      rows={3}
                    />
                  </label>
                </Action>
                <button
                  type="button"
                  className="btn-ghost mt-1"
                  onClick={() => {
                    setDraft(null);
                    setNoteVisibility("public");
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
            {!draft && !notes.length && (
              <div className="empty-feedback">
                <MessageSquare size={22} />
                <strong>No comments on this version yet.</strong>
                {canEditProofs && (
                  <p>
                    {asset.mediaType === "video"
                      ? "Pause the video and choose Add comment."
                      : "Select a point on the artwork to leave a pin."}
                  </p>
                )}
              </div>
            )}
            <CutNotes
              asset={asset}
              current={version.id}
              annotations={annotations}
              jump={focusNote}
            />
            {notes.map(note => ({...note,status:pendingStatus[note.id] ?? note.status})).map((n) => (
              <article
                className={
                  "thread " +
                  (n.visibility === "internal" ? "thread-internal " : "") +
                  (selectedNoteId === n.id ? "selected" : "")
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
                    {n.visibility === "internal" && (
                      <span className="pill pill-changes_requested">
                        <Lock size={11} />
                        Internal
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
                  <div className="my-2 pl-3 border-l-2 border-line" key={r.id}>
                    <AuthorLabel authorName={r.authorName} authorType={r.authorType} />
                    <p className="text-sm text-ink"><FeedbackText body={r.body} /></p>
                  </div>
                ))}
                <details className="mt-2">
                  <summary>Reply</summary>
                  <Action
                    label="Send reply"
                    submit={async (v) => {
                      await api(endpoint + "/" + n.id + "/replies", v);
                      await reload();
                    }}
                  >
                    <label>
                      Reply
                      <FeedbackInput internal={n.visibility === "internal"} name="body" required maxLength={2000} />
                    </label>
                  </Action>
                </details>
                <div className="resolve flex items-center justify-between gap-2 flex-wrap">
                  <Action
                    label={n.status === "open" ? "Resolve" : "Reopen"}
                    variant="secondary"
                    submit={async () => {
                      const status = n.status === "open" ? "resolved" : "open";
                      setPendingStatus(old => ({...old,[n.id]:status}));
                      try {
                        await api(endpoint + "/" + n.id, {status}, "PATCH");
                        await reload();
                      } finally {
                        setPendingStatus(old => {
                          const next = {...old};
                          delete next[n.id];
                          return next;
                        });
                      }
                    }}
                  />
                  {data.members && data.members.length > 0 && (
                    <select
                      aria-label={`Assign comment ${n.pinNumber}`}
                      className="text-xs! py-1! min-h-8!"
                      value={n.assigneeUserId ?? ""}
                      onChange={async (e) => {
                        await api(
                          endpoint + "/" + n.id,
                          { assigneeUserId: e.target.value || null },
                          "PATCH",
                        );
                        await reload();
                      }}
                    >
                      <option value="">Unassigned</option>
                      {data.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </article>
            ))}
            {!!pagesWithFeedback.length && (
              <section
                className="feedback-jumps"
                aria-label="Pages with feedback"
              >
                <h3>Pages with feedback</h3>
                {pagesWithFeedback.map((item) => (
                  <button
                    key={item.asset.id}
                    onClick={() => selectVersion(item.targetVersionId)}
                    aria-pressed={version.id === item.targetVersionId}
                  >
                    Page {item.index + 1} ·{" "}
                    {item.latestOpenCount
                      ? item.latestOpenCount + " open"
                      : item.openCount
                        ? "Earlier version"
                        : "Resolved"}
                  </button>
                ))}
              </section>
            )}
          </FeedbackPane>
        </div>
        </LiveRoom>
      )}
      {tab === "proofs" && (
        <p role="status" className="upload-status">
          {batch}
        </p>
      )}

      {tab === "delivery" && (
        <div className="studio-grid">
          <section className="sheet">
            <div className="bar mb-2!">
              <h2 className="m-0!">
                {project.status === "approved"
                  ? "Approved originals"
                  : "Files for delivery"}
              </h2>
              {deliveryUnlocked ? (
                <span className="pill pill-approved">
                  <CheckCircle2 size={14} />
                  Unlocked for client · Ready to download
                </span>
              ) : (
                <span className="pill pill-locked">
                  <Lock size={14} />
                  Downloads locked
                </span>
              )}
            </div>

            {project.status !== "approved" ? (
              <p className="mb-4">
                Originals stay locked in private storage until the client
                approves the final set.
                {project.paymentRequired &&
                  " Payment confirmation is required."}{" "}
                {project.releaseMode === "manual" &&
                  "Your studio controls release."}
              </p>
            ) : (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="m-0">
                  Approved by <strong>{project.approvedByName}</strong> on{" "}
                  {project.approvedAt
                    ? new Date(project.approvedAt).toLocaleString()
                    : ""}
                  .
                </p>
                <a
                  className="btn-secondary"
                  href={`/api/projects/${projectId}/approval-certificate`}
                >
                  <FileCheck size={16} />
                  Download Approval Certificate (PDF)
                </a>
              </div>
            )}

            {assets.length === 0 ? (
              <p>No deliverables uploaded yet.</p>
            ) : (
              assets.map((item, index) => {
                const targetVersion =
                  item.versions.find((v) => v.id === item.approvedVersionId) ??
                  item.versions.at(-1);
                return (
                  <div className="row delivery-file" key={item.id}>
                    <div>
                      <strong>
                        Page {index + 1} ·{" "}
                        {item.mediaType === "video"
                          ? "Video"
                          : item.mediaType === "pdf"
                            ? "PDF"
                            : item.mediaType === "website"
                              ? "Website"
                              : "Artwork"}
                      </strong>
                      <p className="mono text-xs">
                        {item.approvedVersionId ? "Approved" : "Latest draft"} v
                        {targetVersion?.versionNumber}
                        {targetVersion?.sizeBytes
                          ? " · " + formatBytes(targetVersion.sizeBytes)
                          : ""}
                      </p>
                      <small>{targetVersion?.fileName ?? item.title}</small>
                    </div>
                    {project.status === "approved" &&
                    item.approvedVersionId &&
                    deliveryUnlocked ? (
                      <a
                        className="btn-secondary"
                        href={`/api/assets/${item.approvedVersionId}/download`}
                      >
                        <Download size={15} />
                        Download original
                      </a>
                    ) : (
                      <span
                        className={
                          project.downloadsLocked
                            ? "pill pill-locked"
                            : project.status === "approved"
                              ? "pill pill-changes_requested"
                              : "pill"
                        }
                      >
                        {project.status !== "approved"
                          ? "Awaiting approval"
                          : project.downloadsLocked
                            ? "Locked"
                            : project.paymentRequired &&
                                project.paymentStatus !== "paid"
                              ? "Awaiting payment"
                              : project.releaseMode === "manual" &&
                                  !project.releasedAt
                                ? "Awaiting studio release"
                                : "Locked"}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </section>

          <aside className="space-y-4">
            <section className="sheet">
              <h2>Release and payment</h2>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span>Release mode</span>
                  <strong>
                    {project.releaseMode === "manual"
                      ? "Studio-controlled"
                      : project.paymentRequired
                        ? "After approval and payment"
                        : "Automatic on approval"}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Payment requirement</span>
                  <strong>
                    {project.paymentRequired
                      ? project.paymentStatus === "paid"
                        ? "Paid (recorded externally)"
                        : project.proofDigest ? "Screenshot received" : "Payment pending"
                      : "Not required"}
                  </strong>
                </div>
                {project.paymentNote && (
                  <p className="text-xs">Payment note: {project.paymentNote}</p>
                )}
                {project.releasedAt && (
                  <p className="text-xs text-green-700 font-semibold">
                    Released on {new Date(project.releasedAt).toLocaleString()}
                  </p>
                )}
              </div>

              {canManage &&
                project.paymentRequired &&
                project.paymentStatus !== "paid" && (
                  <div className="mt-4 pt-4 border-t border-line">
                    <h3 className="mb-1">External payment</h3>
                    {!project.proofDigest ? (
                      <p className="text-sm">
                        {project.status === "approved"
                          ? "Waiting for the client’s payment screenshot. Refresh to check for updates."
                          : "The client can upload a payment screenshot after approval."}
                      </p>
                    ) : (
                      <div className="space-y-3" key={project.proofDigest}>
                        <a className="btn-secondary" target="_blank" rel="noreferrer"
                          href={"/api/" + path + "/payment?proof=" + project.proofDigest}>
                          View payment screenshot
                        </a>
                        <p className="text-sm">Check the amount and transaction in your account before confirming.</p>
                        <Action
                          label="Record payment received"
                          submit={async (v) => {
                            await api(path + "/payment", { ...v, proofDigest: project.proofDigest });
                            await reload();
                          }}
                        >
                          <label>
                            Invoice or reference note (optional)
                            <input
                              name="note"
                              maxLength={500}
                              placeholder="e.g. Invoice #1042 paid via ACH"
                            />
                          </label>
                        </Action>
                        <Action label="Reject and allow re-upload" variant="secondary"
                          submit={async () => {
                            await api(path + "/payment", { proofDigest: project.proofDigest }, "DELETE");
                            await reload();
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

              {canManage &&
                project.status === "approved" &&
                project.releaseMode === "manual" &&
                !project.releasedAt && (
                  <div className="mt-4 pt-4 border-t border-line">
                    <h3 className="mb-1">Studio release</h3>
                    {project.paymentRequired &&
                    project.paymentStatus !== "paid" ? (
                      <p className="text-xs">
                        Record external payment received before releasing the
                        approved originals.
                      </p>
                    ) : (
                      <Action
                        label="Release approved files"
                        submit={async () => {
                          await api(path + "/release", {});
                          await reload();
                        }}
                      />
                    )}
                  </div>
                )}

              {project.status !== "approved" && (
                <div className="mt-4 pt-4 border-t border-line">
                  <Action
                    label="Update delivery policy"
                    variant="secondary"
                    submit={async (v) => {
                      await api(
                        path,
                        {
                          releaseMode:
                            v.releaseMode === "manual" ? "manual" : "auto",
                          paymentRequired: v.paymentRequired === "on",
                          paymentUrl: v.paymentUrl ? v.paymentUrl : null,
                          paymentAmountLabel: v.paymentAmountLabel
                            ? v.paymentAmountLabel
                            : null,
                          paymentInstructions: v.paymentInstructions
                            ? v.paymentInstructions
                            : null,
                        },
                        "PATCH",
                      );
                      await reload();
                    }}
                  >
                    <label>
                      Release mode
                      <select
                        name="releaseMode"
                        defaultValue={project.releaseMode}
                      >
                        <option value="auto">
                          Automatic after approval and any required payment
                        </option>
                        <option value="manual">
                          Studio-controlled release
                        </option>
                      </select>
                    </label>
                    <label className="inline-check">
                      <input
                        type="checkbox"
                        name="paymentRequired"
                        defaultChecked={project.paymentRequired}
                      />
                      Require a payment screenshot and studio confirmation before release
                    </label>
                    <label>
                      External Payment URL (https://...)
                      <input
                        type="url"
                        name="paymentUrl"
                        defaultValue={project.paymentUrl ?? ""}
                        placeholder="https://buy.stripe.com/..."
                      />
                    </label>
                    <label>
                      Amount Label
                      <input
                        name="paymentAmountLabel"
                        maxLength={80}
                        defaultValue={project.paymentAmountLabel ?? ""}
                        placeholder="e.g. $850 USD"
                      />
                    </label>
                    <label>
                      Payment instructions (optional)
                      <textarea
                        name="paymentInstructions"
                        rows={2}
                        maxLength={1000}
                        defaultValue={project.paymentInstructions ?? ""}
                        placeholder="Invoice reference or transfer instructions"
                      />
                    </label>
                  </Action>
                </div>
              )}
            </section>

            <section className="sheet">
              <h2 className="flex items-center gap-2">
                <ShieldCheck size={18} />
                Access overrides
              </h2>
              <ProjectSecurityControls
                path={path}
                locked={project.downloadsLocked}
                reload={reload}
              />
            </section>

            <section className="sheet timeline">
              <h2 className="flex items-center gap-2">
                <FileText size={18} />
                Delivery timeline
              </h2>
              {events
                .filter((e) =>
                  [
                    "project_approved",
                    "payment_recorded",
                    "files_released",
                    "downloads_lock_changed",
                  ].includes(e.eventType),
                )
                .map((ev) => (
                  <div className="row" key={ev.id}>
                    <div>
                      <strong className="text-sm">{ev.summary}</strong>
                      <p className="text-xs inline-flex items-center gap-1">
                        <Clock size={12} />
                        {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              {!events.some((e) =>
                [
                  "project_approved",
                  "payment_recorded",
                  "files_released",
                  "downloads_lock_changed",
                ].includes(e.eventType),
              ) && (
                <p className="text-sm">
                  Approval, payment, and release events will appear here.
                </p>
              )}
            </section>
          </aside>
        </div>
      )}
      <dialog ref={websiteDialog} aria-label="Add website proof">
        <div className="bar">
          <h2>
            {websiteTargetAssetId
              ? "Add new website version"
              : "Add live website proof"}
          </h2>
          <button
            type="button"
            aria-label="Close website dialog"
            onClick={() => websiteDialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p className="text-sm text-muted mb-3">
          Enter a public <code>https://</code> webpage URL. Reviewers can switch between Browse and Annotate mode across Desktop, Tablet, and Mobile viewports.
        </p>
        <Action
          label={websiteTargetAssetId ? "Publish website vNext" : "Capture & add website"}
          submit={async (v) => {
            const payload = {
              websiteUrl: v.websiteUrl,
              ...(v.title ? { title: v.title } : {}),
              ...(websiteTargetAssetId ? { assetId: websiteTargetAssetId } : {}),
            };
            const created = await api<{ id: string }>(
              path + "/websites",
              payload,
            );
            websiteDialog.current?.close();
            setUploadOpen(false);
            handlePublished(created.id);
          }}
        >
          <label>
            Website URL
            <input
              name="websiteUrl"
              type="url"
              required
              placeholder="https://example.com"
            />
          </label>
          {!websiteTargetAssetId && (
            <label>
              Label (optional)
              <input
                name="title"
                maxLength={160}
                placeholder="e.g. Marketing homepage"
              />
            </label>
          )}
        </Action>
      </dialog>
    </>
  );
}
