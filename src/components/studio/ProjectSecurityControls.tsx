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
      <div>
        <strong>Project download lock</strong>
        <p className="text-sm">
          {locked
            ? "Originals are locked across all review links."
            : "Originals follow approval, release, and payment rules unless locked here."}
        </p>
      </div>
      <Action
        label={locked ? "Remove project lock" : "Lock all downloads"}
        variant="secondary"
        submit={async () => {
          await api(path, { downloadsLocked: !locked }, "PATCH");
          await reload();
        }}
      />
    </div>
  );
}
