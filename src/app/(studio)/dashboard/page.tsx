"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Plus,
  Search,
  ArrowUpRight,
  FolderOpen,
  Film,
  ListFilter,
  CircleAlert,
  CheckCircle2,
  MessageSquare,
  Clock3,
  X,
} from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Loading } from "@/components/ui/Loading";
import { Action, api, useData } from "@/components/studio/client";
import {
  formatProjectStatus,
  type ProjectNextAction,
} from "@/domain/proofing/project-workflow";

type Row = {
  project: {
    id: string;
    title: string;
    clientName: string;
    dueDate: string | null;
    status: string;
    revisionsUsed: number;
    revisionLimit: number;
  };
  coverId: string | null;
  latestVersion: number | null;
  assetCount: number;
  openFeedbackCount: number;
  hasLink: boolean;
  clientOpenedLink: boolean;
  nextAction: ProjectNextAction;
};

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function Dashboard() {
  const router = useRouter();
  const modal = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [now] = useState(() => Date.now());
  const { data, error, reload } = useData<Row[]>("projects");

  useEffect(() => {
    document.title = "Projects | Proof Portal";
  }, []);

  const rows = data?.filter(({ project: p, nextAction }) => {
    const matchesStatus = !filter || p.status === filter;
    const matchesSearch = (p.title + " " + p.clientName)
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesAttention =
      !needsAttentionOnly ||
      ["review_feedback", "record_payment", "release_files"].includes(
        nextAction.key,
      );
    return matchesStatus && matchesSearch && matchesAttention;
  });

  const attentionCount =
    data?.filter((r) =>
      ["review_feedback", "record_payment", "release_files"].includes(
        r.nextAction.key,
      ),
    ).length ?? 0;
  const awaitingCount =
    data?.filter(({ project }) => project.status === "in_review").length ?? 0;
  const approvedCount =
    data?.filter(({ project }) => project.status === "approved").length ?? 0;

  return (
    <>
      <div className="bar project-heading">
        <h1>Projects</h1>
        <button
          type="button"
          className="btn"
          onClick={() => {
            modal.current?.showModal();
            modal.current?.querySelector("input")?.focus();
          }}
        >
          <Plus size={18} />
          New project
        </button>
      </div>

      {!!data?.length && (
        <dl className="project-metrics" aria-label="Workspace project counts">
          <div>
            <dt><FolderOpen size={18} aria-hidden="true" /> Total projects</dt>
            <dd>{data.length}</dd>
          </div>
          <div className="metric-review pp-metric-review">
            <dt><Clock3 size={18} aria-hidden="true" /> In review</dt>
            <dd>{awaitingCount}</dd>
          </div>
          <div className="metric-attention pp-metric-attention">
            <dt><CircleAlert size={18} aria-hidden="true" /> Needs attention</dt>
            <dd>{attentionCount}</dd>
          </div>
          <div className="metric-completed pp-metric-completed">
            <dt><CheckCircle2 size={18} aria-hidden="true" /> Approved</dt>
            <dd>{approvedCount}</dd>
          </div>
        </dl>
      )}

      <section aria-label="Project list" className="project-list pp-panel">
        <div className="filters">
          <label>
            <Search size={17} />
            <input
              type="search"
              name="search"
              autoComplete="off"
              aria-label="Find a project"
              placeholder="Search projects or clients…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            <ListFilter size={17} />
            <select
              name="status"
              aria-label="Status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {[
                "draft",
                "in_review",
                "changes_requested",
                "revision_limit_reached",
                "approved",
                "archived",
              ].map((t) => (
                <option key={t} value={t}>
                  {formatProjectStatus(t)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-secondary attention"
            aria-pressed={needsAttentionOnly}
            onClick={() => setNeedsAttentionOnly((v) => !v)}
          >
            <CircleAlert size={16} />
            Needs attention <span>{attentionCount}</span>
          </button>
        </div>

        {error && <p role="alert">{error}</p>}
        {!data && !error && <Loading label="Loading projects" rows />}
        {rows?.length === 0 && (
          <div className="sheet empty-state">
            <FolderOpen size={30} aria-hidden="true" />
            <h2>{data?.length ? "No results" : "Start your first project"}</h2>
            <p className="mb-3">
              {data?.length
                ? "No matching projects."
                : "Choose New project to upload your first proofs and share a review link."}
            </p>
            {!!data?.length && (
              <button
                className="btn-secondary"
                onClick={() => {
                  setFilter("");
                  setSearch("");
                  setNeedsAttentionOnly(false);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
        {!!rows?.length && (
          <div className="project-table">
            <div className="columns column-labels">
              <span>Project</span>
              <span>Client</span>
              <span>Status</span>
              <span>Due date</span>
              <span>Next action</span>
            </div>
            {rows?.map(
              ({
                project: p,
                latestVersion,
                assetCount,
                openFeedbackCount,
                coverId,
                nextAction,
              }) => {
                const dueLabel = formatDate(p.dueDate);
                const overdue =
                  p.dueDate &&
                  p.status !== "approved" &&
                  p.status !== "archived" &&
                  p.dueDate.slice(0, 10) <
                    new Date(now).toISOString().slice(0, 10);
                return (
                  <article className="row columns" key={p.id}>
                    <div className="project-name">
                      {coverId ? (
                        <Image
                          width={46}
                          height={46}
                          alt=""
                          unoptimized
                          src={`/api/assets/${coverId}/preview`}
                        />
                      ) : (
                        <span className="folder">
                          {assetCount ? (
                            <Film size={20} />
                          ) : (
                            <FolderOpen size={21} />
                          )}
                        </span>
                      )}
                      <div>
                        <Link href={`/projects/${p.id}`}>{p.title}</Link>
                        <small>
                          {assetCount ? (
                            <>
                              {assetCount}{" "}
                              {assetCount === 1 ? "asset" : "assets"} ·{" "}
                              <b className="mono">v{latestVersion}</b>
                            </>
                          ) : (
                            "No assets yet"
                          )}
                          {openFeedbackCount > 0 && (
                            <span>
                              <MessageSquare size={12} />
                              {openFeedbackCount} open
                            </span>
                          )}
                        </small>
                      </div>
                    </div>
                    <span className="client-name">
                      <span className="client-initial" aria-hidden="true">
                        {p.clientName.charAt(0).toUpperCase()}
                      </span>
                      {p.clientName}
                    </span>
                    <span className={`pill pill-${p.status}`}>
                      {formatProjectStatus(p.status)}
                    </span>
                    <span className={overdue ? "project-due overdue" : "project-due"}>
                      {overdue && (
                        <>
                          <CircleAlert size={14} aria-label="Past due" />
                          <span className="sr-only">Past due </span>
                        </>
                      )}
                      {dueLabel ?? "—"}
                    </span>
                    <Link
                      href={`/projects/${p.id}?tab=${nextAction.section}`}
                      title={nextAction.description}
                      className="next-link"
                      data-tone={nextAction.tone}
                    >
                      {nextAction.label}
                      <ArrowUpRight size={15} />
                    </Link>
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>

      <dialog className="create" ref={modal} aria-label="New project">
        <div className="bar">
          <h2 className="m-0!">New project</h2>
          <button
            type="button"
            className="btn-ghost"
            aria-label="Close"
            onClick={() => modal.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <Action
          label="Create project"
          onCancel={() => modal.current?.close()}
          submit={async (v) => {
            const created = await api<{ id: string }>("projects", {
              title: v.title,
              clientName: v.clientName,
              ...(v.clientEmail ? { clientEmail: v.clientEmail } : {}),
              ...(v.brief ? { brief: v.brief } : {}),
              ...(v.agreedDeliverables
                ? { agreedDeliverables: v.agreedDeliverables }
                : {}),
              ...(v.dueDate ? { dueDate: v.dueDate } : {}),
              revisionLimit: Number(v.revisionLimit || 2),
              releaseMode: v.releaseMode === "manual" ? "manual" : "auto",
              paymentRequired: v.paymentRequired === "on",
            });
            modal.current?.close();
            await reload();
            router.push(`/projects/${created.id}`);
          }}
        >
          <fieldset>
            <legend>Project and client</legend>
            <Field
              label="Project title"
              required
              name="title"
              placeholder="e.g. Issue 04 — Six-Page Scene"
              minLength={2}
              maxLength={140}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Client name"
                required
                name="clientName"
                autoComplete="off"
                placeholder="e.g. Maya Lin"
                maxLength={120}
              />
              <Field
                label="Client email (optional)"
                type="email"
                name="clientEmail"
                autoComplete="off"
                spellCheck={false}
                placeholder="client@example.com"
              />
            </div>
          </fieldset>
          <fieldset>
            <legend>Scope and schedule</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Due date (optional)
                <input type="date" name="dueDate" />
              </label>
              <Field
                label="Included revision rounds"
                required
                name="revisionLimit"
                type="number"
                min={1}
                max={2147483647}
                defaultValue="2"
              />
            </div>
            <label>
              Project brief (studio notes)
              <textarea
                name="brief"
                rows={2}
                maxLength={4000}
                placeholder="Art direction, palette notes, or internal production milestones"
              />
            </label>
            <label>
              Agreed deliverables (shown to client)
              <textarea
                name="agreedDeliverables"
                rows={2}
                maxLength={4000}
                placeholder="e.g. 6 lettered comic pages (300 DPI PNG), 2 revision rounds included"
              />
            </label>
          </fieldset>
          <fieldset>
            <legend>Delivery</legend>
            <label>
              Release mode
              <select name="releaseMode" defaultValue="auto">
                <option value="auto">
                  Automatic after approval and any required payment
                </option>
                <option value="manual">
                  Studio-controlled release after approval
                </option>
              </select>
            </label>
            <label className="inline-check">
              <input type="checkbox" name="paymentRequired" defaultChecked />
              Require external payment confirmation and a screenshot before release
            </label>
          </fieldset>
        </Action>
      </dialog>
    </>
  );
}
