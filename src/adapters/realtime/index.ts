import { EventEmitter } from "node:events";
import { supabaseBus } from "./supabase";
import type { Peer } from "@/domain/validation/live";
export type Scope = { workspaceId: string; projectId: string };
type Events = {
  "studio.updated": { visibility: "internal" };
  "project.updated": Record<never, never>;
  "annotation.created": {
    assetVersionId: string;
    annotation: object;
    visibility?: "public" | "internal";
  };
  "annotation.replied": {
    annotationId: string;
    reply: object;
    visibility?: "public" | "internal";
  };
  "annotation.updated": {
    annotationId: string;
    status: "open" | "resolved";
    visibility?: "public" | "internal";
  };
  "version.published": { assetId: string; version: object };
  "pages.reordered": { assetIds: string[] };
  "revision.requested": {
    status: string;
    revisionsUsed: number;
    revisionLimit: number;
    round: object;
  };
  "project.approved": {
    status: "approved";
    approvedAt: string;
    approvedByName: string;
  };
  "link.revoked": { reviewLinkId: string };
};
export type Message =
  | {
      [K in keyof Events]: { type: K; data: Events[K] & { projectId: string } };
    }[keyof Events]
  | { type: "live"; data: Peer & { projectId: string } };
type Listener = (message: Message) => void;
export interface RealtimeBus {
  publish(scope: Scope, message: Message): void;
  subscribe(scope: Scope, listener: Listener): () => void;
}
export function memoryBus(): RealtimeBus {
  const emitter = new EventEmitter().setMaxListeners(0);
  const channel = (s: Scope) => JSON.stringify([s.workspaceId, s.projectId]);
  return {
    publish(s, m) {
      if (s.projectId !== m.data.projectId) throw new Error("Project mismatch");
      emitter.emit(channel(s), m);
    },
    subscribe(s, fn) {
      const key = channel(s);
      emitter.on(key, fn);
      return () => {
        emitter.off(key, fn);
      };
    },
  };
}
const state = globalThis as typeof globalThis & { portalBus?: RealtimeBus };
export const bus = (state.portalBus ??=
  process.env.REALTIME_PROVIDER === "supabase"
    ? supabaseBus(memoryBus())
    : memoryBus());
