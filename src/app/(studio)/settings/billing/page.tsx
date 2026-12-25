"use client";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Action, api, useData } from "@/components/studio/client";
import { plans, type Tier } from "@/domain/billing/entitlements";
type Interval = "monthly" | "annual";
type Details = {
  workspaceId: string;
  role: "owner" | "admin";
  planTier: Tier;
  billingInterval: Interval | null;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  graceEndsAt: string | null;
  writable: boolean;
  billingConfigured: boolean;
  simulator: boolean;
  hasCustomer: boolean;
  usage: {
    seats: number;
    pending: number;
    projects: number;
    storageBytes: number;
  };
  limits: (typeof plans)[Tier];
};
const names = { free: "Free", trial: "Trial", solo: "Solo", studio: "Studio" };
function Meter({
  label,
  value,
  limit,
  unit = "",
}: {
  label: string;
  value: number;
  limit: number | null;
  unit?: string;
}) {
  return (
    <div>
      <div className="flex justify-between gap-2 mb-2">
        <span>{label}</span>
        <strong className="mono">
          {Number(value.toFixed(2))} / {limit ?? "Unlimited"}
          {unit}
        </strong>
      </div>
      {limit !== null && (
        <progress
          className="w-full h-2 accent-action"
          aria-label={label}
          max={limit}
          value={Math.min(value, limit)}
        />
      )}
    </div>
  );
}
function Settings() {
  const { data: d, error, reload } = useData<Details>("billing/subscription");
  const query = useSearchParams(),
    router = useRouter();
  const [choice, choose] = useState<Interval>();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void reload();
    }, 8000);
    return () => clearInterval(timer);
  }, [reload]);
  if (!d) return <p role="status">{error || "Loading billing…"}</p>;
  const { planTier, usage, limits, status } = d,
    owner = d.role === "owner";
  const cycle = choice ?? d.billingInterval ?? "monthly";
  const simulated = query.get("plan"),
    interval = query.get("interval");
  async function simulate(action: string) {
    await api(
      "billing/simulate",
      action === "checkout"
        ? { action, planTier: simulated, billingInterval: interval }
        : { action },
    );
    router.replace("/settings/billing");
    await reload();
  }
  async function portal() {
    const { portalUrl } = await api<{ portalUrl: string }>(
      "billing/portal",
      {},
    );
    window.location.assign(portalUrl);
  }
  const manage = !d.simulator && d.hasCustomer && status !== "canceled";
  return (
    <>
      <h1>Billing &amp; usage</h1>
      {!d.billingConfigured && (
        <section className="sheet" role="status">
          <h2>Test checkout is disabled</h2>
          <p>
            To enable local test checkout, set{" "}
            <code>BILLING_PROVIDER=simulator</code> in
            <code> .env.local</code> and restart the development server.
          </p>
        </section>
      )}
      {(!d.writable || status === "past_due") && (
        <div className="sheet" role="alert">
          {!d.writable
            ? "Workspace writes are paused. Update billing to resume."
            : "Payment failed. Update your payment method by " +
              new Date(d.graceEndsAt!).toLocaleDateString() +
              " to keep working."}
        </div>
      )}
      {owner &&
        d.simulator &&
        query.get("simulate") === "checkout" &&
        query.get("workspaceId") === d.workspaceId &&
        (simulated === "solo" || simulated === "studio") &&
        (interval === "monthly" || interval === "annual") && (
          <section className="sheet">
            <h2>Test checkout</h2>
            <p>
              {names[simulated]} · {interval} · ${plans[simulated][interval]}.
              No payment will be taken.
            </p>
            <Action
              label="Confirm test checkout"
              submit={() => simulate("checkout")}
            />
            <button
              type="button"
              className="btn-secondary mt-2"
              onClick={() => router.replace("/settings/billing")}
            >
              Cancel
            </button>
          </section>
        )}
      <section className="sheet">
        <div className="bar">
          <div>
            <h2
              className={
                status === "past_due"
                  ? "pill pill-changes_requested"
                  : status === "active"
                    ? "pill pill-approved"
                    : "pill"
              }
            >
              {names[planTier]} · {status.replaceAll("_", " ")}
            </h2>
            <p>
              {d.billingInterval &&
                (d.billingInterval === "annual"
                  ? "Billed annually"
                  : "Billed monthly")}{" "}
              {d.currentPeriodEnd &&
                status !== "canceled" &&
                (d.cancelAtPeriodEnd || planTier === "trial"
                  ? "Ends "
                  : "Renews ") +
                  new Date(d.currentPeriodEnd).toLocaleDateString()}
            </p>
          </div>
          {owner && d.billingConfigured && d.hasCustomer && (
            <Action label="Manage subscription" submit={portal} />
          )}
        </div>
        <div className="meters grid gap-6 md:grid-cols-3">
          <Meter label="Team seats" value={usage.seats} limit={limits.seats} />
          <Meter
            label="Active projects"
            value={usage.projects}
            limit={limits.projects}
          />
          <Meter
            label="Storage"
            value={usage.storageBytes / 1024 ** 3}
            limit={limits.storageBytes / 1024 ** 3}
            unit=" GB"
          />
        </div>
        {!!usage.pending && (
          <small>Seats include {usage.pending} pending invitations.</small>
        )}
      </section>
      <div className="bar mt-8! mb-1!">
        <h2>Choose a plan</h2>
        <div className="flex gap-3">
          {(["monthly", "annual"] as const).map((i) => (
            <button
              key={i}
              className={cycle === i ? "btn" : "btn-secondary"}
              aria-pressed={cycle === i}
              onClick={() => choose(i)}
            >
              {i === "monthly" ? "Monthly" : "Annual"}
            </button>
          ))}
        </div>
      </div>
      {!owner && <p>Only the workspace owner can change plans.</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        {(["free", "solo", "studio"] as const).map((t) => {
          const plan = plans[t],
            selected =
              t === planTier &&
              (t === "free" || cycle === d.billingInterval) &&
              status !== "canceled";
          return (
            <article
              key={t}
              className="sheet billing-plan"
              data-plan={t}
              data-current={selected || undefined}
            >
              <h2>{names[t]}</h2>
              <strong className="billing-price">${plan[cycle]}</strong> /{" "}
              {t === "free" ? "forever" : cycle === "annual" ? "year" : "month"}
              {t !== "free" && cycle === "annual" && (
                <p>Save ${plan.monthly * 12 - plan.annual} a year</p>
              )}
              <p className="mt-4">
                {plan.seats} {plan.seats === 1 ? "seat" : "seats"} ·{" "}
                {plan.projects ?? "Unlimited"} active projects ·{" "}
                {plan.storageBytes / 1024 ** 3} GB
              </p>
              <p>
                {plan.customWatermark
                  ? "Custom watermark presets · White-label · Internal notes & passphrases"
                  : t === "solo"
                    ? "Studio name watermark · Certificates, reminders, Pay-to-Unlock & webhooks"
                    : "Studio name watermark · Proofed with Proof Portal guest footer"}
              </p>
              {selected ? (
                <strong className="block mt-5">Current plan</strong>
              ) : (
                t !== "free" &&
                owner &&
                d.billingConfigured && (
                  <Action
                    label={
                      manage ? "Manage plan in portal" : "Choose " + names[t]
                    }
                    submit={async () => {
                      if (manage) return portal();
                      const { checkoutUrl } = await api<{
                        checkoutUrl: string;
                      }>("billing/checkout", {
                        planTier: t,
                        billingInterval: cycle,
                      });
                      window.location.assign(checkoutUrl);
                    }}
                  />
                )
              )}
            </article>
          );
        })}
      </div>
      {owner && d.simulator && d.hasCustomer && status !== "canceled" && (
        <details className="sheet" open={query.get("simulate") === "portal"}>
          <summary>Local billing simulator</summary>
          <div className="flex gap-3 flex-wrap">
            <Action
              label="Fail payment"
              submit={() => simulate("invoice.payment_failed")}
            />
            <Action
              label="Pay invoice"
              submit={() => simulate("invoice.paid")}
            />
            <Action
              label="Cancel subscription"
              submit={() => simulate("customer.subscription.deleted")}
            />
          </div>
        </details>
      )}
    </>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Loading billing…</p>}>
      <Settings />
    </Suspense>
  );
}
