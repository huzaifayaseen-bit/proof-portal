"use client";
import { LoaderCircle } from "lucide-react";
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
    readonly code?: string,
    readonly payload?: Record<string, unknown> | null,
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
      data?.error?.code,
      data,
    );
  return data;
}
export function useData<T>(path: string, onSuccess?: (data: T) => void) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const [errorObj, setErrorObj] = useState<ApiError | null>(null);
  const sequence = useRef(0);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);
  const reload = useCallback(async () => {
    const n = ++sequence.current;
    try {
      const response = await api<T>(path);
      if (n === sequence.current) {
        set(response);
        fail("");
        setErrorObj(null);
        onSuccessRef.current?.(response);
      }
    } catch (e) {
      if (n === sequence.current) {
        // Keep unsent review drafts mounted during a transient connection loss.
        // An authoritative denial must still discard the protected data.
        if (!(e instanceof ApiError) && !navigator.onLine && /^(projects|review)\//.test(path)) {
          return;
        }
        set(undefined);
        setErrorObj(e instanceof ApiError ? e : null);
        fail(e instanceof Error ? e.message : "Unable to load.");
      }
    }
  }, [path]);
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  return { data, error, errorObj, reload };
}
export function Action({
  children,
  submit,
  label,
  variant = "primary",
  onCancel,
}: {
  children?: ReactNode;
  submit: (data: Record<string, string>) => Promise<unknown>;
  label: string;
  onCancel?: () => void;
  variant?: "primary" | "secondary" | "danger";
}) {
  const [upgrade, promptUpgrade] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const buttonClass =
    variant === "secondary"
      ? "btn-secondary"
      : variant === "danger"
        ? "btn-danger"
        : "btn";
  const submitButton = (
    <button
      className={buttonClass + " action-submit"}
      disabled={busy}
      aria-busy={busy}
    >
      <span className={busy ? "invisible" : undefined}>{label}</span>
      {busy && (
        <span className="action-busy">
          <LoaderCircle
            aria-hidden="true"
            size={16}
            className="motion-safe:animate-spin"
          />
          Working…
        </span>
      )}
    </button>
  );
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
      {onCancel ? (
        <footer>
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          {submitButton}
        </footer>
      ) : (
        submitButton
      )}
    </form>
  );
}
