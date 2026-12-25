"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Action, api } from "@/components/studio/client";

function OnboardingForm() {
  const router = useRouter();
  const query = useSearchParams();
  const planTier = query.get("plan") === "free" ? "free" : undefined;
  const [studio, setStudio] = useState<Record<string, string>>();
  return (
    <section className="sheet setup">
      <progress aria-label="Studio setup" max={2} value={studio ? 2 : 1} />
      <small className="mono">Step {studio ? 2 : 1} of 2</small>
      <h1>{studio ? "Your first project" : "Set up your studio"}</h1>
      {!studio ? (
        <Action
          key="studio"
          label="Continue"
          submit={async (v) => setStudio(v)}
        >
          <label>
            Studio name
            <input name="studioName" minLength={2} maxLength={100} required />
          </label>
          <p>
            Your studio name appears on {planTier === "free" ? "Free" : "trial"}{" "}
            previews. Studio plans support custom watermark text.
          </p>
        </Action>
      ) : (
        <>
          <p>Leave both fields empty to add a project later.</p>
          <Action
            key="project"
            label="Open dashboard"
            submit={async (v) => {
              if (!!v.initialProjectTitle !== !!v.clientName)
                throw Error("Enter both a title and client name.");
              await api("onboarding", {
                ...studio,
                ...v,
                paymentRequired: v.paymentRequired === "on",
                ...(planTier ? { planTier } : {}),
              });
              router.replace("/dashboard");
            }}
          >
            <label>
              Project title
              <input name="initialProjectTitle" minLength={2} maxLength={140} />
            </label>
            <label>
              Client name
              <input name="clientName" maxLength={120} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="paymentRequired" defaultChecked />
              Require a payment screenshot and studio confirmation before release
            </label>
          </Action>
          <button
            className="btn-ghost mt-3"
            onClick={() => setStudio(undefined)}
          >
            Back
          </button>
        </>
      )}
    </section>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading setup…</p>}>
      <OnboardingForm />
    </Suspense>
  );
}
