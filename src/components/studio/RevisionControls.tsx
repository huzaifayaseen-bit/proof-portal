"use client";
import { Action, api } from "./client";

export function RevisionControls({
  path,
  limit,
  reload,
}: {
  path: string;
  limit: number;
  reload: () => Promise<void>;
}) {
  return (
    <Action
      label="Grant one extra round"
      variant="secondary"
      submit={async () => {
        await api(path, { revisionLimit: limit + 1 }, "PATCH");
        await reload();
      }}
    />
  );
}
