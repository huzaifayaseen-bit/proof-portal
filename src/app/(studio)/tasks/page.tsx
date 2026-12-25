"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FolderOpen,
  Lock,
  RotateCcw,
  User,
  X,
} from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { api, useData } from "@/components/studio/client";

type TaskRow = {
  id: string;
  projectId: string;
  projectTitle: string;
  clientName: string;
  projectStatus: string;
  projectDueDate: string | null;
  assetId: string;
  assetTitle: string;
  mediaType: string;
  assetVersionId: string;
  versionNumber: number;
  fileName: string;
  pinNumber: number;
  body: string;
  status: "open" | "resolved";
  visibility: "public" | "internal";
  authorName: string;
  authorType: "studio" | "client";
  assigneeUserId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  pageNumber: number;
  viewport: string | null;
  createdAt: string;
  updatedAt: string;
};

type TasksPayload = {
  currentUserId: string;
  tasks: TaskRow[];
  members: { id: string; name: string; email: string; role: string }[];
  projects: { id: string; title: string; clientName: string; status: string }[];
};

function formatDateLabel(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function TasksPage() {
  const { data, error, reload } = useData<TasksPayload>("tasks");
  const [dueFilter, setDueFilter] = useState<
    "all" | "overdue" | "soon" | "none"
  >("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">(
    "all",
  );
  const [createdSince, setCreatedSince] = useState<"all" | "7" | "30">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    document.title = "Tasks | Proof Portal";
  }, []);

  const filtered = (data?.tasks ?? []).filter((task) => {
    if (projectFilter !== "all" && task.projectId !== projectFilter) {
      return false;
    }
    if (statusFilter !== "all" && task.status !== statusFilter) {
      return false;
    }
    if (assigneeFilter === "me" && task.assigneeUserId !== data?.currentUserId) {
      return false;
    }
    if (assigneeFilter === "unassigned" && task.assigneeUserId !== null) {
      return false;
    }
    if (
      assigneeFilter !== "all" &&
      assigneeFilter !== "me" &&
      assigneeFilter !== "unassigned" &&
      task.assigneeUserId !== assigneeFilter
    ) {
      return false;
    }
    if (createdSince !== "all") {
      const cutoff = now - Number(createdSince) * 86400000;
      if (new Date(task.createdAt).getTime() < cutoff) return false;
    }
    const effectiveDue = task.dueDate ?? task.projectDueDate;
    if (dueFilter === "none" && effectiveDue !== null) return false;
    if (dueFilter === "overdue") {
      if (!effectiveDue) return false;
      if (new Date(effectiveDue).getTime() >= now || task.status === "resolved") {
        return false;
      }
    }
    if (dueFilter === "soon") {
      if (!effectiveDue) return false;
      const ms = new Date(effectiveDue).getTime();
      if (ms < now || ms > now + 7 * 86400000) return false;
    }
    return true;
  });

  function resetFilters() {
    setDueFilter("all");
    setProjectFilter("all");
    setAssigneeFilter("all");
    setStatusFilter("all");
    setCreatedSince("all");
  }

  async function patchTask(
    task: TaskRow,
    patch: {
      status?: "open" | "resolved";
      assigneeUserId?: string | null;
      dueDate?: string | null;
    },
  ) {
    setBusyId(task.id);
    try {
      await api(
        `projects/${task.projectId}/annotations/${task.id}`,
        patch,
        "PATCH",
      );
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  const hasCustomFilter =
    dueFilter !== "all" ||
    projectFilter !== "all" ||
    assigneeFilter !== "all" ||
    statusFilter !== "all" ||
    createdSince !== "all";

  return (
    <>
      <div className="bar project-heading">
        <div>
          <h1>Tasks</h1>
          <p className="text-sm text-muted">
            Track, assign, and resolve review comments across all workspace proofs.
          </p>
        </div>
      </div>

      <section className="sheet">
        <div className="tasks-filter-bar" aria-label="Task filters">
          <div className="tasks-filter-chips">
            <label className="task-chip">
              <Calendar size={14} aria-hidden="true" />
              <select
                aria-label="Due date filter"
                value={dueFilter}
                onChange={(e) =>
                  setDueFilter(
                    e.target.value as "all" | "overdue" | "soon" | "none",
                  )
                }
              >
                <option value="all">Any due date</option>
                <option value="overdue">Overdue</option>
                <option value="soon">Due within 7 days</option>
                <option value="none">No due date</option>
              </select>
            </label>

            <label className="task-chip">
              <FolderOpen size={14} aria-hidden="true" />
              <select
                aria-label="Project filter"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="all">All projects</option>
                {(data?.projects ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="task-chip task-chip-group">
              <User size={14} aria-hidden="true" />
              <select
                aria-label="Assignee filter"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
              >
                <option value="all">All assignees</option>
                <option value="me">Assigned to me</option>
                <option value="unassigned">Unassigned</option>
                {(data?.members ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              {assigneeFilter !== "all" && (
                <button
                  type="button"
                  className="task-chip-clear"
                  aria-label="Clear assignee filter"
                  onClick={() => setAssigneeFilter("all")}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <label className="task-chip">
              <CheckCircle2 size={14} aria-hidden="true" />
              <select
                aria-label="Task status filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "all" | "open" | "resolved",
                  )
                }
              >
                <option value="all">All tasks</option>
                <option value="open">Open tasks</option>
                <option value="resolved">Resolved tasks</option>
              </select>
            </label>

            <label className="task-chip">
              <Calendar size={14} aria-hidden="true" />
              <select
                aria-label="Created since filter"
                value={createdSince}
                onChange={(e) =>
                  setCreatedSince(e.target.value as "all" | "7" | "30")
                }
              >
                <option value="all">Created since</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </label>
          </div>

          {hasCustomFilter && (
            <button
              type="button"
              className="btn-ghost"
              onClick={resetFilters}
            >
              <RotateCcw size={14} />
              Reset filters
            </button>
          )}
        </div>

        {error && <p role="alert">{error}</p>}
        {!data && !error && <Loading label="Loading workspace tasks" />}

        {data && (
          <>
            <div className="tasks-table-wrap">
              <table className="tasks-table">
                <thead>
                  <tr>
                    <th>
                      Task <span className="task-count-pill">{filtered.length}</span>
                    </th>
                    <th>Assignee</th>
                    <th>Due by</th>
                    <th>File name</th>
                    <th>Project</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((task) => {
                    const effectiveDue = task.dueDate ?? task.projectDueDate;
                    const dueLabel = formatDateLabel(effectiveDue);
                    const dueInputVal = task.dueDate
                      ? task.dueDate.slice(0, 10)
                      : "";
                    const targetHref = `/projects/${task.projectId}?tab=proofs&version=${encodeURIComponent(
                      task.assetVersionId,
                    )}&note=${encodeURIComponent(task.id)}`;
                    return (
                      <tr
                        key={task.id}
                        className={task.status === "resolved" ? "is-done" : ""}
                      >
                        <td>
                          <div className="task-cell">
                            <button
                              type="button"
                              className="task-check-btn"
                              disabled={busyId === task.id}
                              aria-label={
                                task.status === "open"
                                  ? `Mark comment #${task.pinNumber} resolved`
                                  : `Reopen comment #${task.pinNumber}`
                              }
                              onClick={() =>
                                void patchTask(task, {
                                  status:
                                    task.status === "open"
                                      ? "resolved"
                                      : "open",
                                })
                              }
                            >
                              {task.status === "resolved" ? (
                                <CheckCircle2 size={18} className="text-emerald-600" />
                              ) : (
                                <Circle size={18} className="text-muted" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <Link href={targetHref} className="task-body-link">
                                <span className="mono font-semibold text-xs mr-1.5">
                                  #{task.pinNumber}
                                </span>
                                <span>{task.body}</span>
                              </Link>
                              <div className="text-xs text-muted flex items-center gap-2 mt-0.5 flex-wrap">
                                <span>
                                  {task.authorName} ({task.authorType})
                                </span>
                                {task.visibility === "internal" && (
                                  <span className="inline-flex items-center gap-1 text-amber-800">
                                    <Lock size={11} /> Internal
                                  </span>
                                )}
                                {task.viewport && (
                                  <span className="mono uppercase">
                                    {task.viewport}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <select
                            aria-label={`Assign task #${task.pinNumber}`}
                            className="task-inline-select"
                            disabled={busyId === task.id}
                            value={task.assigneeUserId ?? ""}
                            onChange={(e) =>
                              void patchTask(task, {
                                assigneeUserId: e.target.value || null,
                              })
                            }
                          >
                            <option value="">Unassigned</option>
                            {data.members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <div className="task-due-cell">
                            <input
                              type="date"
                              aria-label={`Due date for task #${task.pinNumber}`}
                              className="task-date-input"
                              disabled={busyId === task.id}
                              value={dueInputVal}
                              onChange={(e) =>
                                void patchTask(task, {
                                  dueDate: e.target.value || null,
                                })
                              }
                            />
                            {!task.dueDate && dueLabel && (
                              <span className="text-xs text-muted">
                                Project: {dueLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <Link href={targetHref} className="task-file-link">
                            <span>{task.assetTitle}</span>
                            <small className="mono text-xs text-muted block">
                              v{task.versionNumber} · {task.mediaType}
                            </small>
                          </Link>
                        </td>
                        <td>
                          <Link
                            href={`/projects/${task.projectId}`}
                            className="font-semibold text-sm hover:underline"
                          >
                            {task.projectTitle}
                          </Link>
                          <small className="block text-xs text-muted">
                            {task.clientName}
                          </small>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filtered.length === 0 && (
              <div className="tasks-empty-state">
                <div className="tasks-empty-icon">
                  <ClipboardCheck size={28} />
                </div>
                <h2>You&apos;re all set!</h2>
                <p>
                  You have no tasks for this filter criteria. Try changing your
                  filters.
                </p>
                {hasCustomFilter && (
                  <button
                    type="button"
                    className="btn-secondary mt-2"
                    onClick={resetFilters}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
