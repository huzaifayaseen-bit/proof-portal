"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import type { LiveState, Peer } from "@/domain/validation/live";
import { useRealtimeReview } from "./useRealtimeReview";

type Member = Peer & { seen: number; color: string };
type View = LiveState["view"];
type Patch = Partial<
  Pick<LiveState, "typing" | "cursor" | "preview" | "name">
> & { view?: Partial<View> };
type Room = {
  self: string;
  rename: (name: string) => void;
  peers: Member[];
  leader: Member | undefined;
  follow: (id: string) => void;
  update: (patch: Patch) => void;
  status: string;
  guest: boolean;
};
const Live = createContext<Room | null>(null);
export const useRoom = () => useContext(Live);

export function LiveRoom({
  version,
  path,
  reload,
  children,
  privateDraft = false,
  guestName = "",
}: {
  version: string;
  path: string;
  reload: () => Promise<void>;
  children: ReactNode;
  privateDraft?: boolean;
  guestName?: string;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [defaultName, identify] = useState("");
  const [displayName, setDisplayName] = useState(guestName);
  const [following, follow] = useState("");
  const dirty = useRef(true);
  const activity = useRef(0);
  const typingUntil = useRef(0);
  const previewPage = useRef(1);
  const local = useRef<Omit<LiveState, "tab" | "seq">>({
    cursor: null,
    preview: null,
    typing: false,
    name: guestName,
    status: "active",
    view: {
      page: 1,
      time: 0,
      playing: false,
      zoom: 1,
      rotation: 0,
      pan: { x: 0, y: 0 },
      flow: "paged",
      spread: "single",
    },
  });
  const update = useCallback((patch: Patch) => {
    if (patch.typing !== undefined)
      typingUntil.current = patch.typing ? Date.now() + 2800 : 0;
    const prev = local.current;
    if (patch.preview) previewPage.current = patch.view?.page ?? prev.view.page;
    local.current = {
      ...prev,
      ...patch,
      view: { ...prev.view, ...patch.view },
    };
    dirty.current = true;
  }, []);
  useEffect(() => {
    update({ name: displayName || guestName });
  }, [guestName, displayName, update]);
  useEffect(() => {
    update({ typing: false });
  }, [privateDraft, update]);
  useEffect(() => {
    function active() {
      activity.current = Date.now();
    }
    function visibility() {
      active();
      dirty.current = true;
    }
    active();
    window.addEventListener("pointermove", active);
    window.addEventListener("keydown", active);
    window.addEventListener("pointerdown", active);
    document.addEventListener("visibilitychange", visibility);
    const timer = setInterval(() => {
      const now = Date.now();
      if (local.current.typing && typingUntil.current < now)
        update({ typing: false });
      setMembers((old) => {
        if (
          !old.some(
            (p) => now - p.seen > 12000 || (p.typing && now - p.seen > 3200),
          )
        )
          return old;
        return old
          .filter((p) => now - p.seen < 18000)
          .map((p) =>
            now - p.seen > 12000
              ? { ...p, status: "disconnected", typing: false }
              : now - p.seen > 3200
                ? { ...p, typing: false }
                : p,
          );
      });
    }, 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointermove", active);
      window.removeEventListener("keydown", active);
      window.removeEventListener("pointerdown", active);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [update]);
  const status = useRealtimeReview(path, reload, true, {
    version,
    dirty,
    identify,
    read: () => {
      dirty.current = false;
      return {
        ...local.current,
        preview:
          local.current.view.page === previewPage.current
            ? local.current.preview
            : null,
        status:
          document.hidden || Date.now() - activity.current > 60000
            ? "idle"
            : "active",
        ...(privateDraft ? { preview: null, typing: false, cursor: null } : {}),
      };
    },
    receive: (p) => {
      const seen = Date.now();
      setMembers((old) => {
        const previous = old.find((m) => m.id === p.id);
        if (previous && previous.seq >= p.seq) return old;
        const hue =
          (parseInt(p.participant.slice(0, 8), 16) * 360) / 4294967296;
        const next = { ...p, seen, color: "hsl(" + hue + " 72% 31%)" };
        return previous
          ? old.map((m) => (m.id === p.id ? next : m))
          : [...old, next];
      });
    },
  });
  // Keep independent tab leases. Prefer the most recent active tab so closing
  // a background tab never disconnects a reviewer who is still here.
  const rank = { active: 2, idle: 1, disconnected: 0 };
  const grouped = new Map<string, Member>();
  for (const m of members) {
    const prev = grouped.get(m.participant);
    if (
      !prev ||
      rank[m.status] > rank[prev.status] ||
      (prev.status === m.status && m.seen > prev.seen)
    )
      grouped.set(m.participant, m);
  }
  const peers = Array.from(grouped.values());
  const leader = peers.find(
    (p) => p.participant === following && p.status !== "disconnected",
  );
  useEffect(() => {
    if (!following) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") follow("");
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [following]);
  return (
    <Live.Provider
      value={{
        self: displayName.trim() || guestName || defaultName,
        rename: setDisplayName,
        peers,
        leader,
        follow,
        update,
        status,
        guest: path.startsWith("review/"),
      }}
    >
      {children}
    </Live.Provider>
  );
}

export function Participants() {
  const room = useRoom();
  const [open, toggle] = useState(false);
  if (!room) return null;
  const { peers, leader, follow, status, guest, rename } = room;
  const online = peers.filter((p) => p.status !== "disconnected");
  const typing = online.filter((p) => p.typing).map((p) => p.name);
  return (
    <div
      className="live-bar"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <button
        type="button"
        className="live-stack"
        aria-label={
          "Participants, " + (online.length + 1) + " online, " + status
        }
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <i data-ready={status === "Live"} />
        {status}
        {online.slice(0, 4).map((p) => (
          <b
            key={p.id}
            style={{ background: p.color }}
            title={p.name + " · " + p.status}
          >
            {p.name.slice(0, 1).toUpperCase()}
          </b>
        ))}
        <span>{online.length + 1} online</span>
      </button>
      {leader && (
        <button type="button" className="live-stop" onClick={() => follow("")}>
          Stop following {leader.name}
        </button>
      )}
      <span role="status">
        {typing.length > 0 &&
          typing.join(", ") + (typing.length > 1 ? " are" : " is") + " typing…"}
      </span>
      {open && (
        <div className="live-list" aria-label="Review participants">
          {guest && (
            <label>
              Display name
              <input
                maxLength={80}
                defaultValue={room.self}
                placeholder="Guest"
                onChange={(e) => rename(e.target.value)}
              />
            </label>
          )}
          {!peers.length && <p>You’re the first here.</p>}
          {peers.map((p) => (
            <div key={p.id}>
              <b style={{ background: p.color }}>{p.name[0]}</b>
              <span>
                {p.name}
                <small>
                  {p.studio ? "Studio" : "Guest"} · {p.status}
                </small>
              </span>
              {p.status !== "disconnected" && (
                <button
                  type="button"
                  aria-label={"Follow " + p.name}
                  onClick={() => {
                    follow(p.participant);
                    toggle(false);
                  }}
                >
                  Follow
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FeedbackInput({
  internal = false,
  ...props
}: ComponentProps<"textarea"> & { internal?: boolean }) {
  const room = useRoom();
  const input = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  return (
    <>
      <textarea
        {...props}
        ref={input}
        placeholder="Write feedback or @mention someone"
        onBlur={() => {
          if (!internal) room?.update({ typing: false });
        }}
        onChange={(e) => {
          if (!internal)
            room?.update({ typing: Boolean(e.target.value.trim()) });
          setQuery(
            e.target.value
              .slice(0, e.target.selectionStart)
              .match(/(?:^|\s)@([^@\s]*)$/)?.[1] ?? null,
          );
        }}
      />
      {query !== null && (
        <span className="live-mentions">
          {room?.peers
            .filter(
              (p) =>
                p.status !== "disconnected" &&
                (!internal || p.studio) &&
                p.name.toLowerCase().startsWith(query.toLowerCase()),
            )
            .map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  const el = input.current!;
                  el.setRangeText(
                    "@" + p.name + " ",
                    el.selectionStart - query.length - 1,
                    el.selectionStart,
                    "end",
                  );
                  setQuery(null);
                  el.focus();
                }}
              >
                @{p.name}
              </button>
            ))}
        </span>
      )}
    </>
  );
}

export function FeedbackText({ body }: { body: string }) {
  const room = useRoom();
  const names = room
    ? [room.self, ...room.peers.map((p) => p.name)]
        .filter(Boolean)
        .map((n) => "@" + n)
        .sort((a, b) => b.length - a.length)
    : [];
  const parts: ReactNode[] = [];
  let start = 0;
  for (let i = body.indexOf("@"); i >= 0; i = body.indexOf("@", i + 1)) {
    const name = names.find((n) => body.startsWith(n, i));
    if (!name) continue;
    parts.push(
      body.slice(start, i),
      <mark key={i} data-self={name === "@" + room?.self}>
        {name}
      </mark>,
    );
    start = i + name.length;
    i = start - 1;
  }
  return (
    <>
      {parts}
      {body.slice(start)}
    </>
  );
}
