"use client";
import { Fragment, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { FeedbackAuthor } from "./MediaPinCanvas";

export function AuthorLabel({ authorName, authorType }: FeedbackAuthor) {
  return (
    <span className="feedback-author">
      <strong>{authorName}</strong>
      <small>{authorType === "studio" ? "Studio" : "Client"}</small>
    </span>
  );
}

const query = "(max-width: 800px)";
function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function FeedbackPane({
  open,
  close,
  contentKey,
  children,
}: {
  open: boolean;
  close: () => void;
  contentKey: string;
  children: ReactNode;
}) {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!open) {
      el.close();
      return;
    }
    el.showModal();
    const viewport = window.visualViewport;
    if (!viewport) return;
    // Mobile browsers can resize only the visual viewport for the keyboard.
    function fit() {
      if (!el || !viewport || viewport.scale !== 1) return;
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      el.style.bottom = inset + "px";
      el.style.setProperty("--visible", viewport.height + "px");
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [mobile, open]);
  const panel = (
    <aside aria-label="Feedback" className="feedback-panel">
      <Fragment key={contentKey}>{children}</Fragment>
    </aside>
  );
  return mobile ? (
    <dialog
      ref={dialog}
      aria-label="Feedback"
      className="comments-drawer"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      {panel}
    </dialog>
  ) : (
    panel
  );
}
