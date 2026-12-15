"use client";
import { useState } from "react";
import Image from "next/image";
export type Point = {
  xPercent?: number;
  yPercent?: number;
  timestampMs?: number;
};
export type Note = {
  id: string;
  pinNumber: number;
  assetVersionId: string;
  xPercent: number | null;
  yPercent: number | null;
  timestampMs: number | null;
  authorName: string;
  body: string;
  status: "resolved" | "open";
  replies: { id: string; authorName: string; body: string }[];
};
export type CanvasProps = {
  url: string;
  notes: Note[];
  selected: string;
  select: (note: Note) => void;
  place: (point: Point) => void;
  draft: Point | null;
};
export function MediaPinCanvas({
  url,
  notes,
  selected,
  select,
  place,
  draft,
}: CanvasProps) {
  const [state, set] = useState("loading");
  return (
    <div className="relative">
      {state === "failed" && (
        <p role="alert">Preview unavailable. Refresh the page to retry.</p>
      )}
      <Image
        loading="eager"
        onLoad={() => set("ready")}
        onError={() => set("failed")}
        alt="Watermarked proof"
        src={url}
        unoptimized
        width={1920}
        height={1080}
        className={
          "w-full h-auto rounded-lg " +
          (state === "loading" ? "bg-line motion-safe:animate-pulse" : "")
        }
      />
      <button
        disabled={state !== "ready"}
        aria-label="Place pin"
        className="absolute inset-0 cursor-crosshair!"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const clamp = (n: number) => Math.max(0, Math.min(n, 1));
          place({
            xPercent: e.detail ? clamp((e.clientX - r.left) / r.width) : 0.5,
            yPercent: e.detail ? clamp((e.clientY - r.top) / r.height) : 0.5,
          });
        }}
      />
      {notes.map((n) => (
        <button
          key={n.id}
          aria-label={"Comment " + n.pinNumber}
          aria-pressed={selected === n.id}
          onClick={() => select(n)}
          className="proof-pin"
          style={{
            left: n.xPercent! * 100 + "%",
            top: n.yPercent! * 100 + "%",
          }}
        >
          {n.pinNumber}
        </button>
      ))}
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
