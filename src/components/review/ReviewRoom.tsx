"use client";
import { Loading } from "@/components/ui/Loading";
import { RevisionTrackerBar } from "./RevisionTrackerBar";
import { ApproveUnlockDialog } from "./ApproveUnlockDialog";
import { ProjectSecurityControls } from "../studio/ProjectSecurityControls";
import { useRef, useState } from "react";
import { Action, api, useData } from "../studio/client";
import { VersionComparison } from "../studio/VersionComparison";
import { VersionTimeline, type Asset } from "../studio/VersionTimeline";
import { AssetUploader } from "../studio/AssetUploader";
import { LinkManager, type ReviewLink } from "../studio/LinkManager";
import { MediaPinCanvas, type Note, type Point } from "./MediaPinCanvas";
import { VideoReviewPlayer, type Player } from "./VideoReviewPlayer";
import { useRealtimeReview } from "./useRealtimeReview";

type Proof = {
  project: {
    title: string;
    status: string;
    revisionsUsed: number;
    revisionLimit: number;
    downloadsLocked: boolean;
    downloadOverride?: boolean;
  };
  assets: Asset[];
  annotations: Note[];
  links?: ReviewLink[];
  rounds?: {
    roundNumber: number;
    submittedByName: string;
    summaryNote: string | null;
  }[];
};
type Props =
  { projectId: string; token?: never } | { token: string; projectId?: never };
export function ReviewRoom({ projectId, token }: Props) {
  const path = projectId
    ? "projects/" + projectId
    : "review/" + encodeURIComponent(token!);
  const { data, error, reload } = useData<Proof>(path);
  const offline = useRealtimeReview(path, reload, !!data);
  const [id, choose] = useState(""),
    [compare, toggle] = useState(false),
    [selected, select] = useState("");
  const [draft, place] = useState<Point | null>(null),
    [name, remember] = useState("");
  const player = useRef<Player>(null);
  if (error)
    return (
      <section className="sheet">
        <h1>{token ? "Review unavailable" : "Project unavailable"}</h1>
        <p role="alert">
          {token
            ? "This link may have expired or been revoked. Ask the studio for a new link."
            : error}
        </p>
        <button onClick={() => void reload()}>Try again</button>
      </section>
    );
  if (!data) return <Loading label="Loading proofs" />;
  const { project, assets, annotations } = data;
  const asset =
    assets.find((a) => a.versions.some((v) => v.id === id)) ?? assets[0];
  const version =
    asset?.versions.find((v) => v.id === id) ?? asset?.versions.at(-1);
  const notes = annotations.filter((n) => n.assetVersionId === version?.id);
  function change(id: string) {
    choose(id);
    toggle(false);
    place(null);
    select("");
  }
  function published(id: string) {
    change(id);
    void reload();
  }
  function focus(n: Note, fromMedia = false) {
    select(n.id);
    place(null);
    if (n.timestampMs !== null) player.current?.seek(n.timestampMs);
    document
      .getElementById(fromMedia ? "note-" + n.id : "proof")
      ?.scrollIntoView({ block: "nearest" });
  }
  const media = {
    url: version?.previewUrl ?? "",
    notes,
    selected,
    draft,
    select: (n: Note) => focus(n, true),
    place: (point: Point) => {
      choose(version!.id);
      place(point);
      select("");
    },
  };
  const author = token ? (
    <label key={name}>
      Your name
      <input defaultValue={name} name="authorName" maxLength={80} required />
    </label>
  ) : null;
  const endpoint = path + "/annotations";
  return (
    <>
      <div className="bar">
        <h1>{project.title}</h1>
        <div>{project.status.replaceAll("_", " ")}</div>
      </div>
      <RevisionTrackerBar
        path={path}
        project={project}
        studio={!!projectId}
        reload={reload}
        name={name}
      />
      {token && asset && (
        <ApproveUnlockDialog
          key={assets.map((a) => a.versions.at(-1)?.id).join()}
          project={project}
          assets={assets}
          token={token}
          name={name}
          reload={reload}
        />
      )}
      {offline && <p role="status">Reconnecting to live feedback…</p>}
      {projectId && (
        <>
          {!!data.rounds?.length && (
            <details className="sheet">
              <summary>Revision history ({data.rounds.length})</summary>
              {data.rounds.map((r) => (
                <div className="row" key={r.roundNumber}>
                  <strong>
                    Round {r.roundNumber} ? {r.submittedByName}
                  </strong>
                  <p>{r.summaryNote}</p>
                </div>
              ))}
            </details>
          )}
          <ProjectSecurityControls
            path={path}
            locked={project.downloadsLocked}
            reload={reload}
          />
          {project.status !== "approved" && project.status !== "archived" && (
            <div className="bar">
              <AssetUploader projectId={projectId} onPublish={published} />
              {asset && (
                <AssetUploader
                  projectId={projectId}
                  assetId={asset.id}
                  onPublish={published}
                />
              )}
            </div>
          )}
          {asset && (
            <LinkManager path={path} links={data.links ?? []} reload={reload} />
          )}
        </>
      )}
      {asset && version ? (
        <section className="sheet">
          <VersionTimeline
            assets={assets}
            asset={asset}
            version={version}
            choose={change}
          />
          {asset.versions.length > 1 && (
            <button
              aria-pressed={compare}
              className="mb-3"
              onClick={() => {
                place(null);
                choose(version.id);
                toggle(!compare);
              }}
            >
              {compare ? "Back to feedback" : "Compare versions"}
            </button>
          )}
          {compare ? (
            <VersionComparison
              asset={asset}
              current={version}
              url={(v) => v.previewUrl}
            />
          ) : (
            <div className="studio-grid">
              <div id="proof">
                {asset.mediaType === "image" ? (
                  <>
                    <MediaPinCanvas key={version.id} {...media} />
                    <p className="mt-3">
                      Tap the image to leave a numbered comment.
                    </p>
                  </>
                ) : (
                  <VideoReviewPlayer key={version.id} ref={player} {...media} />
                )}
              </div>
              <aside key={version.id}>
                <h2>Feedback · v{version.versionNumber}</h2>
                {draft && (
                  <div className="pb-4">
                    <Action
                      label="Post comment"
                      submit={async (v) => {
                        const n = await api<Note>(endpoint, {
                          ...draft,
                          ...v,
                          assetVersionId: version.id,
                        });
                        remember(v.authorName ?? "");
                        place(null);
                        select(n.id);
                        await reload();
                      }}
                    >
                      {author}
                      <label>
                        {draft.timestampMs !== undefined
                          ? "At " +
                            (draft.timestampMs / 1000).toFixed(2) +
                            " seconds"
                          : "Pinned comment"}
                        <textarea
                          autoFocus
                          required
                          name="body"
                          maxLength={2000}
                          rows={3}
                        />
                      </label>
                    </Action>
                    <button onClick={() => place(null)}>Cancel</button>
                  </div>
                )}
                {!draft && !notes.length && (
                  <p>No comments on this version yet.</p>
                )}
                {notes.map((n) => (
                  <article
                    className={
                      "thread " + (selected === n.id ? "selected" : "")
                    }
                    key={n.id}
                    id={"note-" + n.id}
                  >
                    <button onClick={() => focus(n)}>
                      #{n.pinNumber} · {n.authorName}
                      {n.timestampMs !== null
                        ? " · " + (n.timestampMs / 1000).toFixed(2) + "s"
                        : ""}
                    </button>
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    {n.replies.map((r) => (
                      <div
                        className="my-2 pl-3 border-l-2 border-line"
                        key={r.id}
                      >
                        <strong>{r.authorName}</strong>
                        <p>{r.body}</p>
                      </div>
                    ))}
                    <small>{n.status}</small>
                    <details>
                      <summary>Reply</summary>
                      <Action
                        label="Send reply"
                        submit={async (v) => {
                          await api(endpoint + "/" + n.id + "/replies", v);
                          remember(v.authorName ?? "");
                          await reload();
                        }}
                      >
                        {author}
                        <label>
                          Reply
                          <textarea name="body" required maxLength={2000} />
                        </label>
                      </Action>
                    </details>
                    {projectId && (
                      <Action
                        label={n.status === "open" ? "Resolve" : "Reopen"}
                        submit={async () => {
                          await api(
                            endpoint + "/" + n.id,
                            {
                              status: n.status === "open" ? "resolved" : "open",
                            },
                            "PATCH",
                          );
                          await reload();
                        }}
                      />
                    )}
                  </article>
                ))}
              </aside>
            </div>
          )}
        </section>
      ) : (
        <div className="sheet">
          <h2>No proofs yet</h2>
          <p>
            Upload a PNG, JPEG, WebP, MP4, MOV or WebM file to begin a review.
          </p>
        </div>
      )}
    </>
  );
}
