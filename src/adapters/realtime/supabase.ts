import { createHmac, randomUUID } from "node:crypto";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import type { Message, RealtimeBus, Scope } from "./index";

// Only send invalidations for durable writes. Recipients rebuild the appropriate
// studio or guest projection from Postgres, even after a dropped broadcast.
export function relayMessage(m: Message): Message | null {
  if (m.type === "live" || m.type === "link.revoked") return m;
  if ("visibility" in m.data && m.data.visibility === "internal")
    return {
      type: "studio.updated",
      data: { projectId: m.data.projectId, visibility: "internal" },
    };
  return { type: "project.updated", data: { projectId: m.data.projectId } };
}

export function supabaseBus(local: RealtimeBus): RealtimeBus {
  const url = process.env.SUPABASE_REALTIME_URL;
  const key = process.env.SUPABASE_REALTIME_SERVICE_ROLE_KEY;
  const secret = process.env.TOKEN_SIGNING_SECRET;
  if (!url?.startsWith("https://") || !key || !secret)
    throw Error("Missing server Realtime configuration");
  const client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const sign = (value: string) =>
    createHmac("sha256", secret).update(value).digest("hex");
  const topic = (s: Scope) =>
    "proof-" + sign("room/" + s.workspaceId + "/" + s.projectId);
  const rooms = new Map<
    string,
    { channel: RealtimeChannel; count: number; ready: boolean }
  >();
  const instance = randomUUID();
  const failure = () =>
    console.warn("Realtime relay unavailable, reconciling via project reads");

  return {
    publish(s, message) {
      local.publish(s, message);
      const event = relayMessage(message);
      if (!event) return;
      const name = topic(s);
      const body = JSON.stringify({ instance, at: Date.now(), event });
      const payload = { body, signature: sign(name + body) };
      const room = rooms.get(name);
      if (room?.ready) {
        void room.channel
          .send({ type: "broadcast", event: "sync", payload })
          .then((status) => {
            if (status !== "ok") failure();
          })
          .catch(failure);
      } else {
        // A write may land on a worker without a single SSE subscriber.
        void fetch(new URL("/realtime/v1/api/broadcast", url), {
          method: "POST",
          signal: AbortSignal.timeout(4000),
          headers: {
            apikey: key,
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [{ topic: name, event: "sync", private: true, payload }],
          }),
        })
          .then((r) => {
            if (!r.ok) failure();
          })
          .catch(failure);
      }
    },
    subscribe(s, listener) {
      const name = topic(s);
      const off = local.subscribe(s, listener);
      let room = rooms.get(name);
      if (!room) {
        const channel = client.channel(name, {
          config: { private: true, broadcast: { self: false, ack: true } },
        });
        const entry = { channel, count: 0, ready: false };
        rooms.set(name, entry);
        room = entry;
        channel
          .on("broadcast", { event: "sync" }, ({ payload }) => {
            if (
              typeof payload?.body !== "string" ||
              sign(name + payload.body) !== payload.signature
            )
              return;
            const packet = JSON.parse(payload.body);
            if (
              packet.instance !== instance &&
              Math.abs(Date.now() - packet.at) < 30000
            )
              local.publish(s, packet.event);
          })
          .subscribe((status) => {
            entry.ready = status === "SUBSCRIBED";
            if (entry.ready)
              local.publish(s, {
                type: "project.updated",
                data: { projectId: s.projectId },
              });
            else if (status !== "CLOSED") failure();
          });
      }
      room.count++;
      return () => {
        off();
        if (--room.count === 0) {
          rooms.delete(name);
          void client.removeChannel(room.channel).catch(failure);
        }
      };
    },
  };
}
