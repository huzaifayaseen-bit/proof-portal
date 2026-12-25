"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRoom } from "./LiveRoom";
import Image from "next/image";
import type { MarkupData } from "@/domain/validation/review";

export type MarkupTool = "pin" | "rect" | "arrow" | "freehand";

export type ViewportMode = "desktop" | "tablet" | "mobile";

export type Point = {
  operation?: string;
  xPercent?: number;
  yPercent?: number;
  timestampMs?: number;
  pageNumber?: number;
  viewport?: ViewportMode;
  markupKind?: MarkupTool;
  markupData?: MarkupData;
};

export type FeedbackAuthor = {
  authorName: string;
  authorType: "client" | "studio";
};

export type Note = FeedbackAuthor & {
  id: string;
  pinNumber: number;
  assetVersionId: string;
  xPercent: number | null;
  yPercent: number | null;
  timestampMs: number | null;
  pageNumber?: number;
  viewport?: ViewportMode | null;
  markupKind?: MarkupTool;
  markupData?: MarkupData | null;
  visibility?: "public" | "internal";
  assigneeUserId?: string | null;
  assigneeName?: string | null;
  dueDate?: string | null;
  body: string;
  status: "resolved" | "open";
  replies: (FeedbackAuthor & { id: string; body: string })[];
};

export type CanvasProps = {
  url: string;
  notes: Note[];
  selected: string;
  select: (note: Note) => void;
  place: (point: Point) => void;
  draft: Point | null;
  readOnly?: boolean | undefined;
  tool?: MarkupTool | undefined;
  rotation?: (0 | 90 | 180 | 270) | undefined;
  hideMarkers?: boolean | undefined;
  zoom?: number | undefined;
  pageNumber?: number | undefined;
  frame?: { time: number; draw: boolean; video: React.ReactNode };
};

function renderMarkupShape(
  data: MarkupData,
  key: string,
  stroke: string,
  opacity = 1,
) {
  const halo = "rgba(15, 17, 21, 0.72)";
  if (data.kind === "rect") {
    const x = data.x * 100;
    const y = data.y * 100;
    const w = data.w * 100;
    const h = data.h * 100;
    return (
      <g key={key} opacity={opacity}>
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill="none"
          stroke={halo}
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          rx={0.4}
        />
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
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
    const a1x = x2 - headLen * Math.cos(angle - Math.PI / 6);
    const a1y = y2 - headLen * Math.sin(angle - Math.PI / 6);
    const a2x = x2 - headLen * Math.cos(angle + Math.PI / 6);
    const a2y = y2 - headLen * Math.sin(angle + Math.PI / 6);
    const d = `M ${x1} ${y1} L ${x2} ${y2} M ${a1x} ${a1y} L ${x2} ${y2} L ${a2x} ${a2y}`;
    return (
      <g
        key={key}
        opacity={opacity}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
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

export function MediaPinCanvas({
  url,
  notes,
  selected,
  select,
  place,
  draft,
  readOnly = false,
  tool = "pin",
  rotation = 0,
  hideMarkers = false,
  zoom = 1,
  pageNumber,
  frame,
}: CanvasProps) {
  const helpId = useId();
  const [state, set] = useState("loading");
  const [cursor, move] = useState<{ x: number; y: number } | null>(null);
  const [drawing, setDrawing] = useState<MarkupData | null>(null);
  const room = useRoom();
  const update = room?.update;
  const peers =
    room?.peers.filter(
      (p) =>
        p.status === "active" &&
        p.view.page === (pageNumber ?? 1) &&
        Math.abs(p.view.time - (frame?.time ?? 0)) < 350,
    ) ?? [];
  const hadPreview = useRef(false);
  useEffect(() => {
    const preview =
      drawing ??
      draft?.markupData ??
      (draft?.xPercent != null && draft.yPercent != null
        ? { kind: "pin" as const, x: draft.xPercent, y: draft.yPercent }
        : null);
    if (!preview && !hadPreview.current) return;
    hadPreview.current = !!preview;
    update?.({ preview, view: { page: pageNumber ?? 1 } });
  }, [drawing, draft, update, pageNumber]);
  useEffect(() => () => update?.({ preview: null, cursor: null }), [update]);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const clamp = (n: number) => Math.max(0, Math.min(n, 1));

  function pointFromEvent(el: Element, clientX: number, clientY: number) {
    const r = el.getBoundingClientRect();
    const rx = clamp((clientX - r.left) / Math.max(1, r.width));
    const ry = clamp((clientY - r.top) / Math.max(1, r.height));
    if (rotation === 90) return { x: ry, y: clamp(1 - rx) };
    if (rotation === 180) return { x: clamp(1 - rx), y: clamp(1 - ry) };
    if (rotation === 270) return { x: clamp(1 - ry), y: rx };
    return { x: rx, y: ry };
  }

  function placePoint(pt: Point) {
    place(pageNumber !== undefined ? { ...pt, pageNumber } : pt);
  }

  const transformStyle =
    rotation !== 0 || zoom !== 1
      ? {
          transform:
            `${zoom !== 1 ? `scale(${zoom}) ` : ""}${rotation !== 0 ? `rotate(${rotation}deg)` : ""}`.trim(),
          transformOrigin: "center center",
        }
      : undefined;

  return (
    <div
      className="pin-surface"
      style={transformStyle}
      onPointerMove={(e) =>
        update?.({
          cursor: pointFromEvent(e.currentTarget, e.clientX, e.clientY),
          view: { page: pageNumber ?? 1 },
        })
      }
      onPointerLeave={() => update?.({ cursor: null })}
    >
      <span hidden id={helpId}>
        Use arrow keys to position the pin, then press Enter.
      </span>
      {state === "failed" && (
        <p role="alert">Preview unavailable. Refresh the page to retry.</p>
      )}
      {frame ? (
        frame.video
      ) : (
        <Image
          loading="eager"
          fetchPriority="high"
          onLoad={() => set("ready")}
          onError={() => set("failed")}
          alt="Watermarked proof"
          src={url}
          unoptimized
          width={1920}
          height={1080}
          className={
            "artwork " +
            (state === "loading" ? "bg-line motion-safe:animate-pulse" : "")
          }
        />
      )}

      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {!hideMarkers &&
          notes.map((n) =>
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
        {!hideMarkers &&
          peers.map((p) =>
            p.preview && p.preview.kind !== "pin"
              ? renderMarkupShape(p.preview, p.id, p.color, 0.9)
              : null,
          )}
      </svg>
      {!hideMarkers &&
        peers.map((p) => (
          <span key={p.id} aria-hidden="true" className="live-layer">
            {p.preview?.kind === "pin" && (
              <i
                className="live-pin"
                style={{
                  background: p.color,
                  left: p.preview.x * 100 + "%",
                  top: p.preview.y * 100 + "%",
                }}
              >
                +
              </i>
            )}
            {p.cursor && (
              <span
                className="live-cursor"
                style={{
                  left: p.cursor.x * 100 + "%",
                  top: p.cursor.y * 100 + "%",
                  color: p.color,
                  transform:
                    "rotate(" + -rotation + "deg) scale(" + 1 / zoom + ")",
                }}
              >
                <svg width="19" height="22" viewBox="0 0 19 22">
                  <path
                    d="M1 1L17 12L10 13L6 20Z"
                    fill="currentColor"
                    stroke="white"
                    strokeWidth="1.5"
                  />
                </svg>
                <b style={{ background: p.color }}>{p.name}</b>
              </span>
            )}
          </span>
        ))}

      {!readOnly && (!frame || frame.draw) && tool === "pin" && (
        <button
          disabled={!frame && state !== "ready"}
          aria-label="Place pin"
          className="absolute inset-0 cursor-crosshair!"
          aria-describedby={helpId}
          onBlur={() => move(null)}
          onKeyDown={(e) => {
            const dx =
              Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
            const dy =
              Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
            if (!dx && !dy) return;
            e.preventDefault();
            move({
              x: clamp((cursor?.x ?? 0.5) + dx * 0.02),
              y: clamp((cursor?.y ?? 0.5) + dy * 0.02),
            });
          }}
          onClick={(e) => {
            const pt = e.detail
              ? pointFromEvent(e.currentTarget, e.clientX, e.clientY)
              : (cursor ?? { x: 0.5, y: 0.5 });
            move(null);
            placePoint({
              xPercent: pt.x,
              yPercent: pt.y,
              markupKind: "pin",
            });
          }}
        />
      )}

      {!readOnly && (!frame || frame.draw) && tool !== "pin" && (
        <div
          role="application"
          aria-label={`Draw ${tool} markup`}
          className="absolute inset-0 cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (!frame && state !== "ready") return;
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
                if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.006) {
                  return prev;
                }
                const next = [...prev.points, pt].slice(-250);
                return { kind: "freehand", points: next };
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
              placePoint({
                xPercent: shape.x,
                yPercent: shape.y,
                markupKind: "rect",
                markupData: shape,
              });
            } else if (shape.kind === "arrow") {
              if (Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) < 0.01)
                return;
              placePoint({
                xPercent: shape.x1,
                yPercent: shape.y1,
                markupKind: "arrow",
                markupData: shape,
              });
            } else if (shape.points.length >= 2) {
              placePoint({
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
        notes.map((n) => (
          <button
            key={n.id}
            aria-label={"Comment " + n.pinNumber}
            aria-pressed={selected === n.id}
            onClick={() => select(n)}
            className={
              "proof-pin" + (n.status === "resolved" ? " resolved" : "")
            }
            style={{
              left: n.xPercent! * 100 + "%",
              top: n.yPercent! * 100 + "%",
              transform: rotation
                ? `translate(-50%, -50%) rotate(${-rotation}deg)`
                : undefined,
            }}
          >
            {n.pinNumber}
          </button>
        ))}
      {cursor && (
        <span
          aria-hidden="true"
          className="proof-pin pointer-events-none"
          style={{ left: cursor.x * 100 + "%", top: cursor.y * 100 + "%" }}
        >
          +
        </span>
      )}
      {draft && (
        <span
          className="proof-pin"
          style={{
            left: draft.xPercent! * 100 + "%",
            top: draft.yPercent! * 100 + "%",
          }}
        >
          +
        </span>
      )}
    </div>
  );
}
