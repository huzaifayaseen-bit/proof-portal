"use client";
import { useRef, useState } from "react";
import {
  ExternalLink,
  Globe,
  Monitor,
  MousePointerClick,
  Smartphone,
  Tablet,
  Camera,
  MessageSquarePlus,
} from "lucide-react";
import {
  MediaPinCanvas,
  type MarkupTool,
  type Note,
  type Point,
  type ViewportMode,
} from "./MediaPinCanvas";
import type { MarkupData } from "@/domain/validation/review";

const VIEWPORT_WIDTHS: Record<ViewportMode, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "390px",
};

function renderMarkupShape(
  data: MarkupData,
  key: string,
  stroke: string,
  opacity = 1,
) {
  const halo = "rgba(15, 17, 21, 0.72)";
  if (data.kind === "rect") {
    return (
      <g key={key} opacity={opacity}>
        <rect
          x={data.x * 100}
          y={data.y * 100}
          width={data.w * 100}
          height={data.h * 100}
          fill="none"
          stroke={halo}
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          rx={0.4}
        />
        <rect
          x={data.x * 100}
          y={data.y * 100}
          width={data.w * 100}
          height={data.h * 100}
          fill="none"
          stroke={stroke}
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
          rx={0.4}
        />
      </g>
    );
  }
  if (data.kind === "arrow") {
    const x1 = data.x1 * 100;
    const y1 = data.y1 * 100;
    const x2 = data.x2 * 100;
    const y2 = data.y2 * 100;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 2.6;
    const d = `M ${x1} ${y1} L ${x2} ${y2} M ${x2 - headLen * Math.cos(angle - Math.PI / 6)} ${y2 - headLen * Math.sin(angle - Math.PI / 6)} L ${x2} ${y2} L ${x2 - headLen * Math.cos(angle + Math.PI / 6)} ${y2 - headLen * Math.sin(angle + Math.PI / 6)}`;
    return (
      <g key={key} opacity={opacity} strokeLinecap="round" strokeLinejoin="round">
        <path
          d={d}
          fill="none"
          stroke={halo}
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
        />
      </g>
    );
  }
  const d = data.points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x * 100} ${pt.y * 100}`)
    .join(" ");
  return (
    <g key={key} opacity={opacity} strokeLinecap="round" strokeLinejoin="round">
      <path
        d={d}
        fill="none"
        stroke={halo}
        strokeWidth={5}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

export function WebsiteProofCanvas({
  websiteUrl,
  webFrameUrl,
  previewUrl,
  notes,
  selected,
  select,
  place,
  draft,
  readOnly = false,
  tool = "pin",
  hideMarkers = false,
  zoom = 1,
  viewport,
  onViewportChange,
  mode,
  onModeChange,
}: {
  websiteUrl: string;
  webFrameUrl: string;
  previewUrl: string;
  notes: Note[];
  selected: string;
  select: (note: Note) => void;
  place: (point: Point) => void;
  draft: Point | null;
  readOnly?: boolean | undefined;
  tool?: MarkupTool | undefined;
  hideMarkers?: boolean | undefined;
  zoom?: number | undefined;
  viewport: ViewportMode;
  onViewportChange: (v: ViewportMode) => void;
  mode: "browse" | "annotate";
  onModeChange: (m: "browse" | "annotate") => void;
}) {
  const [renderSource, setRenderSource] = useState<"live" | "snapshot">("live");
  const [drawing, setDrawing] = useState<MarkupData | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const clamp = (n: number) => Math.max(0, Math.min(n, 1));

  function pointFromEvent(el: Element, clientX: number, clientY: number) {
    const r = el.getBoundingClientRect();
    return {
      x: clamp((clientX - r.left) / Math.max(1, r.width)),
      y: clamp((clientY - r.top) / Math.max(1, r.height)),
    };
  }

  const scopedPlace = (pt: Point) => place({ ...pt, viewport });
  const visibleNotes = notes.filter(
    (n) => !n.viewport || n.viewport === viewport,
  );

  return (
    <div className="website-proof-shell">
      <div className="website-proof-bar">
        <div className="website-mode-group" role="group" aria-label="Website interaction mode">
          <button
            type="button"
            aria-pressed={mode === "browse"}
            onClick={() => onModeChange("browse")}
          >
            <MousePointerClick size={14} />
            Browse
          </button>
          <button
            type="button"
            aria-pressed={mode === "annotate"}
            disabled={readOnly}
            onClick={() => onModeChange("annotate")}
          >
            <MessageSquarePlus size={14} />
            Annotate
          </button>
        </div>

        <div className="website-url-pill" title={websiteUrl}>
          <Globe size={13} />
          <span className="truncate mono">{websiteUrl}</span>
          <a
            href={websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open website in new tab"
            title="Open live website"
          >
            <ExternalLink size={13} />
          </a>
        </div>

        <div className="website-viewport-group" role="group" aria-label="Preview viewport">
          <button
            type="button"
            aria-label="Desktop viewport"
            aria-pressed={viewport === "desktop"}
            onClick={() => onViewportChange("desktop")}
          >
            <Monitor size={14} />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            aria-label="Tablet viewport"
            aria-pressed={viewport === "tablet"}
            onClick={() => onViewportChange("tablet")}
          >
            <Tablet size={14} />
            <span>Tablet</span>
          </button>
          <button
            type="button"
            aria-label="Mobile viewport"
            aria-pressed={viewport === "mobile"}
            onClick={() => onViewportChange("mobile")}
          >
            <Smartphone size={14} />
            <span>Mobile</span>
          </button>
        </div>

        <div className="website-viewport-group" role="group" aria-label="Website preview source">
          <button
            type="button"
            aria-pressed={renderSource === "live"}
            onClick={() => setRenderSource("live")}
          >
            <Globe size={13} />
            Live
          </button>
          <button
            type="button"
            aria-pressed={renderSource === "snapshot"}
            onClick={() => setRenderSource("snapshot")}
          >
            <Camera size={13} />
            Snapshot
          </button>
        </div>
      </div>

      {renderSource === "snapshot" ? (
        <div
          className="website-stage-center"
          style={{ maxWidth: VIEWPORT_WIDTHS[viewport] }}
        >
          <MediaPinCanvas
            url={previewUrl}
            notes={visibleNotes}
            selected={selected}
            select={select}
            place={scopedPlace}
            draft={draft}
            readOnly={readOnly || mode === "browse"}
            tool={tool}
            hideMarkers={hideMarkers}
            zoom={zoom}
          />
        </div>
      ) : (
        <div
          className="website-viewport-frame"
          style={{
            width: VIEWPORT_WIDTHS[viewport],
            transform: zoom !== 1 ? `scale(${zoom})` : undefined,
            transformOrigin: "top center",
          }}
        >
          <iframe
            src={webFrameUrl}
            title={`Website review: ${websiteUrl}`}
            sandbox="allow-forms allow-popups"
            className="website-iframe"
            style={{
              pointerEvents: mode === "browse" ? "auto" : "none",
            }}
          />

          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {!hideMarkers &&
              visibleNotes.map((n) =>
                n.markupData
                  ? renderMarkupShape(
                      n.markupData,
                      n.id,
                      selected === n.id
                        ? "#D7F45B"
                        : n.status === "resolved"
                          ? "#8A8D95"
                          : "#F26B1D",
                      n.status === "resolved" ? 0.65 : 1,
                    )
                  : null,
              )}
            {draft?.markupData &&
              renderMarkupShape(draft.markupData, "draft-shape", "#D7F45B", 0.95)}
            {drawing && renderMarkupShape(drawing, "live-draw", "#D7F45B", 0.95)}
          </svg>

          {!readOnly && mode === "annotate" && tool === "pin" && (
            <button
              type="button"
              aria-label="Place pin"
              className="absolute inset-0 cursor-crosshair! bg-transparent border-0"
              onClick={(e) => {
                const pt = pointFromEvent(e.currentTarget, e.clientX, e.clientY);
                scopedPlace({
                  xPercent: pt.x,
                  yPercent: pt.y,
                  markupKind: "pin",
                });
              }}
            />
          )}

          {!readOnly && mode === "annotate" && tool !== "pin" && (
            <div
              role="application"
              aria-label={`Draw ${tool} markup`}
              className="absolute inset-0 cursor-crosshair touch-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const pt = pointFromEvent(e.currentTarget, e.clientX, e.clientY);
                originRef.current = pt;
                if (tool === "rect") {
                  setDrawing({
                    kind: "rect",
                    x: pt.x,
                    y: pt.y,
                    w: 0.002,
                    h: 0.002,
                  });
                } else if (tool === "arrow") {
                  setDrawing({
                    kind: "arrow",
                    x1: pt.x,
                    y1: pt.y,
                    x2: pt.x,
                    y2: pt.y,
                  });
                } else {
                  setDrawing({ kind: "freehand", points: [pt, pt] });
                }
              }}
              onPointerMove={(e) => {
                if (!originRef.current) return;
                const pt = pointFromEvent(e.currentTarget, e.clientX, e.clientY);
                const start = originRef.current;
                if (tool === "rect") {
                  setDrawing({
                    kind: "rect",
                    x: Math.min(start.x, pt.x),
                    y: Math.min(start.y, pt.y),
                    w: Math.max(0.005, Math.abs(pt.x - start.x)),
                    h: Math.max(0.005, Math.abs(pt.y - start.y)),
                  });
                } else if (tool === "arrow") {
                  setDrawing({
                    kind: "arrow",
                    x1: start.x,
                    y1: start.y,
                    x2: pt.x,
                    y2: pt.y,
                  });
                } else {
                  setDrawing((prev) => {
                    if (prev?.kind !== "freehand") return prev;
                    const last = prev.points.at(-1);
                    if (
                      last &&
                      Math.hypot(pt.x - last.x, pt.y - last.y) < 0.006
                    ) {
                      return prev;
                    }
                    return {
                      kind: "freehand",
                      points: [...prev.points, pt].slice(-250),
                    };
                  });
                }
              }}
              onPointerUp={() => {
                if (!originRef.current || !drawing) {
                  originRef.current = null;
                  setDrawing(null);
                  return;
                }
                const shape = drawing;
                originRef.current = null;
                setDrawing(null);
                if (shape.kind === "rect") {
                  if (shape.w < 0.01 && shape.h < 0.01) return;
                  scopedPlace({
                    xPercent: shape.x,
                    yPercent: shape.y,
                    markupKind: "rect",
                    markupData: shape,
                  });
                } else if (shape.kind === "arrow") {
                  if (Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) < 0.01)
                    return;
                  scopedPlace({
                    xPercent: shape.x1,
                    yPercent: shape.y1,
                    markupKind: "arrow",
                    markupData: shape,
                  });
                } else if (shape.points.length >= 2) {
                  scopedPlace({
                    xPercent: shape.points[0]!.x,
                    yPercent: shape.points[0]!.y,
                    markupKind: "freehand",
                    markupData: shape,
                  });
                }
              }}
              onPointerCancel={() => {
                originRef.current = null;
                setDrawing(null);
              }}
            />
          )}

          {!hideMarkers &&
            visibleNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                aria-label={"Comment " + n.pinNumber}
                aria-pressed={selected === n.id}
                onClick={() => select(n)}
                className={
                  "proof-pin" + (n.status === "resolved" ? " resolved" : "")
                }
                style={{
                  left: (n.xPercent ?? 0.5) * 100 + "%",
                  top: (n.yPercent ?? 0.5) * 100 + "%",
                  pointerEvents: "auto",
                }}
              >
                {n.pinNumber}
              </button>
            ))}
          {draft && (
            <span
              className="proof-pin"
              style={{
                left: (draft.xPercent ?? 0.5) * 100 + "%",
                top: (draft.yPercent ?? 0.5) * 100 + "%",
              }}
            >
              +
            </span>
          )}
        </div>
      )}
    </div>
  );
}
