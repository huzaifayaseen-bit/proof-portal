"use client";
import { Action, api } from "./client";
export function ProjectSecurityControls({
  path,
  locked,
  reload,
}: {
  path: string;
  locked: boolean;
  reload: () => Promise<void>;
}) {
  return (
    <div className="row">
      <p>
        {locked
          ? "Originals locked for all links"
          : "Originals available after approval unless a link is locked"}
      </p>
      <Action
        label={locked ? "Remove project lock" : "Lock all downloads"}
        submit={async () => {
          await api(path, { downloadsLocked: !locked }, "PATCH");
          await reload();
        }}
      />
    </div>
  );
}
