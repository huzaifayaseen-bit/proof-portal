"use client";
export type PdfPagePreview = {
  pageNumber: number;
  width: number;
  height: number;
  previewUrl: string;
};
export type Version = {
  id: string;
  versionNumber: number;
  previewUrl: string;
  websiteUrl?: string | null;
  webFrameUrl?: string | null;
  durationMs: number | null;
  width?: number | null;
  height?: number | null;
  pageCount?: number | null;
  pages?: PdfPagePreview[] | null;
  fileName?: string;
  sizeBytes?: number;
};
export type Asset = {
  id: string;
  title: string;
  sortOrder?: number;
  approvedVersionId: string | null;
  mediaType: "image" | "video" | "pdf" | "website";
  versions: Version[];
};
export function VersionTimeline({
  asset,
  version,
  choose,
}: {
  asset: Asset;
  version: Version;
  choose: (id: string) => void;
}) {
  return (
    <div className="versions mono" role="group" aria-label="Version history">
      {asset.versions.map((v) => (
        <button
          key={v.id}
          title={v.fileName}
          aria-pressed={version.id === v.id}
          onClick={() => choose(v.id)}
        >
          v{v.versionNumber}
        </button>
      ))}
    </div>
  );
}
