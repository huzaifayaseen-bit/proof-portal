"use client";
import { useRef, useState } from "react";
import { Reveal } from "./HeroSection";
import { MessageSquare, Film } from "lucide-react";

export function MotionDemo() {
  const video = useRef<HTMLVideoElement>(null);
  const [selected, select] = useState(0);
  const cut = selected || 1;
  function show(c: number) {
    const player = video.current;
    if (!player) return;
    player.pause();
    if (c !== selected) select(c);
    else if (player.readyState) player.currentTime = 18;
    else player.load();
  }
  return (
    <section
      id="video"
      className="block-section motion-demo"
      aria-label="Video and animation sample"
    >
      <div>
        <Reveal>
          <h2>Video &amp; Animation Review</h2>
        </Reveal>
        <p>
          Send a still and a short H.264 MP4 together. Clients can watch with
          sound, pause to leave a comment and approve the latest set through one
          link. No sign-in needed.
        </p>
        <p>
          Try this note from the Amalfi campaign. Jump to the original frame,
          then check the same moment in the revised cut.
        </p>
        <button
          type="button"
          aria-pressed={selected === 1}
          className="cue-example"
          onClick={() => show(1)}
        >
          <strong>
            <MessageSquare size={16} /> v1 · 00:18
          </strong>
          Could we warm up the sky here?
        </button>
        <button
          type="button"
          aria-pressed={selected === 2}
          className="btn"
          onClick={() => show(2)}
        >
          <Film size={16} /> See v2 at 00:18
        </button>
      </div>
      <figure>
        <video
          ref={video}
          key={selected}
          aria-label={"Amalfi sample cut " + cut}
          controls
          playsInline
          muted
          preload={selected ? "auto" : "none"}
          poster={selected ? undefined : "/amalfi-v1.webp"}
          src={"/amalfi-cut-" + cut + ".mp4"}
          onLoadedMetadata={(e) => {
            if (selected && e.currentTarget.paused)
              e.currentTarget.currentTime = 18;
          }}
        />
        <figcaption className="mono" aria-live="polite">
          Amalfi in motion · v{cut}
          <span className="sr-only">
            . A sailboat off the Amalfi coast under a{" "}
            {cut === 1 ? "blue" : "warm sunset"} sky.
          </span>
        </figcaption>
      </figure>
    </section>
  );
}
