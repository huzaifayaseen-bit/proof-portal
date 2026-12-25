"use client";
import { ComparisonSlider } from "@/components/ui/ComparisonSlider";
import Image from "next/image";
import { useRef, useState } from "react";
import type { Asset, Version } from "./VersionTimeline";
export function VersionComparison({
  asset,
  current,
  url,
}: {
  asset: Asset;
  current: Version;
  url: (v: Version) => string;
}) {
  const options = asset.versions.filter((v) => v.id !== current.id);
  const [choice, set] = useState(options.at(-1)?.id),
    [split, move] = useState(50);
  const other = options.find((v) => v.id === choice) ?? options.at(-1)!;
  const left = useRef<HTMLVideoElement>(null);
  const leader = useRef<HTMLVideoElement>(null);
  function sync(video: HTMLVideoElement, force = false) {
    const target = left.current;
    if (!target?.readyState) return;
    if (force || Math.abs(target.currentTime - video.currentTime) > 0.12)
      target.currentTime = Math.min(
        video.currentTime,
        target.duration || Infinity,
      );
    target.playbackRate = video.playbackRate;
    // A waiting event can interrupt the follower's pending play promise.
    // Resume from the leader's real playback state, never pause it on that abort.
    if (
      video.paused ||
      video.seeking ||
      video.readyState < 3 ||
      video.currentTime >= target.duration
    )
      target.pause();
    else if (target.paused) void target.play().catch(() => undefined);
  }
  return (
    <div className="comparison">
      <div className="bar">
        <label>
          Compare
          <select value={other.id} onChange={(e) => set(e.target.value)}>
            {options.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNumber}
              </option>
            ))}
          </select>
        </label>
        <strong className="mono">v{current.versionNumber}</strong>
      </div>
      {asset.mediaType === "image" ? (
        <div className="relative">
          <Image
            src={url(current)}
            alt={"Version " + current.versionNumber}
            unoptimized
            width={1920}
            height={1080}
            className="w-full h-auto object-contain"
          />
          <Image
            src={url(other)}
            alt={"Version " + other.versionNumber}
            unoptimized
            fill
            className="object-contain bg-ink"
            style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
          />
          <ComparisonSlider
            label="Reveal earlier version"
            value={split}
            onChange={move}
          />
        </div>
      ) : (
        <div key={other.id} className="grid grid-cols-2 items-center bg-ink">
          <video
            preload="metadata"
            ref={left}
            onLoadedMetadata={() => {
              if (leader.current) sync(leader.current, true);
            }}
            src={url(other)}
            muted
            playsInline
            aria-label={"Version " + other.versionNumber}
          />
          <video
            preload="metadata"
            controls
            playsInline
            src={url(current)}
            aria-label={"Version " + current.versionNumber}
            ref={leader}
            onSeeking={() => left.current?.pause()}
            onPause={() => left.current?.pause()}
            onWaiting={() => left.current?.pause()}
            onPlaying={(e) => sync(e.currentTarget, true)}
            onSeeked={(e) => sync(e.currentTarget, true)}
            onTimeUpdate={(e) => sync(e.currentTarget)}
            onRateChange={(e) => sync(e.currentTarget)}
          />
        </div>
      )}
    </div>
  );
}
