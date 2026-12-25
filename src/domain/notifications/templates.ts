import type { EventType } from "@/repositories/notification-repo";
const headings = {
  comment_added: "New feedback",
  revision_requested: "Changes requested",
  version_published: "New proof available",
  project_approved: "Project approved",
  workspace_invite: "Studio invitation",
  review_reminder: "Review reminder",
} satisfies Record<EventType, string>;
const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export type Notice =
  | { type: "comment_added"; version: number; author: string; body: string }
  | { type: "revision_requested"; counter: string; summary: string }
  | { type: "version_published"; version: number; counter: string }
  | { type: "project_approved"; versions: string; at: string; by: string }
  | { type: "workspace_invite"; role: string; inviter: string }
  | { type: "review_reminder"; studioName: string };
function describe(n: Notice) {
  switch (n.type) {
    case "comment_added":
      return n.author + " on v" + n.version + " — " + n.body.slice(0, 240);
    case "revision_requested":
      return n.counter + " revisions used. " + n.summary;
    case "version_published":
      return (
        "Version v" +
        n.version +
        " is ready for review. " +
        n.counter +
        " revisions used."
      );
    case "project_approved":
      return n.by + " approved " + n.versions + " on " + n.at + ".";
    case "workspace_invite":
      return n.inviter + " invited you to join as " + n.role + ".";
    case "review_reminder":
      return n.studioName + " is waiting for your feedback or approval.";
  }
}
export function template(
  title: string,
  n: Notice,
  url: string,
  action: string,
) {
  const subject = headings[n.type] + " · " + title.replace(/[\r\n]/g, " ");
  const detail = describe(n);
  return {
    subject,
    text: [subject, detail, action, url].join("\n"),
    html:
      "<h1>" +
      escape(subject) +
      "</h1><p>" +
      escape(detail) +
      '</p><p><a href="' +
      escape(url) +
      '">' +
      escape(action) +
      "</a></p>",
  };
}
