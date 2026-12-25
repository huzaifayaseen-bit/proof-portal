"use client";
import { ComparisonSlider } from "@/components/ui/ComparisonSlider";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import {
  Columns2,
  RotateCcw,
  Image as Picture,
  MapPin,
  MessagesSquare,
} from "lucide-react";
import {
  pins,
  images,
  revisions,
  type Pin,
  type Version,
} from "@/domain/marketing/demo-data";
import { Button } from "@/components/ui";

export function InteractiveDemo() {
  const reduce = useReducedMotion();
  const [version, setVersion] = useState<Version>("v2");
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(50);
  const [comments, setComments] = useState(pins);
  const [selected, select] = useState(0);
  const [draft, setDraft] = useState<Pin | null>(null);
  const [used, setUsed] = useState(revisions.used);
  const visible = comments.filter((p) => p.version === version);
  const locked = used >= revisions.limit;
  function change(v: Version, comparison = false) {
    setVersion(v);
    setCompare(comparison);
    setDraft(null);
    select(0);
  }
  return (
    <section id="demo" aria-label="Interactive proofing demo">
      <div className="toolbar">
        <strong className="flex gap-2 items-center">
          <Picture className="text-action" size={21} />
          Amalfi campaign <span className="pill pill-in_review">In review</span>
        </strong>
        <div className="flex gap-3 items-center">
          <div className="switch mono">
            {(["v1", "v2"] as const).map((v) => (
              <button
                key={v}
                onClick={() => change(v)}
                aria-pressed={!compare && version === v}
              >
                {v}
              </button>
            ))}
          </div>
          <Button
            className="btn-secondary"
            aria-pressed={compare}
            onClick={() => change(version, !compare)}
          >
            <Columns2 size={17} />
            Compare
          </Button>
        </div>
      </div>
      <div className="review">
        <div className="surface">
          <div className="art">
            {(["v1", "v2"] as const).map((v) => (
              <Image
                alt={"Amalfi coastal poster " + v}
                key={v}
                src={images[v]}
                fill
                unoptimized
                loading="eager"
                fetchPriority={v === "v2" ? "high" : "auto"}
                aria-hidden={!compare && version !== v}
                style={{
                  visibility: compare || version === v ? "visible" : "hidden",
                  clipPath:
                    compare && v === "v2"
                      ? "inset(0 0 0 " + split + "%)"
                      : "none",
                }}
              />
            ))}
            {compare ? (
              <ComparisonSlider
                label="Compare versions"
                value={split}
                onChange={setSplit}
              />
            ) : (
              <>
                <button
                  className="absolute inset-0 cursor-crosshair!"
                  aria-label="Add pin"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setDraft({
                      version,
                      x: e.detail
                        ? ((e.clientX - rect.left) / rect.width) * 100
                        : 50,
                      y: e.detail
                        ? ((e.clientY - rect.top) / rect.height) * 100
                        : 50,
                      author: "You",
                      body: "",
                    });
                  }}
                />
                {visible.map((p, i) => (
                  <motion.button
                    key={version + i}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: reduce ? 0 : 0.16 }}
                    className="pin"
                    aria-label={"View comment " + (i + 1)}
                    aria-pressed={!draft && selected === i}
                    style={{ left: p.x + "%", top: p.y + "%" }}
                    onClick={() => {
                      setDraft(null);
                      select(i);
                      document
                        .getElementById("note" + i)
                        ?.scrollIntoView({ block: "nearest" });
                    }}
                  >
                    {i + 1}
                  </motion.button>
                ))}
                {draft && (
                  <span
                    className="pin"
                    style={{ left: draft.x + "%", top: draft.y + "%" }}
                  >
                    +
                  </span>
                )}
              </>
            )}
          </div>
          <div className="flex items-center justify-center gap-2 pt-4 text-muted text-sm">
            {compare ? (
              "Drag to compare v1 (left) and v2 (right)"
            ) : (
              <>
                <MapPin size={16} />
                Tap the artwork to pin a comment
              </>
            )}
          </div>
        </div>
        <aside>
          <strong className="flex gap-2 items-center">
            <MessagesSquare size={18} />
            Feedback <span className="mono">{visible.length}</span>
          </strong>
          {draft ? (
            <motion.form
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.15 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.body.trim()) return;
                setComments([
                  ...comments,
                  { ...draft, body: draft.body.trim() },
                ]);
                select(visible.length);
                setDraft(null);
                requestAnimationFrame(() =>
                  document
                    .getElementById("note" + visible.length)
                    ?.scrollIntoView({ block: "nearest" }),
                );
              }}
            >
              <label>
                Your comment
                <textarea
                  name="comment"
                  autoFocus
                  required
                  maxLength={2000}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                />
              </label>
              <div className="flex gap-3">
                <Button type="submit" disabled={!draft.body.trim()}>
                  Post comment
                </Button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setDraft(null)}
                >
                  Cancel
                </button>
              </div>
            </motion.form>
          ) : (
            <div className="notes">
              {visible.map((p, i) => (
                <button
                  key={version + i}
                  id={"note" + i}
                  aria-pressed={selected === i && !compare}
                  onClick={() => {
                    setCompare(false);
                    select(i);
                  }}
                >
                  <span>{i + 1}</span>
                  <div>
                    <strong>{p.author}</strong>{" "}
                    <small className="mono">{version}</small>
                    <p>{p.body}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="mt-auto pt-4 border-t border-line">
            <strong className="mono text-xs" aria-live="polite">
              {used} of {revisions.limit} revisions used
            </strong>
            <div className="flex gap-1 mt-2 mb-4">
              {Array.from({ length: revisions.limit }, (_, i) => (
                <div
                  key={i}
                  className={
                    "h-1.5 flex-1 rounded " +
                    (i < used ? "bg-action" : "bg-line")
                  }
                />
              ))}
            </div>
            <Button
              className="w-full"
              disabled={locked || !!draft}
              onClick={() => setUsed(used + 1)}
            >
              {locked ? "Revision limit reached" : "Request changes"}
            </Button>
          </div>
        </aside>
      </div>
      <div className="toolbar text-sm text-muted">
        <span>Interactive demo · Changes stay on this page</span>
        <button
          type="button"
          className="btn-ghost flex items-center gap-2 py-2"
          onClick={() => {
            change("v2");
            setComments(pins);
            setUsed(revisions.used);
            setSplit(50);
          }}
        >
          <RotateCcw size={15} />
          Reset demo
        </button>
      </div>
    </section>
  );
}
