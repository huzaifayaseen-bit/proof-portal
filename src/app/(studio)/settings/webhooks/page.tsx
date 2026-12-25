"use client";
import { useState } from "react";
import Link from "next/link";
import { Bell, Send, Trash2 } from "lucide-react";
import { api, useData } from "@/components/studio/client";
import { Loading } from "@/components/ui/Loading";
import {
  WEBHOOK_EVENTS,
  type WebhookEventType,
} from "@/domain/validation/webhook";

const eventLabels: Record<WebhookEventType, string> = {
  "review.opened": "Review opened",
  "feedback.submitted": "Feedback submitted",
  "revision.requested": "Revision requested",
  "project.approved": "Project approved",
};

type WebhookData = {
  role: "owner" | "admin" | "member";
  webhook: {
    provider: "slack" | "discord";
    maskedUrl: string;
    events: WebhookEventType[];
    enabled: boolean;
  } | null;
};

export default function WebhooksSettingsPage() {
  const { data, error, reload } = useData<WebhookData>("workspace/webhooks");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Loading label="Loading webhook settings" />;
  const canEdit = data.role !== "member";

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <p className="text-sm mb-1">
          <Link href="/settings/workspace">Workspace settings</Link> / Webhooks
        </p>
        <h1>Notifications &amp; webhooks</h1>
        <p>
          Receive instant alerts in Slack or Discord when clients interact with
          your proofs.
        </p>
      </div>

      {!canEdit ? (
        <section className="pp-panel p-6">
          <p className="text-sm">
            Only workspace owners and admins can configure incoming webhooks.
          </p>
        </section>
      ) : (
        <WebhookForm
          key={data.webhook?.maskedUrl ?? "empty"}
          initial={data.webhook}
          reload={reload}
        />
      )}
    </div>
  );
}

function WebhookForm({
  initial,
  reload,
}: {
  initial: WebhookData["webhook"];
  reload: () => Promise<void>;
}) {
  const [provider, setProvider] = useState<"slack" | "discord">(
    initial?.provider ?? "slack",
  );
  const [webhookUrl, setWebhookUrl] = useState("");
  const [events, setEvents] = useState<WebhookEventType[]>(
    initial?.events ?? [...WEBHOOK_EVENTS],
  );
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState("");
  const [err, setErr] = useState("");

  function toggleEvent(ev: WebhookEventType) {
    setEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev],
    );
  }

  return (
    <section className="pp-panel bg-raised! p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0! flex items-center gap-2">
          <Bell size={18} />
          Incoming webhook
        </h2>
        {initial && (
          <span className="pill">
            Configured · <span className="mono">{initial.maskedUrl}</span>
          </span>
        )}
      </div>

      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          setNotice("");
          try {
            await api(
              "workspace/webhooks",
              {
                provider,
                ...(webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {}),
                events,
                enabled,
              },
              "PUT",
            );
            setWebhookUrl("");
            setNotice("Webhook settings saved.");
            await reload();
          } catch (error) {
            setErr(
              error instanceof Error
                ? error.message
                : "Could not save webhook.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Provider
          <select
            name="provider"
            value={provider}
            onChange={(e) =>
              setProvider(e.target.value as "slack" | "discord")
            }
          >
            <option value="slack">Slack</option>
            <option value="discord">Discord</option>
          </select>
        </label>

        <label>
          Webhook URL
          <input
            type="url"
            name="webhookUrl"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            required={!initial}
            placeholder={
              initial
                ? `Saved (${initial.maskedUrl}) — paste a new URL to replace`
                : provider === "slack"
                  ? "https://hooks.slack.com/services/..."
                  : "https://discord.com/api/webhooks/..."
            }
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-ink mb-1">
            Events to send
          </legend>
          {WEBHOOK_EVENTS.map((ev) => (
            <label className="inline-check" key={ev}>
              <input
                type="checkbox"
                checked={events.includes(ev)}
                onChange={() => toggleEvent(ev)}
              />
              {eventLabels[ev]}
            </label>
          ))}
        </fieldset>

        <label className="inline-check">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Enable webhook alerts
        </label>

        {err && <p role="alert">{err}</p>}
        {notice && (
          <p role="status" className="text-sm font-semibold text-green-700">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save webhook"}
          </button>
          {initial && (
            <>
              <button
                type="button"
                className="btn-secondary"
                disabled={testing || busy}
                onClick={async () => {
                  setTesting(true);
                  setErr("");
                  setNotice("");
                  try {
                    await api("workspace/webhooks/test", {}, "POST");
                    setNotice("Test notification sent.");
                  } catch (error) {
                    setErr(
                      error instanceof Error
                        ? error.message
                        : "Test notification failed.",
                    );
                  } finally {
                    setTesting(false);
                  }
                }}
              >
                <Send size={15} />
                {testing ? "Sending…" : "Send test notification"}
              </button>
              <button
                type="button"
                className="btn-danger ml-auto"
                disabled={busy}
                onClick={async () => {
                  if (!confirm("Remove this workspace webhook?")) return;
                  setBusy(true);
                  setErr("");
                  setNotice("");
                  try {
                    await api("workspace/webhooks", undefined, "DELETE");
                    setNotice("Webhook removed.");
                    await reload();
                  } catch (error) {
                    setErr(
                      error instanceof Error
                        ? error.message
                        : "Could not remove webhook.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Trash2 size={15} />
                Remove
              </button>
            </>
          )}
        </div>
      </form>
    </section>
  );
}
