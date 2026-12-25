"use client";
import Image from "next/image";
import { useState } from "react";
import { Check, FileImage, Film, LockKeyhole, Stamp } from "lucide-react";
import { Reveal } from "./HeroSection";

export function WorkflowShowcase() {
  const [tiled, setTiled] = useState(false);
  return (
    <section id="workflow" className="block-section">
      <Reveal>
        <h2>One review room for the whole project.</h2>
      </Reveal>
      <div className="solutions">
        <article>
          <div className="sample comic">
            <Image
              src="/night-shift.svg"
              alt="Night Shift comic page with a rooftop chase"
              width={134}
              height={179}
              unoptimized
            />
            <span className="mono">Page 03 · v2</span>
          </div>
          <h3>Review pages in order</h3>
          <p>
            Share a comic, storyboard or campaign in one link. Clients can pin
            notes on each page and request changes in a single round.
          </p>
        </article>
        <article>
          <div className="sample watermark">
            <div className={tiled ? "tiled" : ""} aria-hidden="true">
              {Array.from({ length: tiled ? 9 : 1 }, (_, i) => (
                <span key={i}>NORTHLINE</span>
              ))}
            </div>
            <button onClick={() => setTiled(!tiled)} aria-pressed={tiled}>
              <Stamp size={15} /> {tiled ? "Center text" : "Try diagonal tiles"}
            </button>
          </div>
          <h3>Protect the preview</h3>
          <p>
            Keep your studio name on every proof. With Studio, save text or logo
            presets and choose a different watermark for each project.
          </p>
        </article>
        <article>
          <div className="sample handoff">
            <div>
              <strong>
                <LockKeyhole size={15} /> Awaiting studio release
              </strong>
              <span>
                <FileImage size={16} /> Cover <small>v1</small>
                <Check size={16} />
              </span>
              <span>
                <Film size={16} /> Launch film <small>v2</small>
                <Check size={16} />
              </span>
            </div>
          </div>
          <h3>Release approved files</h3>
          <p>
            Unlock originals on approval or wait until you’ve confirmed payment.
            Set a link expiry or revoke access when the project wraps.
          </p>
        </article>
      </div>
    </section>
  );
}
