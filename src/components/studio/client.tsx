"use client";
import { UpgradePrompt } from "./UpgradePrompt";
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly upgrade = false,
  ) {
    super(message);
  }
}
export async function api<T = unknown>(
  path: string,
  input?: unknown,
  method = input ? "POST" : "GET",
): Promise<T> {
  const form = input instanceof FormData;
  const res = await fetch("/api/" + path, {
    method,
    headers: form ? {} : { "content-type": "application/json" },
    body: form ? input : input ? JSON.stringify(input) : null,
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      data?.error?.message ?? "Request failed. Please try again.",
      res.status,
      ["PLAN_LIMIT", "BILLING_LOCKED"].includes(data?.error?.code),
    );
  return data;
}
export function useData<T>(path: string) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const n = ++sequence.current;
    try {
      const response = await api<T>(path);
      if (n === sequence.current) {
        set(response);
        fail("");
      }
    } catch (e) {
      if (n === sequence.current) {
        set(undefined);
        fail(e instanceof Error ? e.message : "Unable to load.");
      }
    }
  }, [path]);
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  return { data, error, reload };
}
export function Action({
  children,
  submit,
  label,
}: {
  children?: ReactNode;
  submit: (data: Record<string, string>) => Promise<unknown>;
  label: string;
}) {
  const [upgrade, promptUpgrade] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        wait(true);
        fail("");
        try {
          const values: Record<string, string> = {};
          new FormData(form).forEach((v, k) => {
            if (typeof v === "string" && v) values[k] = v;
          });
          await submit(values);
          form.reset();
        } catch (err) {
          promptUpgrade(err instanceof ApiError && err.upgrade);
          fail(err instanceof Error ? err.message : "Try again.");
        } finally {
          wait(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert">
          {error}
          {upgrade && <UpgradePrompt />}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {busy ? "Working…" : label}
      </button>
    </form>
  );
}
