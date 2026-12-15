import { bus } from "./index";
import type { Scope } from "@/repositories/project-repo";
export function stream(
  req: Request,
  s: Scope,
  validate: () => Promise<boolean>,
  link?: { linkId: string; expiresAt: number },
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
      const off = bus.subscribe(s, (event) => {
        if (
          event.type === "link.revoked" &&
          link &&
          link.linkId !== event.data.reviewLinkId
        )
          return;
        send("event: " + event.type + "\ndata: " + JSON.stringify(event.data));
        if (event.type === "link.revoked" && link) finish();
      });
      const timer = setInterval(async () => {
        if (!(await validate().catch(() => false))) {
          finish();
          return;
        }
        send(": heartbeat");
      }, 20000);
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
      else send(": connected");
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
