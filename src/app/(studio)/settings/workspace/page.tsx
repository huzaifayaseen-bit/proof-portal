"use client";
import { useState } from "react";
import Link from "next/link";
import { Action, api, useData } from "@/components/studio/client";
import { Field } from "@/components/ui/Field";
import { Loading } from "@/components/ui/Loading";

export default function WorkspaceSettings() {
  const { data, error, reload } = useData<{
    workspace: {
      name: string;
      defaultWatermarkText: string;
      brandLogoId: string | null;
      brandAccentColor: string | null;
      hidePoweredByBadge: boolean;
    };
    planTier: string;
    role: string;
  }>("workspace");
  const [logoStatus, setLogoStatus] = useState("");
  const [logoError, setLogoError] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Loading label="Loading settings" />;
  const custom = data.planTier === "studio";
  const canEdit = data.role !== "member";

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1>Workspace settings</h1>
        <p>Manage studio identity, white-label guest branding, and team alerts.</p>
      </div>

      <section className="sheet">
        <h2>Studio identity</h2>
        {!canEdit ? (
          <p>
            {data.workspace.name} · Only owners and admins can edit these
            settings.
          </p>
        ) : (
          <Action
            label="Save settings"
            submit={async (values) => {
              await api(
                "workspace",
                {
                  name: values.name,
                  defaultWatermarkText: custom
                    ? values.defaultWatermarkText
                    : values.name!.trim().slice(0, 60),
                },
                "PATCH",
              );
              window.location.reload();
            }}
          >
            <Field
              label="Studio name"
              name="name"
              defaultValue={data.workspace.name}
              minLength={2}
              maxLength={100}
              required
            />
            {custom && (
              <Field
                label="Default watermark text"
                name="defaultWatermarkText"
                defaultValue={data.workspace.defaultWatermarkText}
                required
                minLength={2}
                maxLength={60}
              />
            )}
            <p>
              {custom
                ? "Project and workspace presets take priority over this text."
                : "Your studio name appears on new previews."}{" "}
              <Link href="/settings/watermarks">Watermarks</Link>
            </p>
          </Action>
        )}
      </section>

      <section className="sheet">
        <div className="bar mb-2!">
          <h2 className="m-0!">White-label guest branding</h2>
          {!custom && <span className="pill">Studio plan</span>}
        </div>
        {!custom ? (
          <p className="text-sm">
            Custom workspace logos, brand accent colors, and removing the
            &ldquo;Powered by Proof Portal&rdquo; badge are included with Studio.{" "}
            {data.role === "owner" && (
              <Link href="/settings/billing">View plans</Link>
            )}
          </p>
        ) : !canEdit ? (
          <p className="text-sm">
            Only workspace owners and admins can update white-label branding.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <strong className="text-sm block">Workspace logo</strong>
              {data.workspace.brandLogoId && (
                <div className="flex items-center gap-3 p-3 rounded-xl border border-line bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/workspace/logo?v=${data.workspace.brandLogoId}`}
                    alt="Workspace brand logo"
                    className="h-8 w-auto object-contain"
                  />
                  <button
                    type="button"
                    className="btn-secondary ml-auto"
                    disabled={logoBusy}
                    onClick={async () => {
                      setLogoBusy(true);
                      setLogoError("");
                      setLogoStatus("");
                      try {
                        await api("workspace/logo", undefined, "DELETE");
                        setLogoStatus("Logo removed.");
                        await reload();
                      } catch (err) {
                        setLogoError(
                          err instanceof Error ? err.message : "Could not remove logo.",
                        );
                      } finally {
                        setLogoBusy(false);
                      }
                    }}
                  >
                    Remove logo
                  </button>
                </div>
              )}
              <label>
                Upload PNG, JPEG, or WebP logo (max 2 MB)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={logoBusy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setLogoBusy(true);
                    setLogoError("");
                    setLogoStatus("");
                    try {
                      const form = new FormData();
                      form.set("logo", file);
                      await api("workspace/logo", form, "POST");
                      setLogoStatus("Workspace logo updated.");
                      await reload();
                    } catch (err) {
                      setLogoError(
                        err instanceof Error ? err.message : "Logo upload failed.",
                      );
                    } finally {
                      setLogoBusy(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
              {logoError && <p role="alert">{logoError}</p>}
              {logoStatus && (
                <p role="status" className="text-sm font-semibold text-green-700">
                  {logoStatus}
                </p>
              )}
            </div>

            <Action
              label="Save branding"
              submit={async (values) => {
                await api(
                  "workspace",
                  {
                    brandAccentColor: values.brandAccentColor
                      ? values.brandAccentColor
                      : null,
                    hidePoweredByBadge: values.hidePoweredByBadge === "on",
                  },
                  "PATCH",
                );
                await reload();
              }}
            >
              <Field
                label="Brand accent color (hex)"
                name="brandAccentColor"
                defaultValue={data.workspace.brandAccentColor ?? ""}
                placeholder="#0F1115"
                pattern="^#[0-9a-fA-F]{6}$"
                hint="Optional 6-digit hex color used for guest review accents."
              />
              <label className="inline-check">
                <input
                  type="checkbox"
                  name="hidePoweredByBadge"
                  defaultChecked={data.workspace.hidePoweredByBadge}
                />
                Hide &ldquo;Powered by Proof Portal&rdquo; badge on client review
                links
              </label>
            </Action>
          </div>
        )}
      </section>

      <section className="sheet">
        <div className="bar mb-0!">
          <div>
            <h2 className="m-0!">Discord &amp; Slack webhooks</h2>
            <p className="text-sm mt-1">
              Send instant alerts to your studio channel when clients open links,
              comment, request revisions, or approve work.
            </p>
          </div>
          <Link className="btn-secondary" href="/settings/webhooks">
            Configure webhooks
          </Link>
        </div>
      </section>
    </div>
  );
}
