"use client";
import { useRef } from "react";
import { Action, api } from "../studio/client";
import type { Asset } from "../studio/VersionTimeline";
export function ApproveUnlockDialog({
  assets,
  project,
  token,
  name,
  reload,
}: {
  assets: Asset[];
  project: {
    status: string;
    downloadsLocked: boolean;
    downloadOverride?: boolean;
  };
  token: string;
  name: string;
  reload: () => Promise<void>;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  if (project.status === "approved")
    return (
      <section className="sheet" id="downloads">
        <h2>Approved originals</h2>
        {project.downloadsLocked ? (
          <p>
            The studio has locked downloads. Contact them to request access.
          </p>
        ) : (
          assets.map(
            (a) =>
              a.approvedVersionId && (
                <div className="row" key={a.id}>
                  <strong>{a.title}</strong>
                  <Action
                    label="Download high resolution"
                    submit={async () => {
                      const { url } = await api<{ url: string }>(
                        "assets/" +
                          a.approvedVersionId +
                          "/download?grant=1&token=" +
                          encodeURIComponent(token),
                      );
                      window.location.assign(url);
                    }}
                  />
                </div>
              ),
          )
        )}
      </section>
    );
  if (
    !["in_review", "changes_requested", "revision_limit_reached"].includes(
      project.status,
    )
  )
    return null;
  return (
    <div className="bar">
      <button className="btn" onClick={() => modal.current?.showModal()}>
        Approve &amp; Unlock
      </button>
      <dialog ref={modal} aria-label="Approve final versions">
        <h2>Approve these final versions?</h2>
        {assets.map((a) => (
          <p key={a.id}>
            {a.title} · v{a.versions.at(-1)?.versionNumber}
          </p>
        ))}
        <p>
          Approval is permanent and closes revision requests.{" "}
          {project.downloadOverride
            ? "The studio has locked downloads."
            : "You’ll be able to download the originals."}
        </p>
        <Action
          label="Confirm approval"
          submit={async (v) => {
            await api("review/" + encodeURIComponent(token) + "/approve", {
              ...v,
              confirm: true,
              versionIds: assets.map((a) => a.versions.at(-1)?.id),
            });
            modal.current?.close();
            await reload();
          }}
        >
          <label>
            Your name
            <input
              required
              maxLength={80}
              defaultValue={name}
              name="approvedByName"
            />
          </label>
        </Action>
        <button onClick={() => modal.current?.close()}>Cancel</button>
      </dialog>
    </div>
  );
}
