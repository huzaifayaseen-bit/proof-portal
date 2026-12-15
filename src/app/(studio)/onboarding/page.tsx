"use client";
import { Action, api } from "@/components/studio/client";
import { useState } from "react";
export default function Page() {
  const [studio, setStudio] = useState<Record<string, string>>();
  return (
    <section className="sheet max-w-xl mx-auto">
      <small>Step {studio ? 2 : 1} of 2</small>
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
          <label>
            Watermark label
            <input
              name="defaultWatermarkText"
              minLength={2}
              maxLength={60}
              placeholder="Defaults to your studio name"
            />
          </label>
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
              await api("onboarding", { ...studio, ...v });
              location.assign("/dashboard");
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
          </Action>
          <button onClick={() => setStudio(undefined)}>Back</button>
        </>
      )}
    </section>
  );
}
