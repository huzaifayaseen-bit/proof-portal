"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type Ref, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  File,
  FileText,
  Globe,
  Info,
  MapPin,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pencil,
  RotateCcw,
  RotateCw,
  ScrollText,
  Settings,
  Square,
  Undo2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  VersionTimeline,
  type Asset,
  type Version,
} from "../studio/VersionTimeline";
import { VersionComparison } from "../studio/VersionComparison";
import {
  MediaPinCanvas,
  type CanvasProps,
  type MarkupTool,
  type Note,
  type ViewportMode,
} from "./MediaPinCanvas";
import { VideoReviewPlayer, type Player } from "./VideoReviewPlayer";
import { WebsiteProofCanvas } from "./WebsiteProofCanvas";
import { Participants, useRoom } from "./LiveRoom";

type PdfFlowMode = "continuous" | "paged";
type PdfSpreadMode = "single" | "double" | "cover";
type Rotation = 0 | 90 | 180 | 270;

function buildPdfSpreads(
  totalPages: number,
  spreadMode: PdfSpreadMode,
): number[][] {
  if (totalPages <= 1 || spreadMode === "single") {
    return Array.from({ length: totalPages }, (_, i) => [i + 1]);
  }
  const groups: number[][] = [];
  let cursor = 1;
  if (spreadMode === "cover") {
    groups.push([1]);
    cursor = 2;
  }
  while (cursor <= totalPages) {
    if (cursor + 1 <= totalPages) {
      groups.push([cursor, cursor + 1]);
      cursor += 2;
    } else {
      groups.push([cursor]);
      cursor += 1;
    }
  }
  return groups;
}

export function PageRail({
  assets,
  asset,
  annotations,
  choose,
  pdfPage = 1,
  onPdfPageChange,
  children,
}: {
  assets: Asset[];
  asset: Asset;
  annotations: Note[];
  choose: (id: string) => void;
  pdfPage?: number;
  onPdfPageChange?: (page: number) => void;
  children?: ReactNode;
}) {
  const activeLatest = asset.versions.at(-1);
  const activePdfPages =
    asset.mediaType === "pdf" ? (activeLatest?.pages ?? null) : null;

  return (
    <nav aria-label="Pages" className="page-rail">
      <h2>
        Pages <span>{assets.length}</span>
      </h2>
      <div className="thumbs" aria-label="Page thumbnails">
        {assets.map((item, i) => {
          const latest = item.versions.at(-1);
          const count = annotations.filter(
            (n) => n.status === "open" && n.assetVersionId === latest?.id,
          ).length;
          return (
            <button
              key={item.id}
              className="page-item"
              title={latest?.fileName ?? item.title}
              aria-current={asset === item ? "page" : undefined}
              disabled={!latest}
              onClick={() => {
                if (!latest) return;
                choose(latest.id);
                onPdfPageChange?.(1);
              }}
            >
              {latest && item.mediaType === "video" ? (
                <span className="cut-icon" title="Video preview ready">
                  <Video size={22} />
                  Video
                </span>
              ) : latest && item.mediaType === "website" ? (
                <span
                  className="cut-icon"
                  title={latest.websiteUrl ?? item.title}
                >
                  <Globe size={22} />
                  Website
                </span>
              ) : latest ? (
                <Image
                  src={latest.previewUrl}
                  alt=""
                  unoptimized
                  width={72}
                  height={60}
                />
              ) : (
                <span className="cut-icon">
                  <FileText size={20} />
                  File
                </span>
              )}
              <span>
                {item.mediaType === "image" && (
                  <span className="sr-only">Image </span>
                )}
                {item.mediaType === "pdf" && (
                  <span className="sr-only">PDF </span>
                )}
                {item.mediaType === "website" && (
                  <span className="sr-only">Website </span>
                )}
                Page {i + 1} · v{latest?.versionNumber}
                {item.mediaType === "pdf" && (latest?.pageCount ?? 1) > 1
                  ? ` (${latest?.pageCount}p)`
                  : ""}
              </span>
              {count > 0 && (
                <b aria-label={count + " open comments"}>{count}</b>
              )}
            </button>
          );
        })}
      </div>

      {activePdfPages && activePdfPages.length > 1 && onPdfPageChange && (
        <div className="pdf-strip" aria-label="PDF pages">
          <div className="pdf-strip-label mono">
            PDF {pdfPage}/{activePdfPages.length}
          </div>
          {activePdfPages.map((pg) => {
            const pageOpenCount = annotations.filter(
              (n) =>
                n.status === "open" &&
                n.assetVersionId === activeLatest?.id &&
                (n.pageNumber ?? 1) === pg.pageNumber,
            ).length;
            return (
              <button
                key={pg.pageNumber}
                type="button"
                className="page-item pdf-page-item"
                aria-current={pdfPage === pg.pageNumber ? "page" : undefined}
                onClick={() => onPdfPageChange(pg.pageNumber)}
              >
                <Image
                  src={pg.previewUrl}
                  alt=""
                  unoptimized
                  width={60}
                  height={76}
                />
                <span className="mono">
                  Page {pg.pageNumber} / {activePdfPages.length}
                </span>
                {pageOpenCount > 0 && (
                  <b
                    aria-label={`${pageOpenCount} open comments on page ${pg.pageNumber}`}
                  >
                    {pageOpenCount}
                  </b>
                )}
              </button>
            );
          })}
        </div>
      )}
      {children}
    </nav>
  );
}

const markupTools: { id: MarkupTool; label: string; Icon: typeof MapPin }[] = [
  { id: "pin", label: "Pin", Icon: MapPin },
  { id: "rect", label: "Rectangle", Icon: Square },
  { id: "arrow", label: "Arrow", Icon: ArrowUpRight },
  { id: "freehand", label: "Freehand", Icon: Pencil },
];

export function ProofStage({
  assets,
  asset,
  version,
  choose,
  media,
  player,
  compare,
  toggleCompare,
  children,
  onFeedback,
  pdfPage = 1,
  onPdfPageChange,
  markupTool = "pin",
  onMarkupToolChange,
  onCancelDraft,
  websiteViewport = "desktop",
  onWebsiteViewportChange,
  allVersionNotes,
}: {
  assets: Asset[];
  asset: Asset;
  version: Version;
  choose: (id: string) => void;
  media: CanvasProps;
  player: Ref<Player>;
  compare: boolean;
  toggleCompare: () => void;
  children?: ReactNode;
  onFeedback?: () => void;
  pdfPage?: number;
  onPdfPageChange?: (page: number) => void;
  markupTool?: MarkupTool;
  onMarkupToolChange?: (tool: MarkupTool) => void;
  onCancelDraft?: () => void;
  websiteViewport?: ViewportMode;
  onWebsiteViewportChange?: (viewport: ViewportMode) => void;
  allVersionNotes?: Note[];
}) {
  const stageRef = useRef<HTMLElement>(null);
  const details = useRef<HTMLDialogElement>(null);
  const settingsWrap = useRef<HTMLDivElement>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pdfFlow, setPdfFlow] = useState<PdfFlowMode>("paged");
  const [pdfSpread, setPdfSpread] = useState<PdfSpreadMode>("single");
  const [rotation, setRotation] = useState<Rotation>(0);
  const [zoom, setZoom] = useState(1);
  const room = useRoom();
  const update = room?.update;
  const view = room?.leader?.view;
  const proof = useRef<HTMLDivElement>(null);
  useEffect(() => {
    update?.({
      view: { page: pdfPage, zoom, rotation, flow: pdfFlow, spread: pdfSpread },
      cursor: null,
    });
  }, [update, pdfPage, zoom, rotation, pdfFlow, pdfSpread]);
  useEffect(() => {
    if (!view) return;
    const frame = requestAnimationFrame(() => {
      setZoom(view.zoom);
      setRotation(view.rotation);
      setPdfFlow(view.flow);
      setPdfSpread(view.spread);
      if (pdfPage !== view.page && !media.draft) onPdfPageChange?.(view.page);
      const el = proof.current;
      if (el) {
        el.scrollLeft = view.pan.x * (el.scrollWidth - el.clientWidth);
        el.scrollTop = view.pan.y * (el.scrollHeight - el.clientHeight);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    view,
    pdfPage,
    onPdfPageChange,
    media.draft,
    zoom,
    rotation,
    pdfFlow,
    pdfSpread,
  ]);
  const [hideMarkers, setHideMarkers] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [websiteMode, setWebsiteMode] = useState<"browse" | "annotate">(
    media.readOnly ? "browse" : "annotate",
  );

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        settingsWrap.current &&
        !settingsWrap.current.contains(e.target as Node)
      ) {
        setSettingsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [settingsOpen]);

  const index = assets.indexOf(asset);
  const isPdf = asset.mediaType === "pdf";
  const isWebsite = asset.mediaType === "website";
  const pdfTotal = isPdf ? (version.pageCount ?? 1) : 1;
  const activePdfUrl = isPdf
    ? (version.pages?.find((p) => p.pageNumber === pdfPage)?.previewUrl ??
      version.previewUrl)
    : media.url;
  const versionNotes = allVersionNotes ?? media.notes;
  const visibleNotes = isPdf
    ? versionNotes.filter((n) => (n.pageNumber ?? 1) === pdfPage)
    : versionNotes;

  const spreads = buildPdfSpreads(pdfTotal, pdfSpread);
  const currentSpreadIndex = Math.max(
    0,
    spreads.findIndex((g) => g.includes(pdfPage)),
  );
  const currentSpread = spreads[currentSpreadIndex] ?? [pdfPage];

  function stepAsset(by: number) {
    const next = assets[index + by]?.versions.at(-1);
    if (next) {
      choose(next.id);
      onPdfPageChange?.(1);
    }
  }

  function stepHeader(by: number) {
    if (isPdf && pdfTotal > 1 && onPdfPageChange && pdfFlow === "paged") {
      const targetSpread = spreads[currentSpreadIndex + by];
      if (targetSpread?.[0]) {
        onPdfPageChange(targetSpread[0]);
        return;
      }
    }
    stepAsset(by);
  }

  function rotateBy(delta: 90 | -90) {
    setRotation((prev) => ((prev + delta + 360) % 360) as Rotation);
  }

  async function toggleFullscreen() {
    setSettingsOpen(false);
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      await el.requestFullscreen().catch(() => setIsFullscreen((f) => !f));
    } else {
      setIsFullscreen((f) => !f);
    }
  }

  const prevDisabled =
    isPdf && pdfTotal > 1 && pdfFlow === "paged"
      ? currentSpreadIndex <= 0 && index === 0
      : !index;
  const nextDisabled =
    isPdf && pdfTotal > 1 && pdfFlow === "paged"
      ? currentSpreadIndex >= spreads.length - 1 && index === assets.length - 1
      : index === assets.length - 1;

  const showMarkupTools =
    !media.readOnly &&
    !compare &&
    asset.mediaType !== "video" &&
    (!isWebsite || websiteMode === "annotate") &&
    Boolean(onMarkupToolChange);

  return (
    <section
      ref={stageRef}
      className={`stage pp-media-stage ${isFullscreen ? "stage-fullscreen" : ""}`}
      aria-label="Artwork"
    >
      <div className="stage-tools">
        <div className="step">
          <button
            aria-label="Previous page"
            disabled={prevDisabled}
            onClick={() => stepHeader(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <strong>
            {isPdf && pdfTotal > 1
              ? currentSpread.length > 1 && pdfFlow === "paged"
                ? `Pages ${currentSpread[0]}–${currentSpread[1]} / ${pdfTotal}`
                : `Page ${pdfPage} / ${pdfTotal}`
              : `Page ${index + 1} of ${assets.length}`}
          </strong>
          <button
            aria-label="Next page"
            disabled={nextDisabled}
            onClick={() => stepHeader(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <span
          className="asset-short"
          title={version.websiteUrl ?? version.fileName ?? asset.title}
        >
          {(version.fileName ?? asset.title)
            .replace(/\.[^.]+$/, "")
            .replaceAll(/[-_]/g, " ")}
        </span>
        <VersionTimeline asset={asset} version={version} choose={choose} />
        {asset.versions.length > 1 && (
          <button
            title="Compare versions"
            aria-pressed={compare}
            onClick={toggleCompare}
          >
            <Columns2 size={16} />
            {compare ? "Back to feedback" : "Compare versions"}
          </button>
        )}
        <button
          title="File details"
          aria-label="File details"
          onClick={() => details.current?.showModal()}
        >
          <Info size={17} />
        </button>
        {onFeedback && (
          <button
            className="mobile-feedback"
            aria-haspopup="dialog"
            onClick={onFeedback}
          >
            <MessageSquare size={15} />
            Feedback ({visibleNotes.length})
          </button>
        )}
      </div>

      <dialog ref={details} aria-label="File details">
        <div className="bar">
          <h2>File details</h2>
          <button
            aria-label="Close file details"
            onClick={() => details.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <strong>
          Page {index + 1} · v{version.versionNumber}
          {isPdf && pdfTotal > 1 ? ` · PDF Page ${pdfPage}/${pdfTotal}` : ""}
        </strong>
        <p>{version.websiteUrl ?? version.fileName ?? asset.title}</p>
        <p className="mono text-xs mt-2">
          {version.width} × {version.height} px{" "}
          {version.sizeBytes && ` · ${Math.ceil(version.sizeBytes / 1024)} KB`}
        </p>
      </dialog>

      <Participants />
      <div
        id="proof"
        ref={proof}
        onScroll={(e) => {
          const el = e.currentTarget;
          const fraction = (offset: number, max: number) =>
            Math.min(1, Math.max(0, offset / Math.max(1, max)));
          update?.({
            view: {
              pan: {
                x: fraction(el.scrollLeft, el.scrollWidth - el.clientWidth),
                y: fraction(el.scrollTop, el.scrollHeight - el.clientHeight),
              },
            },
          });
        }}
      >
        {compare ? (
          <VersionComparison
            asset={asset}
            current={version}
            url={(v) =>
              isPdf
                ? (v.pages?.find((p) => p.pageNumber === pdfPage)?.previewUrl ??
                  v.previewUrl)
                : v.previewUrl
            }
          />
        ) : asset.mediaType === "video" ? (
          <VideoReviewPlayer
            durationMs={version.durationMs ?? 0}
            key={version.id}
            ref={player}
            {...media}
          />
        ) : isWebsite && version.websiteUrl && version.webFrameUrl ? (
          <WebsiteProofCanvas
            key={version.id}
            websiteUrl={version.websiteUrl}
            webFrameUrl={version.webFrameUrl}
            previewUrl={version.previewUrl}
            notes={versionNotes}
            selected={media.selected}
            select={media.select}
            place={media.place}
            draft={media.draft}
            readOnly={media.readOnly}
            tool={markupTool}
            hideMarkers={hideMarkers}
            zoom={zoom}
            viewport={websiteViewport}
            onViewportChange={(vp) => onWebsiteViewportChange?.(vp)}
            mode={websiteMode}
            onModeChange={setWebsiteMode}
          />
        ) : isPdf && (pdfFlow === "continuous" || currentSpread.length > 1) ? (
          <div className="pdf-pages-flow">
            {(pdfFlow === "continuous" ? spreads : [currentSpread]).map(
              (group, gIdx) => (
                <div
                  key={`spread-${gIdx}`}
                  className={`pdf-spread-row ${group.length > 1 ? "is-double" : "is-single"}`}
                >
                  {group.map((pgNum) => {
                    const pageUrl =
                      version.pages?.find((p) => p.pageNumber === pgNum)
                        ?.previewUrl ?? version.previewUrl;
                    const pageNotes = versionNotes.filter(
                      (n) => (n.pageNumber ?? 1) === pgNum,
                    );
                    const pageDraft =
                      media.draft &&
                      (media.draft.pageNumber ?? pdfPage) === pgNum
                        ? media.draft
                        : null;
                    return (
                      <div key={pgNum} className="pdf-flow-card">
                        <MediaPinCanvas
                          {...media}
                          url={pageUrl}
                          notes={pageNotes}
                          draft={pageDraft}
                          pageNumber={pgNum}
                          tool={markupTool}
                          rotation={rotation}
                          hideMarkers={hideMarkers}
                          zoom={zoom}
                        />
                        <span className="pdf-flow-caption mono">
                          Page {pgNum} of {pdfTotal}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ),
            )}
          </div>
        ) : (
          <MediaPinCanvas
            key={`${version.id}-p${pdfPage}`}
            {...media}
            url={activePdfUrl}
            notes={visibleNotes}
            pageNumber={isPdf ? pdfPage : undefined}
            tool={markupTool}
            rotation={rotation}
            hideMarkers={hideMarkers}
            zoom={zoom}
          />
        )}
      </div>

      {!compare && asset.mediaType !== "video" && (
        <div className="markup-toolbar-wrap">
          <div className="viewer-controls-dock">
            <div ref={settingsWrap} className="relative">
              <button
                type="button"
                className="viewer-icon-btn"
                aria-label="Viewer settings"
                title="Viewer settings"
                aria-expanded={settingsOpen}
                aria-haspopup="menu"
                onClick={() => setSettingsOpen((o) => !o)}
              >
                <Settings size={16} />
              </button>
              {settingsOpen && (
                <div
                  role="menu"
                  aria-label="Viewer display options"
                  className="viewer-popover"
                >
                  {isPdf && (
                    <>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={pdfFlow === "continuous"}
                        className={pdfFlow === "continuous" ? "is-active" : ""}
                        onClick={() => {
                          setPdfFlow("continuous");
                          setSettingsOpen(false);
                        }}
                      >
                        <ScrollText size={16} />
                        <span>Continuous Page</span>
                      </button>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={pdfFlow === "paged"}
                        className={pdfFlow === "paged" ? "is-active" : ""}
                        onClick={() => {
                          setPdfFlow("paged");
                          setSettingsOpen(false);
                        }}
                      >
                        <File size={16} />
                        <span>Page By Page</span>
                      </button>
                      <hr />
                    </>
                  )}
                  {!isWebsite && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => rotateBy(90)}
                      >
                        <RotateCw size={16} />
                        <span>Rotate Clockwise</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => rotateBy(-90)}
                      >
                        <RotateCcw size={16} />
                        <span>Rotate Counterclockwise</span>
                      </button>
                    </>
                  )}
                  {isPdf && (
                    <>
                      <hr />
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={pdfSpread === "single"}
                        className={pdfSpread === "single" ? "is-active" : ""}
                        onClick={() => {
                          setPdfSpread("single");
                          setSettingsOpen(false);
                        }}
                      >
                        <FileText size={16} />
                        <span>Single Page</span>
                      </button>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={pdfSpread === "double"}
                        className={pdfSpread === "double" ? "is-active" : ""}
                        onClick={() => {
                          setPdfSpread("double");
                          setSettingsOpen(false);
                        }}
                      >
                        <BookOpen size={16} />
                        <span>Double Page</span>
                      </button>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={pdfSpread === "cover"}
                        className={pdfSpread === "cover" ? "is-active" : ""}
                        onClick={() => {
                          setPdfSpread("cover");
                          setSettingsOpen(false);
                        }}
                      >
                        <BookOpenCheck size={16} />
                        <span>Cover Facing Page</span>
                      </button>
                    </>
                  )}
                  <hr />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void toggleFullscreen()}
                  >
                    {isFullscreen ? (
                      <Minimize2 size={16} />
                    ) : (
                      <Maximize2 size={16} />
                    )}
                    <span>
                      {isFullscreen ? "Exit Full Screen" : "Enter Full Screen"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div
              className="viewer-zoom-group"
              role="group"
              aria-label="Zoom controls"
            >
              <button
                type="button"
                className="viewer-icon-btn"
                aria-label="Zoom out"
                title="Zoom out"
                disabled={zoom <= 0.5}
                onClick={() =>
                  setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
              >
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                className="viewer-zoom-reset mono"
                title="Reset zoom"
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="viewer-icon-btn"
                aria-label="Zoom in"
                title="Zoom in"
                disabled={zoom >= 2}
                onClick={() =>
                  setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))
                }
              >
                <ZoomIn size={15} />
              </button>
            </div>

            {showMarkupTools && onMarkupToolChange && (
              <div
                className="markup-toolbar"
                role="toolbar"
                aria-label="Annotation markup tools"
              >
                {markupTools.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={markupTool === id}
                    onClick={() => onMarkupToolChange(id)}
                  >
                    <Icon size={15} />
                    <span>{label}</span>
                  </button>
                ))}
                {media.draft && onCancelDraft && (
                  <>
                    <button
                      type="button"
                      aria-label="Undo markup"
                      title="Undo markup"
                      onClick={onCancelDraft}
                    >
                      <Undo2 size={15} />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel markup"
                      title="Cancel markup"
                      onClick={onCancelDraft}
                    >
                      <X size={15} />
                      <span>Cancel</span>
                    </button>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={hideMarkers}
              className="viewer-markers-toggle"
              onClick={() => setHideMarkers((h) => !h)}
            >
              {hideMarkers ? <EyeOff size={15} /> : <Eye size={15} />}
              <span>Hide markers</span>
            </button>
          </div>
        </div>
      )}

      <div className="canvas-footer">
        {!media.readOnly && !compare && asset.mediaType !== "video" && (
          <span>
            <MapPin size={14} />
            {isWebsite
              ? websiteMode === "browse"
                ? "Browse mode active — switch to Annotate to drop pins"
                : markupTool === "pin"
                  ? "Click anywhere on the webpage to pin a comment"
                  : `Drag on the webpage to draw a ${markupTool}`
              : markupTool === "pin"
                ? "Tap the artwork to pin a comment"
                : `Drag on the artwork to draw a ${markupTool}`}
          </span>
        )}
        {children}
      </div>
    </section>
  );
}
