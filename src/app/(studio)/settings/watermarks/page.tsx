"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { AlignCenter, Grid2x2, Image as Logo, Plus, Check } from "lucide-react";
import { useData, api } from "@/components/studio/client";
import { Loading } from "@/components/ui/Loading";
import type {
  Preset,
  StyleInput,
  WatermarkLibrary,
} from "@/domain/validation/watermark";

const path = "workspace/watermarks";
const styles = [
  ["center", "Centered text", AlignCenter],
  ["tile", "Diagonal tiles", Grid2x2],
  ["logo", "Corner logo", Logo],
] as const;
export default function Watermarks() {
  const { data, error, reload } = useData<WatermarkLibrary>(path);
  const [selected, set] = useState("");
  const [notice, show] = useState("");
  const [problem, fail] = useState("");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Loading label="Loading presets" />;
  const preset = data.presets.find((p) => p.id === selected);
  async function choose(presetId: string) {
    try {
      fail("");
      await api(path, { presetId: presetId || null }, "PATCH");
      await reload();
      show("Workspace default updated.");
    } catch (err) {
      fail((err as Error).message);
    }
  }
  return (
    <section className="marks">
      <h1>Watermarks</h1>
      <p>Protect image and video previews. Approved originals stay clean.</p>
      {!data.enabled || !data.canManage ? (
        <div className="sheet">
          {!data.enabled ? (
            <>
              Custom watermarks are included with Studio.{" "}
              {data.canManage && (
                <Link href="/settings/billing">View plans</Link>
              )}
            </>
          ) : (
            "An owner or admin can update watermark presets."
          )}
        </div>
      ) : (
        <>
          <div className="mark-shelf">
            <label>
              Workspace default
              <select
                value={data.defaultId ?? ""}
                onChange={(e) => void choose(e.target.value)}
              >
                <option value="">Existing watermark</option>
                {data.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Saved presets
              <select
                value={selected}
                onChange={(e) => {
                  set(e.target.value);
                  show("");
                }}
              >
                <option value="">New preset</option>
                {data.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn-secondary"
              onClick={() => {
                set("");
                show("");
              }}
            >
              <Plus size={16} /> New preset
            </button>
          </div>
          {problem && <p role="alert">{problem}</p>}
          {notice && (
            <p role="status" className="mark-saved">
              <Check size={17} />
              {notice}
            </p>
          )}
          <Editor
            key={selected}
            preset={preset}
            label={data.label}
            saved={async (id) => {
              await reload();
              set(id);
              show("Preset saved for future uploads.");
            }}
          />
        </>
      )}
    </section>
  );
}
function Editor({
  preset,
  label,
  saved,
}: {
  preset: Preset | undefined;
  label: string;
  saved: (id: string) => Promise<void>;
}) {
  const initial = preset?.settings;
  const [name, rename] = useState(preset?.name ?? "");
  const [style, setStyle] = useState<StyleInput["style"]>(
    initial?.style ?? "center",
  );
  const [text, setText] = useState(
    initial && initial.style !== "logo" ? initial.text : label,
  );
  const [position, move] = useState<
    Extract<StyleInput, { style: "logo" }>["position"]
  >(initial?.style === "logo" ? initial.position : "bottom-right");
  const [opacity, fade] = useState(initial?.opacity ?? 56);
  const [size, scale] = useState(initial?.size ?? 14);
  const [file, upload] = useState<File | null>(null);
  const [image, render] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [sampleError, report] = useState("");
  const needsFile = style === "logo" && !file && initial?.style !== "logo";
  const settings =
    style === "logo"
      ? { style, position, size, opacity }
      : { style, text, opacity, size };
  const serialized = JSON.stringify({
    id: preset?.id,
    name: "Sample",
    settings,
  });
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      report("");
      if (needsFile) {
        render("");
        return;
      }
      const data = new FormData();
      data.set("preset", serialized);
      data.set("sample", "true");
      if (file) data.set("logo", file);
      try {
        const result = await api<{ image: string }>(path, data);
        if (active) render(result.image);
      } catch (err) {
        if (active) {
          render("");
          report((err as Error).message);
        }
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [serialized, file, needsFile]);
  return (
    <form
      className="mark-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        fail("");
        wait(true);
        const form = new FormData();
        form.set("preset", JSON.stringify({ id: preset?.id, name, settings }));
        if (style === "logo" && file) form.set("logo", file);
        try {
          await saved((await api<{ id: string }>(path, form)).id);
        } catch (err) {
          fail((err as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <div className="mark-fields">
        <label>
          Preset name
          <input
            maxLength={60}
            required
            placeholder="e.g. Editorial review"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>Style</legend>
          <div className="mark-styles">
            {styles.map(([id, title, Icon]) => (
              <button
                type="button"
                key={id}
                aria-pressed={style === id}
                onClick={() => setStyle(id)}
              >
                <Icon size={19} />
                {title}
              </button>
            ))}
          </div>
        </fieldset>
        {style === "logo" ? (
          <>
            <label>
              {initial?.style === "logo"
                ? "Replace logo (optional)"
                : "Logo · PNG up to 2 MB"}
              <input
                type="file"
                accept="image/png"
                required={needsFile}
                onChange={(e) => upload(e.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              Position
              <select
                value={position}
                onChange={(e) => move(e.target.value as typeof position)}
              >
                {["top-left", "top-right", "bottom-left", "bottom-right"].map(
                  (p) => (
                    <option key={p} value={p}>
                      {p.replace("-", " ")}
                    </option>
                  ),
                )}
              </select>
            </label>
          </>
        ) : (
          <label>
            Watermark text
            <input
              required
              maxLength={60}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        )}
        <label>
          <span>
            Opacity <output>{opacity}%</output>
          </span>
          <input
            type="range"
            min={10}
            max={100}
            value={opacity}
            onChange={(e) => fade(Number(e.target.value))}
          />
        </label>
        <label>
          <span>
            Size <output>{size}</output>
          </span>
          <input
            type="range"
            min={5}
            max={50}
            value={size}
            onChange={(e) => scale(Number(e.target.value))}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn" disabled={busy || needsFile}>
          {busy ? "Saving…" : "Save preset"}
        </button>
      </div>
      <div className="mark-preview">
        <h2>Preview</h2>
        <div className="sample-photo">
          <div
            role="img"
            aria-label="Watermark sample"
            style={{
              backgroundImage: image
                ? "url(data:image/png;base64," + image + ")"
                : "none",
            }}
          />
        </div>
        <small>
          {needsFile
            ? "Choose a logo to preview its placement."
            : sampleError ||
              "Changes apply to new versions only. Existing proofs keep their watermark."}
        </small>
      </div>
    </form>
  );
}
