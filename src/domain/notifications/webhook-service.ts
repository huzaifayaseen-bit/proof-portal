import { after } from "next/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { database } from "@/db/runtime";
import { projects, workspaceWebhooks } from "@/db/schema";
import type { Studio } from "@/domain/auth/session";
import { AppError, NotFound } from "@/domain/errors";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { isSafeWebhookUrl } from "@/domain/validation/url";
import {
  WEBHOOK_EVENTS,
  type WebhookEventType,
  type webhookUpsertSchema,
} from "@/domain/validation/webhook";
import { log } from "@/lib/logger";

export type WebhookSender = (
  url: string,
  payload: { text?: string; content?: string },
) => Promise<void>;

const testHookState = globalThis as typeof globalThis & {
  __ppWebhookSender?: WebhookSender | undefined;
};

export function setTestWebhookSender(sender?: WebhookSender) {
  testHookState.__ppWebhookSender = sender;
}

export function maskWebhookUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    const tail = raw.slice(-4);
    return `${parsed.origin}/••••${tail}`;
  } catch {
    return "https://••••";
  }
}

async function deliverWebhook(
  url: string,
  provider: "slack" | "discord",
  text: string,
) {
  const payload = provider === "slack" ? { text } : { content: text };
  if (testHookState.__ppWebhookSender) {
    await testHookState.__ppWebhookSender(url, payload);
    return;
  }
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "error",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) {
    throw new Error(`Webhook HTTP ${response.status}`);
  }
}

export async function getWorkspaceWebhook(workspaceId: string) {
  const db = await database();
  const [row] = await db
    .select()
    .from(workspaceWebhooks)
    .where(eq(workspaceWebhooks.workspaceId, workspaceId));
  if (!row) return null;
  const events = Array.isArray(row.events)
    ? (row.events as WebhookEventType[]).filter((e) =>
        WEBHOOK_EVENTS.includes(e),
      )
    : [];
  return {
    provider: row.provider,
    maskedUrl: maskWebhookUrl(row.webhookUrl),
    events,
    enabled: row.enabled,
    updatedAt: row.updatedAt,
  };
}

export async function saveWorkspaceWebhook(
  s: Studio,
  input: z.infer<typeof webhookUpsertSchema>,
) {
  requireWorkspaceRole(s.role, "editWorkspace");
  const db = await database();
  const [existing] = await db
    .select()
    .from(workspaceWebhooks)
    .where(eq(workspaceWebhooks.workspaceId, s.workspaceId));

  const targetUrl =
    input.webhookUrl && input.webhookUrl.trim()
      ? input.webhookUrl.trim()
      : existing?.webhookUrl;

  if (!targetUrl || !isSafeWebhookUrl(targetUrl, input.provider)) {
    throw new AppError(
      400,
      "INVALID_WEBHOOK_URL",
      input.provider === "slack"
        ? "Enter a valid https://hooks.slack.com/services/... webhook URL."
        : "Enter a valid https://discord.com/api/webhooks/... URL.",
    );
  }

  const dedupedEvents = Array.from(new Set(input.events));
  const now = new Date();
  const [saved] = await db
    .insert(workspaceWebhooks)
    .values({
      workspaceId: s.workspaceId,
      provider: input.provider,
      webhookUrl: targetUrl,
      events: dedupedEvents,
      enabled: input.enabled,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: workspaceWebhooks.workspaceId,
      set: {
        provider: input.provider,
        webhookUrl: targetUrl,
        events: dedupedEvents,
        enabled: input.enabled,
        updatedAt: now,
      },
    })
    .returning();

  return {
    provider: saved!.provider,
    maskedUrl: maskWebhookUrl(saved!.webhookUrl),
    events: dedupedEvents,
    enabled: saved!.enabled,
    updatedAt: saved!.updatedAt,
  };
}

export async function deleteWorkspaceWebhook(s: Studio) {
  requireWorkspaceRole(s.role, "editWorkspace");
  await (await database())
    .delete(workspaceWebhooks)
    .where(eq(workspaceWebhooks.workspaceId, s.workspaceId));
}

export async function sendTestWorkspaceWebhook(s: Studio) {
  requireWorkspaceRole(s.role, "editWorkspace");
  const [row] = await (await database())
    .select()
    .from(workspaceWebhooks)
    .where(eq(workspaceWebhooks.workspaceId, s.workspaceId));
  if (!row) throw new NotFound();
  if (!isSafeWebhookUrl(row.webhookUrl, row.provider)) {
    throw new AppError(400, "INVALID_WEBHOOK_URL", "Configured webhook URL is invalid.");
  }
  try {
    await deliverWebhook(
      row.webhookUrl,
      row.provider,
      "Proof Portal test notification: Your studio webhook is connected.",
    );
    return { ok: true };
  } catch {
    throw new AppError(
      400,
      "WEBHOOK_DELIVERY_FAILED",
      "Could not reach webhook endpoint. Verify the URL and channel permissions.",
    );
  }
}

export function dispatchWorkspaceWebhook(
  scope: { workspaceId: string; projectId: string },
  event: WebhookEventType,
  detail: string,
) {
  const run = async () => {
    const db = await database();
    const [row] = await db
      .select()
      .from(workspaceWebhooks)
      .where(eq(workspaceWebhooks.workspaceId, scope.workspaceId));
    if (!row || !row.enabled) return;
    const subscribed = Array.isArray(row.events)
      ? (row.events as string[])
      : [];
    if (!subscribed.includes(event)) return;
    if (!isSafeWebhookUrl(row.webhookUrl, row.provider)) return;

    const [proj] = await db
      .select({ title: projects.title })
      .from(projects)
      .where(eq(projects.id, scope.projectId));
    const title = proj?.title ?? "Project";
    const text = `[Proof Portal] ${title} — ${detail}`;
    await deliverWebhook(row.webhookUrl, row.provider, text);
  };

  try {
    after(async () => {
      try {
        await run();
      } catch {
        log("webhook.dispatch_failed", {
          workspaceId: scope.workspaceId,
          projectId: scope.projectId,
          event,
        });
      }
    });
  } catch {
    log("webhook.schedule_failed", {
      workspaceId: scope.workspaceId,
      projectId: scope.projectId,
      event,
    });
  }
}
