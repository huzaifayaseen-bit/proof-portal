"use client";
import { Loading } from "@/components/ui/Loading";
import { api, useData, Action } from "@/components/studio/client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ErrorBoundary } from "@/components/ui";
type Membership = { id: string; name: string; role: string };
export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname(),
    router = useRouter();
  const { data, error, reload } = useData<{
    workspace: Membership | null;
    memberships: Membership[];
  }>(path === "/onboarding" ? "auth/me?setup=1" : "auth/me");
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
            {data.workspace.role !== "member" && (
              <Link href="/settings/billing">Billing</Link>
            )}
            <select
              aria-label="Workspace"
              value={data.workspace.id}
              onChange={async (e) => {
                await api("workspace/switch", { workspaceId: e.target.value });
                if (path === "/dashboard") location.reload();
                else {
                  await reload();
                  router.replace("/dashboard");
                }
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
              router.replace("/login");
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
            <Loading label="Loading studio" />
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
