import { bus, type RealtimeBus } from "./index";
import type { Scope } from "@/repositories/project-repo";
type BusMessage = Parameters<Parameters<RealtimeBus["subscribe"]>[1]>[0];
export function stream(
  req: Request,
  s: Scope,
  validate: () => Promise<boolean>,
  link?: { linkId: string; expiresAt: number },
  filter?: (event: BusMessage) => boolean,
  self?: { name: string },
) {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (value: string) => {
        if (!closed) controller.enqueue(encoder.encode(value + "\n\n"));
      };
      const finish = () => {
        if (!closed) {
          cleanup();
          controller.close();
        }
      };
      let checking: Promise<boolean> | undefined;
      function authorized() {
        return (checking ??= validate()
          .catch(() => false)
          .finally(() => {
            checking = undefined;
          }));
      }
      const off = bus.subscribe(s, async (event) => {
        if (filter && !filter(event)) return;
        if (
          event.type === "link.revoked" &&
          link &&
          link.linkId !== event.data.reviewLinkId
        )
          return;
        if (event.type !== "link.revoked" && !(await authorized())) {
          finish();
          return;
        }
        if (closed) return;
        if ((controller.desiredSize ?? 0) < -32) return finish();
        // Versioned clients only need an invalidation for committed writes.
        // Do not send another version's thread payload through a live room.
        const data =
          self && event.type !== "live" && event.type !== "link.revoked"
            ? { projectId: s.projectId }
            : event.data;
        send("event: " + event.type + "\ndata: " + JSON.stringify(data));
        if (event.type === "link.revoked" && link) finish();
      });
      const timer = setInterval(async () => {
        if (!(await authorized())) {
          finish();
          return;
        }
        send(": heartbeat");
      }, 10000);
      const expires = link
        ? setTimeout(
            finish,
            Math.min(2147483647, Math.max(0, link.expiresAt - Date.now())),
          )
        : undefined;
      cleanup = () => {
        closed = true;
        off();
        clearInterval(timer);
        clearTimeout(expires);
        req.signal.removeEventListener("abort", finish);
      };
      req.signal.addEventListener("abort", finish, { once: true });
      if (req.signal.aborted) finish();
      else
        send(
          self ? "event: self\ndata: " + JSON.stringify(self) : ": connected",
        );
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
