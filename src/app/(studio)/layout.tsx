"use client";
import { api, useData, Action } from "@/components/studio/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ErrorBoundary } from "@/components/ui";
type Membership = { id: string; name: string; role: string };
export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname();
  const { data, error } = useData<{
    workspace: Membership | null;
    memberships: Membership[];
  }>("auth/me");
  return (
    <div className="portal">
      <header className="bar">
        <Link href="/dashboard" className="brand">
          Proof Portal
        </Link>
        {data?.workspace && (
          <>
            <Link href="/dashboard">Projects</Link>
            <Link href="/settings/team">Team</Link>
            <select
              aria-label="Workspace"
              value={data.workspace.id}
              onChange={async (e) => {
                await api("workspace/switch", { workspaceId: e.target.value });
                location.assign("/dashboard");
              }}
            >
              {data.memberships.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {m.role}
                </option>
              ))}
            </select>
          </>
        )}
        {data && (
          <Action
            label="Sign out"
            submit={async () => {
              await api("auth/logout", {});
              location.assign("/login");
            }}
          />
        )}
      </header>
      <main>
        <ErrorBoundary>
          {error ? (
            <p role="alert">
              {error} <Link href="/login">Sign in</Link>
            </p>
          ) : !data ? (
            "Loading studio…"
          ) : !data.workspace && path !== "/onboarding" ? (
            <Link href="/onboarding">Finish studio setup</Link>
          ) : (
            children
          )}
        </ErrorBoundary>
      </main>
    </div>
  );
}
