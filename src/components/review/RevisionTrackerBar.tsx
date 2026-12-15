"use client";
import { useRef } from "react";
import { Action, api } from "../studio/client";
import { RevisionControls } from "../studio/RevisionControls";
export function RevisionTrackerBar({
  project,
  path,
  studio,
  reload,
  name,
}: {
  project: { status: string; revisionsUsed: number; revisionLimit: number };
  path: string;
  studio: boolean;
  reload: () => Promise<void>;
  name: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const { status, revisionsUsed: used, revisionLimit: limit } = project;
  const locked = used >= limit;
  return (
    <section className="bar rounds" aria-label="Revision rounds">
      <div aria-live="polite">
        <strong>
          {used} of {limit} revisions used
        </strong>
        {status === "approved" ? (
          <p>Approved · Revisions closed</p>
        ) : locked ? (
          <p>
            Revision limit reached.{" "}
            {studio
              ? "Grant another round to reopen requests."
              : "You can approve or contact the studio for another round."}
          </p>
        ) : status === "changes_requested" ? (
          <p>Changes requested. A new version will reopen requests.</p>
        ) : (
          <p>Comments alone don’t use a round.</p>
        )}
      </div>
      {studio
        ? status !== "approved" &&
          status !== "archived" && (
            <RevisionControls path={path} limit={limit} reload={reload} />
          )
        : status === "in_review" &&
          !locked && (
            <>
              <button
                className="btn"
                onClick={() => modal.current?.showModal()}
              >
                Request Changes
              </button>
              <dialog ref={modal} aria-label="Request changes">
                <h2>
                  Use revision {used + 1} of {limit}?
                </h2>
                <p>
                  The studio will receive your feedback. You can still add
                  comments.
                </p>
                <Action
                  label="Confirm request"
                  submit={async (input) => {
                    await api(path + "/request-revisions", input);
                    modal.current?.close();
                    await reload();
                  }}
                >
                  <label>
                    Your name
                    <input
                      required
                      name="submittedByName"
                      defaultValue={name}
                      maxLength={80}
                    />
                  </label>
                  <label>
                    Summary (optional)
                    <textarea name="summaryNote" maxLength={2000} />
                  </label>
                </Action>
                <button onClick={() => modal.current?.close()}>Cancel</button>
              </dialog>
            </>
          )}
    </section>
  );
}
