"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Stamp, Upload } from "lucide-react";

export default function WatermarkToolPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imageSrc, setImageSrc] = useState("/amalfi-v2.webp");
  const [fileName, setFileName] = useState("sample-proof.png");
  const [text, setText] = useState("NORTHLINE STUDIO");
  const [style, setStyle] = useState<"center" | "tile">("tile");
  const [opacity, setOpacity] = useState(45);
  const [size, setSize] = useState(28);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const maxEdge = 1400;
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const label = text.trim() || "PROOF";
      const alpha = Math.max(0.05, Math.min(1, opacity / 100));
      const fontSize = Math.max(12, Math.round((size / 1000) * Math.min(w, h) * 2.2));
      ctx.save();
      ctx.font = `700 ${fontSize}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.strokeStyle = `rgba(15, 17, 21, ${alpha * 0.65})`;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.06);

      if (style === "center") {
        ctx.strokeText(label, w / 2, h / 2);
        ctx.fillText(label, w / 2, h / 2);
      } else {
        ctx.translate(w / 2, h / 2);
        ctx.rotate((-25 * Math.PI) / 180);
        const stepX = Math.max(140, ctx.measureText(label).width + 72);
        const stepY = Math.max(88, fontSize * 3.4);
        const bound = Math.hypot(w, h);
        for (let y = -bound; y <= bound; y += stepY) {
          for (let x = -bound; x <= bound; x += stepX) {
            ctx.strokeText(label, x, y);
            ctx.fillText(label, x, y);
          }
        }
      }
      ctx.restore();
      setReady(true);
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc, text, style, opacity, size]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `watermarked-${fileName.replace(/\.[^.]+$/, "")}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  return (
    <main id="main">
      <section className="pp-hero-wash py-10 border-b border-line">
        <div className="wrap text-center max-w-3xl">
          <span className="pill mx-auto mb-3">
            <Stamp size={14} /> Free browser-only tool
          </span>
          <h1>Instant Image Watermarker</h1>
          <p className="mt-3 text-muted text-base sm:text-lg">
            Stamp centered or diagonal tiled watermarks onto drafts directly in
            your browser. Your artwork never leaves your device.
          </p>
        </div>
      </section>

      <section className="wrap py-10 space-y-8">
        <div className="pp-panel bg-raised! max-w-5xl mx-auto overflow-hidden border border-line grid md:grid-cols-[320px_minmax(0,1fr)]">
          <div className="p-6 space-y-5 border-b md:border-b-0 md:border-r border-line">
            <label className="block text-sm font-semibold">
              Choose image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-xs file:font-semibold"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setFileName(f.name);
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setImageSrc(reader.result);
                    }
                  };
                  reader.readAsDataURL(f);
                }}
              />
            </label>

            <label className="block text-sm font-semibold">
              Watermark text
              <input
                type="text"
                maxLength={60}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
              />
            </label>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Pattern</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["center", "tile"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={style === mode}
                    onClick={() => setStyle(mode)}
                    className={
                      style === mode ? "btn" : "btn-secondary"
                    }
                  >
                    {mode === "center" ? "Centered" : "Tiled"}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm font-semibold">
              <span className="flex justify-between">
                <span>Opacity</span>
                <span className="mono">{opacity}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={100}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </label>

            <label className="block text-sm font-semibold">
              <span className="flex justify-between">
                <span>Text size</span>
                <span className="mono">{size}</span>
              </span>
              <input
                type="range"
                min={14}
                max={64}
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </label>

            <button
              type="button"
              className="btn w-full"
              disabled={!ready}
              onClick={handleDownload}
            >
              <Download size={16} />
              Download Watermarked Image
            </button>
          </div>

          <div className="pp-media-stage p-5 flex flex-col items-center justify-center gap-3 min-h-80">
            <canvas
              ref={canvasRef}
              aria-label="Watermarked image preview"
              className="max-w-full max-h-[460px] rounded-lg shadow-lg bg-black/30"
            />
            <span className="text-xs text-(--media-muted) flex items-center gap-1.5">
              <Upload size={13} /> 100% client-side HTML5 Canvas preview
            </span>
          </div>
        </div>

        <div className="max-w-5xl mx-auto rounded-3xl bg-ink text-raised p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <strong className="text-lg block">
              Stop chasing approvals and free revisions
            </strong>
            <p className="text-sm text-(--media-muted)">
              Need client approvals and locked final downloads? Try Proof Portal
              Free.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 rounded-full px-5 min-h-11 font-semibold text-sm bg-signal text-ink hover:bg-raised"
          >
            Try Proof Portal Free <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
