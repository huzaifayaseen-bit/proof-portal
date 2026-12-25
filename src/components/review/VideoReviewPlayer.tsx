"use client";
import {
  useEffect,
  useState,
  useRef,
  useImperativeHandle,
  type Ref,
} from "react";
import { MessageSquarePlus } from "lucide-react";
import {
  MediaPinCanvas,
  type MarkupTool,
  type CanvasProps,
  type Note,
} from "./MediaPinCanvas";
import { useRoom } from "./LiveRoom";
import type { Asset } from "../studio/VersionTimeline";

export function timecode(ms: number) {
  const secs = Math.floor(ms / 1000);
  return [Math.floor(secs / 60), secs % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function CutNotes({
  asset,
  current,
  annotations,
  jump,
}: {
  asset: Asset;
  current: string;
  annotations: Note[];
  jump: (n: Note) => void;
}) {
  if (asset.mediaType !== "video") return null;
  const others = asset.versions
    .filter((v) => v.id !== current)
    .flatMap((v) =>
      annotations
        .filter((n) => n.assetVersionId === v.id && n.timestampMs !== null)
        .map((n) => ({ v, n })),
    );
  if (!others.length) return null;
  return (
    <section className="other-cuts">
      <h3>Feedback on other cuts</h3>
      {others.map(({ n, v }) => (
        <button key={n.id} onClick={() => jump(n)}>
          <strong className="mono">
            v{v.versionNumber} · {timecode(n.timestampMs!)}
          </strong>{" "}
          {n.body}
        </button>
      ))}
    </section>
  );
}
export type Player = { seek: (ms: number) => void };
export function VideoReviewPlayer({
  url,
  notes,
  selected,
  select,
  place,
  draft,
  readOnly = false,
  ref,
  durationMs,
}: CanvasProps & { ref: Ref<Player>; durationMs: number }) {
  const [state, set] = useState("loading");
  const [time, update] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const [draw, setDraw] = useState<MarkupTool | null>(null);
  const room = useRoom();
  const view = room?.leader?.view;
  const updateRoom = room?.update;
  useEffect(() => {
    const el = video.current;
    if (!el || !view || state !== "ready") return;
    if (Math.abs(el.currentTime * 1000 - view.time) > (view.playing ? 450 : 50))
      el.currentTime = view.time / 1000;
    if (!view.playing) el.pause();
    else if (el.paused) void el.play().catch(() => {});
  }, [view, state]);
  function sync(el: HTMLVideoElement) {
    const ms = Math.min(durationMs, Math.round(el.currentTime * 1000));
    update(ms);
    updateRoom?.({ view: { time: ms, playing: !el.paused } });
  }
  function seek(ms: number) {
    const el = video.current;
    if (!el?.readyState) return;
    el.pause();
    el.currentTime = Math.min(ms / 1000, el.duration);
  }
  useImperativeHandle(ref, () => ({ seek }), []);
  return (
    <div className="cut-player">
      {state === "failed" && (
        <div role="alert">
          Cannot play this MP4.{" "}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              set("loading");
              video.current?.load();
            }}
          >
            Retry playback
          </button>
        </div>
      )}
      {state === "loading" && (
        <span role="status" className="video-loading">
          Loading video…
        </span>
      )}
      <MediaPinCanvas
        url={url}
        readOnly={readOnly}
        selected={selected}
        select={select}
        tool={draw ?? "pin"}
        notes={notes.filter(
          (n) =>
            n.xPercent !== null && Math.abs((n.timestampMs ?? 0) - time) < 350,
        )}
        place={(point) => place({ ...point, timestampMs: time })}
        draft={
          draft?.xPercent != null &&
          Math.abs((draft.timestampMs ?? 0) - time) < 350
            ? draft
            : null
        }
        frame={{
          time,
          draw: !!draw,
          video: (
            <video
              preload="auto"
              onLoadedMetadata={() => {
                set("ready");
                const at = notes.find((n) => n.id === selected)?.timestampMs;
                if (at != null) seek(at);
              }}
              onTimeUpdate={(e) => sync(e.currentTarget)}
              onPause={(e) => sync(e.currentTarget)}
              onPlay={(e) => sync(e.currentTarget)}
              onSeeked={(e) => sync(e.currentTarget)}
              onError={() => set("failed")}
              ref={video}
              controls={!draw}
              playsInline
              aria-label="Video proof"
              src={url}
            />
          ),
        }}
      />
      <div className="cue-track" aria-label="Comment markers">
        <div
          style={{
            width: Math.min(100, (time / Math.max(1, durationMs)) * 100) + "%",
          }}
        />
        {notes.map((n) => (
          <button
            type="button"
            key={n.id}
            aria-pressed={selected === n.id}
            aria-label={
              "Comment " + n.pinNumber + " at " + timecode(n.timestampMs!)
            }
            title={n.body}
            style={{
              left: (n.timestampMs! / Math.max(1, durationMs)) * 100 + "%",
            }}
            onClick={() => select(n)}
          >
            {n.pinNumber}
          </button>
        ))}
      </div>
      <div className="cut-controls">
        {!readOnly && (
          <select
            aria-label="Frame markup"
            value={draw ?? ""}
            onChange={(e) => {
              video.current?.pause();
              setDraw((e.target.value as MarkupTool) || null);
            }}
          >
            <option value="">Playback</option>
            <option value="pin">Pin</option>
            <option value="rect">Rectangle</option>
            <option value="arrow">Arrow</option>
            <option value="freehand">Freehand</option>
          </select>
        )}
        <span className="mono">
          <strong>{timecode(time)}</strong> / {timecode(durationMs)}
        </span>
        {!readOnly && (
          <button
            type="button"
            className="btn"
            disabled={state !== "ready"}
            onClick={() => {
              const el = video.current!;
              el.pause();
              place({
                timestampMs: Math.min(
                  Math.round(el.currentTime * 1000),
                  durationMs,
                ),
              });
            }}
          >
            <MessageSquarePlus size={16} /> Add comment
          </button>
        )}
      </div>
    </div>
  );
}
