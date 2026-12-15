import { EventEmitter } from "node:events";
type Scope = { workspaceId: string; projectId: string };
type Events = {
  "project.updated": Record<never, never>;
  "annotation.created": { assetVersionId: string; annotation: object };
  "annotation.replied": { annotationId: string; reply: object };
  "annotation.updated": { annotationId: string; status: "open" | "resolved" };
  "version.published": { assetId: string; version: object };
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
type Message = {
  [K in keyof Events]: { type: K; data: Events[K] & { projectId: string } };
}[keyof Events];
type Listener = (message: Message) => void;
export interface RealtimeBus {
  publish(scope: Scope, message: Message): void;
  subscribe(scope: Scope, listener: Listener): () => void;
}
export function memoryBus(): RealtimeBus {
  const emitter = new EventEmitter();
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
export const bus = (state.portalBus ??= memoryBus());
