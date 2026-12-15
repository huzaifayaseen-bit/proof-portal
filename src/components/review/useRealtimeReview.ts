"use client";
import { useEffect, useState } from "react";
export function useRealtimeReview(
  path: string,
  reload: () => Promise<void>,
  active: boolean,
) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!active) return;
    const source = new EventSource("/api/realtime/" + path);
    function refresh() {
      void reload();
    }
    source.onopen = () => {
      setOffline(false);
      refresh();
    };
    source.onerror = () => {
      setOffline(true);
      refresh();
    };
    for (const type of [
      "annotation.created",
      "annotation.updated",
      "annotation.replied",
      "version.published",
      "revision.requested",
      "project.updated",
      "project.approved",
      "link.revoked",
    ])
      source.addEventListener(type, refresh);
    return () => source.close();
  }, [path, reload, active]);
  return offline;
}
