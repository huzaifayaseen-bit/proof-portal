"use client";
import { useRouter } from "next/navigation";
import { Action, api } from "./client";
import { useState } from "react";
import { Brand } from "../ui/Brand";
import { Field } from "../ui/Field";
import Link from "next/link";
const labels = {
  register: "Create account",
  login: "Sign in",
  "forgot-password": "Send reset link",
  "reset-password": "Set new password",
  invite: "Accept invitation",
};
export function Auth({
  mode,
  token = "",
  plan = "",
  interval = "",
}: {
  mode: keyof typeof labels;
  token?: string;
  plan?: string;
  interval?: string;
}) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const join =
    token && mode !== "reset-password"
      ? "?invite=" + encodeURIComponent(token)
      : "";
  return (
    <main className="portal auth">
      <div className="auth-main">
        <Link href="/" className="brand">
          <Brand />
        </Link>
        <div className="auth-content">
          <h1>{labels[mode]}</h1>
          {mode === "login" && (
            <p>Welcome back. Sign in to your studio workspace.</p>
          )}
          {mode === "forgot-password" && (
            <p>Enter your email to get a password reset link.</p>
          )}
          {mode === "reset-password" && (
            <p>Choose a new password for your studio account.</p>
          )}
          {mode === "register" && !plan && (
            <p>
              {token
                ? "Use the email address on your invitation."
                : "Start your 14-day free trial."}
            </p>
          )}
          {mode === "register" && plan && (
            <p>
              {plan === "free"
                ? "Free forever — 1 seat, 2 active projects, 2 GB storage."
                : `${plan === "solo" ? "Solo" : "Studio"} · ${interval} after your 14-day trial`}
            </p>
          )}
          {mode === "invite" && (
            <p>Sign in with the invited email address first.</p>
          )}
          {sent ? (
            <p role="status">
              If you have an account, check your inbox for a reset link.
            </p>
          ) : (
            <Action
              label={labels[mode]}
              submit={async (values) => {
                if (mode === "invite") {
                  await api("invites/accept", { token });
                  router.replace("/dashboard");
                  return;
                }
                const response = await api<{ workspace?: unknown }>(
                  "auth/" + mode,
                  {
                    ...values,
                    ...(mode === "reset-password" ? { token } : {}),
                    ...(mode === "register" && plan
                      ? { selectedPlan: plan, interval }
                      : {}),
                  },
                );
                if (mode === "forgot-password") {
                  setSent(true);
                  return;
                }
                router.replace(
                  mode === "reset-password"
                    ? "/login"
                    : token
                      ? "/invite/" + encodeURIComponent(token)
                      : response.workspace
                        ? "/dashboard"
                        : plan === "free"
                          ? "/onboarding?plan=free"
                          : "/onboarding",
                );
              }}
            >
              {mode === "register" && (
                <Field
                  label="Your name"
                  name="name"
                  autoComplete="name"
                  maxLength={120}
                  required
                />
              )}
              {mode !== "reset-password" && mode !== "invite" && (
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  spellCheck={false}
                  autoComplete="email"
                  required
                />
              )}
              {mode !== "forgot-password" && mode !== "invite" && (
                <Field
                  label="Password"
                  hint={mode !== "login" ? "8 characters minimum" : undefined}
                  name={mode === "reset-password" ? "newPassword" : "password"}
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={8}
                  maxLength={256}
                  required
                />
              )}
            </Action>
          )}
          <div className="flex flex-wrap justify-between gap-4 mt-5">
            {mode !== "login" && <Link href={"/login" + join}>Sign in</Link>}
            {mode === "login" && (
              <Link href="/forgot-password">Forgot password?</Link>
            )}
            {(mode === "login" || mode === "invite") && (
              <Link href={"/register" + join}>Create account</Link>
            )}
          </div>
        </div>
      </div>
      <aside className="auth-art" aria-label="Example campaign proof">
        <div className="auth-sample">
          <span className="note-number">1</span>
          <div>
            <strong>Mia Chen</strong>
            <small className="mono">v2</small>
            <p>Love the new sunset. Let’s use this for the cover.</p>
          </div>
        </div>
        <strong>Amalfi campaign · Cover illustration</strong>
      </aside>
    </main>
  );
}
