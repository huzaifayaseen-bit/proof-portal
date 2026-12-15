import { after } from "next/server";
import { setTimeout as delay } from "node:timers/promises";
import { outbox } from "@/adapters/email/outbox";
import { resend } from "@/adapters/email/resend";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/logger";
import * as repo from "@/repositories/notification-repo";
import { getProject, type Scope } from "@/repositories/project-repo";
import { emailReviewUrl } from "@/repositories/review-link-repo";
import { template, type Notice } from "./templates";

type Target = { workspaceId: string; projectId?: string };
async function deliver(
  s: Target,
  to: string,
  title: string,
  n: Notice,
  url: string,
  action: string,
) {
  const { workspaceId, projectId } = s,
    env = parseEnv();
  const message = template(title, n, url, action);
  const id = await repo.enqueue({
    workspaceId,
    projectId: projectId ?? null,
    recipientEmail: to,
    eventType: n.type,
    subject: message.subject,
  });
  const adapter =
    env.EMAIL_PROVIDER === "resend"
      ? resend(env.RESEND_API_KEY!, env.EMAIL_FROM!)
      : outbox();
  let receipt: string | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      receipt = await adapter.send({ to, ...message });
      break;
    } catch {
      log("notification.delivery_failed", {
        workspaceId,
        id,
        eventType: n.type,
        attempt,
      });
      if (attempt === 1) await delay(250);
    }
  }
  await repo.finish(workspaceId, id, receipt);
}
function schedule(type: repo.EventType, task: () => Promise<void>) {
  const failed = () => log("notification.dispatch_failed", { eventType: type });
  try {
    after(async () => {
      try {
        await task();
      } catch {
        failed();
      }
    });
  } catch {
    failed();
  }
}
export function notifyInvite(
  workspaceId: string,
  to: string,
  role: string,
  inviter: string,
  url: string,
) {
  schedule("workspace_invite", async () =>
    deliver(
      { workspaceId },
      to,
      await repo.workspaceName(workspaceId),
      { type: "workspace_invite", role, inviter },
      url,
      "Accept invitation",
    ),
  );
}
type ProjectEvent =
  | {
      type: "comment_added";
      annotationId: string;
      author: string;
      body: string;
      studio: boolean;
    }
  | { type: "version_published"; version: number }
  | { type: "revision_requested"; counter: string; summary: string }
  | {
      type: "project_approved";
      versions: string;
      by: string;
      at: string;
      url: string;
    };
export function notifyProject(s: Scope, event: ProjectEvent) {
  schedule(event.type, async () => {
    const p = await getProject(s);
    const notice: Notice =
      event.type === "comment_added"
        ? {
            ...event,
            version: await repo.commentVersion(s, event.annotationId),
          }
        : event.type === "version_published"
          ? { ...event, counter: p.revisionsUsed + " / " + p.revisionLimit }
          : event;
    const clientOnly =
      event.type === "version_published" ||
      (event.type === "comment_added" && event.studio);
    const jobs: Promise<void>[] = [];
    if (!clientOnly) {
      const projectUrl = new URL("/projects/" + p.id, parseEnv().APP_URL).href;
      for (const to of await repo.team(s.workspaceId))
        jobs.push(deliver(s, to, p.title, notice, projectUrl, "Open project"));
    }
    const client = p.clientEmail;
    if (client && (clientOnly || event.type === "project_approved")) {
      jobs.push(
        (async () => {
          const approval = event.type === "project_approved";
          const url = approval
            ? event.url + "#downloads"
            : await emailReviewUrl(s);
          if (url)
            await deliver(
              s,
              client,
              p.title,
              notice,
              url,
              approval ? "View approved files" : "Review proof",
            );
          else
            log("notification.no_active_link", {
              projectId: p.id,
              eventType: event.type,
            });
        })(),
      );
    }
    await Promise.all(jobs);
  });
}
