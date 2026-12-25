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
  rightSlot,
  children,
}: {
  project: { status: string; revisionsUsed: number; revisionLimit: number };
  path: string;
  studio: boolean;
  reload: () => Promise<void>;
  name: string;
  children?: React.ReactNode;
  rightSlot?: React.ReactNode;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const { status, revisionsUsed: used, revisionLimit: limit } = project;
  const locked = used >= limit;

  return (
    <section className="rounds" aria-label="Revision rounds">
      <details>
        <summary>
          Scope and revisions{" "}
          <span className={locked ? "mono limit" : "mono"}>
            {used} of {limit} revisions used
          </span>
        </summary>
        <div className="scope">
          {children}
          {status === "approved" ? (
            <p className="text-sm">Approved · Revisions closed</p>
          ) : locked ? (
            <p className="text-sm">
              All included rounds are used.{" "}
              {studio
                ? "Grant another round to reopen requests."
                : "You can approve the current proof or contact the studio for another round."}
            </p>
          ) : status === "changes_requested" ? (
            <p className="text-sm">
              Changes requested. A new version from the studio will reopen
              requests.
            </p>
          ) : (
            <p className="text-sm">
              Request changes once for all pages with comments.
            </p>
          )}
        </div>
      </details>

      <div className="decisions">
        {studio
          ? status !== "approved" &&
            status !== "archived" && (
              <RevisionControls path={path} limit={limit} reload={reload} />
            )
          : status === "in_review" &&
            !locked && (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => modal.current?.showModal()}
                >
                  Request changes
                </button>
                <dialog ref={modal} aria-label="Request changes">
                  <div className="bar mb-2!">
                    <h2 className="m-0!">
                      Use revision {used + 1} of {limit}?
                    </h2>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => modal.current?.close()}
                    >
                      Close
                    </button>
                  </div>
                  <p className="mb-3">
                    Send feedback across all pages and video cuts together as
                    one revision round.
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
                      Summary note (optional)
                      <textarea
                        name="summaryNote"
                        rows={3}
                        maxLength={2000}
                        placeholder="Summarize the key changes across the pages"
                      />
                    </label>
                  </Action>
                </dialog>
              </>
            )}
        {rightSlot}
      </div>
    </section>
  );
}
