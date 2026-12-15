"use client";
export type Version = {
  id: string;
  versionNumber: number;
  previewUrl: string;
  durationMs: number | null;
};
export type Asset = {
  id: string;
  title: string;
  approvedVersionId: string | null;
  mediaType: "image" | "video";
  versions: Version[];
};
export function VersionTimeline({
  assets,
  asset,
  version,
  choose,
}: {
  assets: Asset[];
  asset: Asset;
  version: Version;
  choose: (id: string) => void;
}) {
  return (
    <div className="bar">
      <label>
        Deliverable
        <select
          value={asset.id}
          onChange={(e) =>
            choose(
              assets.find((a) => a.id === e.target.value)!.versions.at(-1)!.id,
            )
          }
        >
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2 flex-wrap">
        {asset.versions.map((v) => (
          <button
            key={v.id}
            className={version.id === v.id ? "btn" : "px-4"}
            aria-pressed={version.id === v.id}
            onClick={() => choose(v.id)}
          >
            v{v.versionNumber}
          </button>
        ))}
      </div>
    </div>
  );
}
