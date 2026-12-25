"use client";
import { useEffect, useState, useEffectEvent } from "react";
import type { LiveState, Peer } from "@/domain/validation/live";

type Connection = {
  version: string;
  read: () => Omit<LiveState, "tab" | "seq">;
  receive: (p: Peer) => void;
  identify: (name: string) => void;
  dirty: { current: boolean };
};

export function useRealtimeReview(
  path: string,
  reload: () => Promise<void>,
  active: boolean,
  room?: Connection,
) {
  const [status, setStatus] = useState<"Connecting" | "Live" | "Reconnecting">(
    "Connecting",
  );
  const version = room?.version;
  const receive = useEffectEvent((peer: Peer) => room?.receive(peer));
  const identify = useEffectEvent((name: string) => room?.identify(name));
  const snapshot = useEffectEvent((force: boolean) => {
    if (!room || (!force && !room.dirty.current)) return;
    return room.read();
  });
  useEffect(() => {
    if (!active) return;
    const tab = crypto.randomUUID();
    let browser: string = tab;
    try {
      const saved = localStorage.getItem("proof-browser");
      browser =
        saved &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
          saved,
        )
          ? saved
          : tab;
      localStorage.setItem("proof-browser", browser);
    } catch {
      /* Browsers with storage disabled retain per-tab identity. */
    }
    const url =
      "/api/realtime/" +
      path +
      (version ? "?" + new URLSearchParams({ version, tab, browser }) : "");
    let source: EventSource;
    let seq = 0,
      last = 0,
      busy = false,
      stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    let refreshTimer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    function refresh() {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => void reload(), 80);
    }
    function publish(leave = false) {
      if (!version || (!leave && (busy || source.readyState !== 1))) return;
      const state = snapshot(leave || Date.now() - last >= 4000);
      if (!state) return;
      last = Date.now();
      busy = true;
      void fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...state,
          tab,
          seq: ++seq,
          ...(leave
            ? {
                status: "disconnected",
                typing: false,
                cursor: null,
                preview: null,
              }
            : {}),
        }),
        keepalive: leave,
        signal: leave
          ? null
          : AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]),
      })
        .then((r) => {
          if (stopped) return;
          if ([401, 403, 404].includes(r.status)) refresh();
          setStatus(r.ok ? "Live" : "Reconnecting");
        })
        .catch(() => {
          if (!stopped) setStatus("Reconnecting");
        })
        .finally(() => {
          busy = false;
        });
    }
    function open() {
      clearTimeout(retry);
      source?.close();
      source = new EventSource(url);
      source.onopen = () => {
        setStatus("Live");
        last = 0;
        publish();
        refresh();
      };
      source.onerror = () => {
        setStatus("Reconnecting");
        source.close();
        retry = setTimeout(() => {
          refresh();
          open();
        }, 2500);
      };
      source.addEventListener("live", (e) => {
        const peer: Peer = JSON.parse(e.data);
        if (peer.version === version) receive(peer);
      });
      source.addEventListener("self", (e) => identify(JSON.parse(e.data).name));
      for (const type of [
        "annotation.created",
        "annotation.updated",
        "annotation.replied",
        "version.published",
        "pages.reordered",
        "revision.requested",
        "project.updated",
        "studio.updated",
        "project.approved",
        "link.revoked",
      ])
        source.addEventListener(type, refresh);
    }
    function hide() {
      if (source.readyState === 1) publish(true);
      source.close();
      clearTimeout(retry);
      clearTimeout(refreshTimer);
    }
    open();
    const tick = version ? setInterval(() => publish(), 100) : undefined;
    const reconcile = setInterval(() => {
      if (navigator.onLine && !document.hidden) refresh();
    }, 30000);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", open);
    window.addEventListener("online", open);
    function offline() {
      hide();
      setStatus("Reconnecting");
    }
    window.addEventListener("offline", offline);
    return () => {
      stopped = true;
      hide();
      abort.abort();
      clearInterval(tick);
      clearInterval(reconcile);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", open);
      window.removeEventListener("online", open);
      window.removeEventListener("offline", offline);
    };
  }, [path, reload, active, version]);
  return status;
}
