"use client";
import { useEffect, useState, useRef } from "react";
import { Loading } from "@/components/ui/Loading";
import { api, useData } from "@/components/studio/client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ErrorBoundary } from "@/components/ui";

import {
  BarChart3,
  CheckSquare,
  Menu,
  PanelLeft,
  Settings2,
  Users,
  CreditCard,
  Stamp,
  FolderOpen,
  ChevronRight,
  LogOut,
  X,
  ChevronsUpDown,
} from "lucide-react";
import { Brand } from "@/components/ui/Brand";

type Membership = { id: string; name: string; role: string };

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname(),
    router = useRouter();
  const { data, error, reload } = useData<{
    user: { name: string };
    workspace: Membership | null;
    memberships: Membership[];
  }>(path === "/onboarding" ? "auth/me?setup=1" : "auth/me");

  const [compact, setCompact] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const isProjects = path === "/dashboard" || path.startsWith("/projects/");

  useEffect(() => {
    if (error && path !== "/onboarding") {
      router.replace("/login");
    }
  }, [error, path, router]);

  const section = isProjects
    ? "Projects"
    : path === "/tasks"
      ? "Tasks"
      : path === "/insights"
        ? "Insights"
        : path === "/settings/watermarks"
          ? "Watermarks"
          : path === "/settings/team"
            ? "Team"
            : path === "/onboarding"
              ? "Studio setup"
              : path === "/settings/workspace"
                ? "Workspace settings"
                : "Billing";
  const studio = data?.workspace;
  const navigation = (
    <>
      <Link href="/dashboard" className="brand" aria-label="Proof Portal">
        <Brand />
      </Link>
      {studio && (
        <>
          <label className="studio-picker">
            <span className="initial">{studio.name.slice(0, 1)}</span>
            <span className="truncate">{studio.name}</span>
            <ChevronsUpDown size={15} />
            <select
              aria-label="Workspace"
              value={studio.id}
              onChange={async (e) => {
                await api("workspace/switch", { workspaceId: e.target.value });
                drawer.current?.close();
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
          </label>
          <nav
            aria-label="Studio navigation"
            onClick={() => drawer.current?.close()}
          >
            {(
              [
                ["Projects", "/dashboard", FolderOpen],
                ["Tasks", "/tasks", CheckSquare],
                ["Insights", "/insights", BarChart3],
                ["Team", "/settings/team", Users],
                ["Watermarks", "/settings/watermarks", Stamp],
                ["Workspace settings", "/settings/workspace", Settings2],
                ["Billing", "/settings/billing", CreditCard],
              ] as const
            ).map(([label, href, Icon]) =>
              label === "Billing" && studio.role === "member" ? null : (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  title={label}
                  aria-current={section === label ? "page" : undefined}
                >
                  <Icon size={19} />
                  <span>{label}</span>
                </Link>
              ),
            )}
          </nav>
        </>
      )}
      {data && (
        <div className="account">
          <span className="initial">
            {data.user.name
              .split(" ")
              .slice(0, 2)
              .map((n) => n[0])
              .join("")}
          </span>
          <span className="truncate">
            {data.user.name}
            <small>{studio?.role}</small>
          </span>
          <button
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await api("auth/logout", {});
              router.replace("/login");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      )}
    </>
  );
  return (
    <div className={compact ? "portal studio compact" : "portal studio"}>
      <a className="skip" href="#studio-main">
        Skip to content
      </a>
      <aside className="sidebar">{navigation}</aside>
      <dialog
        className="sidebar nav-drawer"
        ref={drawer}
        aria-label="Navigation"
      >
        <button
          className="drawer-close"
          aria-label="Close navigation"
          onClick={() => drawer.current?.close()}
        >
          <X size={18} />
        </button>
        {navigation}
      </dialog>
      <div className="studio-body">
        <nav aria-label="Breadcrumb" className="crumbs">
          <button
            className="desktop-toggle"
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!compact}
            onClick={() => setCompact(!compact)}
          >
            <PanelLeft size={18} />
          </button>
          <button
            className="mobile-toggle"
            aria-haspopup="dialog"
            aria-label="Open navigation"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu size={21} />
          </button>
          <span className="truncate">{studio?.name ?? "Proof Portal"}</span>
          <ChevronRight size={14} />
          {path.startsWith("/projects/") ? (
            <>
              <Link href="/dashboard">Projects</Link>
              <ChevronRight size={14} />
              <strong>Project workspace</strong>
            </>
          ) : (
            <strong aria-current="page">{section}</strong>
          )}
        </nav>
        <main
          id="studio-main"
          className={path.startsWith("/settings/") ? "settings" : undefined}
        >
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
    </div>
  );
}
