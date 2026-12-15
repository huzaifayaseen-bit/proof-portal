"use client";
import { useState, useRef, useImperativeHandle, type Ref } from "react";
import type { CanvasProps } from "./MediaPinCanvas";
export type Player = { seek: (ms: number) => void };
export function VideoReviewPlayer({
  url,
  notes,
  selected,
  select,
  place,
  ref,
}: CanvasProps & { ref: Ref<Player> }) {
  const [state, set] = useState("loading");
  const video = useRef<HTMLVideoElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      seek(ms) {
        const v = video.current;
        if (v) {
          v.pause();
          v.currentTime = ms / 1000;
        }
      },
    }),
    [],
  );
  return (
    <>
      {state === "failed" && (
        <p role="alert">Video unavailable. Refresh the page to retry.</p>
      )}
      <video
        preload="metadata"
        onLoadedMetadata={() => set("ready")}
        onError={() => set("failed")}
        ref={video}
        controls
        playsInline
        className="w-full rounded-lg bg-ink"
        src={url}
      />
      <div className="flex flex-wrap items-center gap-3 my-3">
        <button
          disabled={state !== "ready"}
          className="btn"
          onClick={() => {
            const v = video.current!;
            v.pause();
            place({ timestampMs: Math.round(v.currentTime * 1000) });
          }}
        >
          Comment at current time
        </button>
        {notes.map((n) => (
          <button
            className={selected === n.id ? "selected px-2" : "px-2"}
            key={n.id}
            onClick={() => select(n)}
          >
            #{n.pinNumber} · {(n.timestampMs! / 1000).toFixed(2)}s
          </button>
        ))}
      </div>
    </>
  );
}
