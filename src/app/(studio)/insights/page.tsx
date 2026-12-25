"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  FolderOpen,
  Link2,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { useData } from "@/components/studio/client";
import { formatProjectStatus } from "@/domain/proofing/project-workflow";

type InsightsPayload = {
  rangeDays: number | null;
  summary: {
    totalProjects: number;
    activeProjects: number;
    approvedProjects: number;
    approvalRatePercent: number;
    avgTurnaroundHours: number | null;
    avgRevisionRounds: number;
    totalAssets: number;
    totalAnnotations: number;
    openAnnotations: number;
    resolvedAnnotations: number;
    resolutionRatePercent: number;
    internalAnnotations: number;
    activeReviewLinks: number;
  };
  statusBreakdown: { status: string; count: number }[];
  mediaMix: { mediaType: string; count: number }[];
  attentionProjects: {
    id: string;
    title: string;
    clientName: string;
    status: string;
    dueDate: string | null;
    revisionsUsed: number;
    revisionLimit: number;
    overdue: boolean;
  }[];
  recentApprovals: {
    id: string;
    title: string;
    clientName: string;
    approvedByName: string | null;
    approvedAt: string | null;
    revisionsUsed: number;
  }[];
};

function formatTurnaround(hours: number | null) {
  if (hours === null) return "—";
  if (hours < 24) return `${hours}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export default function InsightsPage() {
  const [range, setRange] = useState<"7" | "30" | "90" | "all">("30");
  const { data, error } = useData<InsightsPayload>(`insights?days=${range}`);

  useEffect(() => {
    document.title = "Insights | Proof Portal";
  }, []);

  const maxStatusCount = Math.max(
    1,
    ...(data?.statusBreakdown.map((s) => s.count) ?? [1]),
  );
  const maxMediaCount = Math.max(
    1,
    ...(data?.mediaMix.map((m) => m.count) ?? [1]),
  );

  return (
    <>
      <div className="bar project-heading">
        <div>
          <h1>Insights</h1>
          <p className="text-sm text-muted">
            Review turnaround, revision efficiency, and client approval throughput across your workspace.
          </p>
        </div>
        <div
          role="group"
          aria-label="Insights date range"
          className="visibility-switch"
        >
          {(
            [
              ["7", "7 days"],
              ["30", "30 days"],
              ["90", "90 days"],
              ["all", "All time"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={range === val}
              onClick={() => setRange(val)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <Loading label="Calculating workspace insights" />}

      {data && (
        <>
          <dl className="project-metrics" aria-label="Workspace KPI metrics">
            <div>
              <dt>
                <FolderOpen size={17} aria-hidden="true" /> Total projects
              </dt>
              <dd>{data.summary.totalProjects}</dd>
              <small className="text-xs text-muted">
                {data.summary.activeProjects} active
              </small>
            </div>
            <div className="metric-approved">
              <dt>
                <CheckCircle2 size={17} aria-hidden="true" /> Approval rate
              </dt>
              <dd>{data.summary.approvalRatePercent}%</dd>
              <small className="text-xs text-muted">
                {data.summary.approvedProjects} approved
              </small>
            </div>
            <div className="metric-review">
              <dt>
                <Clock3 size={17} aria-hidden="true" /> Avg. turnaround
              </dt>
              <dd>{formatTurnaround(data.summary.avgTurnaroundHours)}</dd>
              <small className="text-xs text-muted">Created to approved</small>
            </div>
            <div>
              <dt>
                <RefreshCw size={17} aria-hidden="true" /> Avg. revisions
              </dt>
              <dd>{data.summary.avgRevisionRounds}</dd>
              <small className="text-xs text-muted">Rounds per approval</small>
            </div>
            <div>
              <dt>
                <MessageSquare size={17} aria-hidden="true" /> Resolution rate
              </dt>
              <dd>{data.summary.resolutionRatePercent}%</dd>
              <small className="text-xs text-muted">
                {data.summary.resolvedAnnotations}/{data.summary.totalAnnotations}{" "}
                resolved
              </small>
            </div>
            <div>
              <dt>
                <Link2 size={17} aria-hidden="true" /> Live review links
              </dt>
              <dd>{data.summary.activeReviewLinks}</dd>
              <small className="text-xs text-muted">
                {data.summary.openAnnotations} open tasks
              </small>
            </div>
          </dl>

          <div className="studio-grid mt-5">
            <section className="sheet m-0!">
              <h2 className="flex items-center gap-2">
                <BarChart3 size={18} />
                Projects by stage
              </h2>
              <div className="insights-bars">
                {data.statusBreakdown.map((item) => (
                  <div key={item.status} className="insights-bar-row">
                    <div className="flex items-center justify-between text-sm">
                      <span>{formatProjectStatus(item.status)}</span>
                      <strong className="mono">{item.count}</strong>
                    </div>
                    <div className="insights-track">
                      <div
                        className={`insights-fill status-${item.status}`}
                        style={{
                          width: `${Math.round((item.count / maxStatusCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="sheet m-0!">
              <h2>Proof format mix ({data.summary.totalAssets})</h2>
              <div className="insights-bars">
                {data.mediaMix.map((item) => (
                  <div key={item.mediaType} className="insights-bar-row">
                    <div className="flex items-center justify-between text-sm">
                      <span className="capitalize">{item.mediaType}</span>
                      <strong className="mono">{item.count}</strong>
                    </div>
                    <div className="insights-track">
                      <div
                        className="insights-fill"
                        style={{
                          width: `${Math.round((item.count / maxMediaCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="studio-grid mt-5">
            <section className="sheet m-0!">
              <h2 className="flex items-center gap-2">
                <AlertTriangle size={18} />
                Bottlenecks &amp; attention needed
              </h2>
              {data.attentionProjects.length === 0 ? (
                <p className="text-sm text-muted">
                  No stalled or overdue projects in this period.
                </p>
              ) : (
                data.attentionProjects.map((p) => (
                  <div key={p.id} className="row">
                    <div>
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        {p.title} <ArrowUpRight size={14} />
                      </Link>
                      <p className="text-xs text-muted">
                        {p.clientName} · {p.revisionsUsed}/{p.revisionLimit}{" "}
                        revisions
                        {p.overdue ? " · Overdue" : ""}
                      </p>
                    </div>
                    <span className={`pill pill-${p.status}`}>
                      {formatProjectStatus(p.status)}
                    </span>
                  </div>
                ))
              )}
            </section>

            <section className="sheet m-0!">
              <h2 className="flex items-center gap-2">
                <CheckCircle2 size={18} />
                Recent approvals
              </h2>
              {data.recentApprovals.length === 0 ? (
                <p className="text-sm text-muted">
                  Approved projects will appear here once signed off by clients.
                </p>
              ) : (
                data.recentApprovals.map((p) => (
                  <div key={p.id} className="row">
                    <div>
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        {p.title} <ArrowUpRight size={14} />
                      </Link>
                      <p className="text-xs text-muted">
                        {p.clientName} · Signed by{" "}
                        {p.approvedByName ?? "Client"} · {p.revisionsUsed}{" "}
                        revisions
                      </p>
                    </div>
                    <span className="mono text-xs text-muted">
                      {p.approvedAt
                        ? new Date(p.approvedAt).toLocaleDateString()
                        : ""}
                    </span>
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
