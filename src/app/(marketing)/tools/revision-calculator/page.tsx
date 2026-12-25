"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, Check, Copy } from "lucide-react";

export default function RevisionCalculatorPage() {
  const [projectRate, setProjectRate] = useState(1200);
  const [includedRounds, setIncludedRounds] = useState(2);
  const [extraRounds, setExtraRounds] = useState(3);
  const [hoursPerExtraRound, setHoursPerExtraRound] = useState(2.5);
  const [hourlyValue, setHourlyValue] = useState(85);
  const [copied, setCopied] = useState(false);

  const unpaidHours = Math.max(0, extraRounds) * Math.max(0, hoursPerExtraRound);
  const lostRevenue = Math.round(unpaidHours * Math.max(0, hourlyValue));
  const annualLost = lostRevenue * 12;

  const clause = `Scope & Revisions Policy: This project fee ($${projectRate.toLocaleString()}) includes ${includedRounds} consolidated round${includedRounds === 1 ? "" : "s"} of revisions. All feedback for a round must be submitted together before work resumes. Additional revision rounds beyond the included ${includedRounds} will be billed at $${hourlyValue}/hour (estimated $${Math.round(hoursPerExtraRound * hourlyValue)} per round) upon written approval.`;

  async function copyClause() {
    try {
      await navigator.clipboard.writeText(clause);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main id="main">
      <section className="pp-hero-wash py-10 border-b border-line">
        <div className="wrap text-center max-w-3xl">
          <span className="pill mx-auto mb-3">
            <Calculator size={14} /> Free scope-creep calculator
          </span>
          <h1>Freelance Revision &amp; Scope-Creep Calculator</h1>
          <p className="mt-3 text-muted text-base sm:text-lg">
            See what unbilled revision rounds really cost your studio and
            generate a clear contract policy clause in seconds.
          </p>
        </div>
      </section>

      <section className="wrap py-10 space-y-8">
        <div className="pp-panel bg-raised! max-w-5xl mx-auto p-6 sm:p-8 border border-line grid md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-xl! text-left! font-medium">
              Your project numbers
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm font-semibold">
                Project rate ($)
                <input
                  type="number"
                  min={0}
                  value={projectRate}
                  onChange={(e) => setProjectRate(Number(e.target.value) || 0)}
                  className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Hourly value ($)
                <input
                  type="number"
                  min={0}
                  value={hourlyValue}
                  onChange={(e) => setHourlyValue(Number(e.target.value) || 0)}
                  className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Included rounds
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={includedRounds}
                  onChange={(e) =>
                    setIncludedRounds(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Extra unbilled rounds
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={extraRounds}
                  onChange={(e) => setExtraRounds(Number(e.target.value) || 0)}
                  className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
                />
              </label>
            </div>

            <label className="block text-sm font-semibold">
              Average hours per extra round
              <input
                type="number"
                min={0}
                step={0.5}
                value={hoursPerExtraRound}
                onChange={(e) =>
                  setHoursPerExtraRound(Number(e.target.value) || 0)
                }
                className="mt-1.5 w-full rounded-xl border border-control-border px-3 py-2.5 text-sm font-normal"
              />
            </label>
          </div>

          <div className="space-y-5">
            <div className="pp-metric-attention rounded-2xl p-5">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Estimated Unpaid Scope Creep
              </span>
              <div className="mt-2 flex items-baseline gap-3">
                <strong className="text-4xl font-bold tabular-nums">
                  ${lostRevenue.toLocaleString()}
                </strong>
                <span className="text-sm">per project</span>
              </div>
              <p className="mt-2 text-sm text-ink!">
                {unpaidHours.toFixed(1)} unpaid hours per project ·{" "}
                <strong className="tabular-nums">
                  ${annualLost.toLocaleString()}/year
                </strong>{" "}
                across 12 projects.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="revision-clause"
                  className="text-sm font-semibold"
                >
                  Revision Policy Clause
                </label>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void copyClause()}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? "Copied" : "Copy clause"}
                </button>
              </div>
              <textarea
                id="revision-clause"
                readOnly
                rows={4}
                value={clause}
                className="w-full rounded-xl border border-control-border bg-surface p-3 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto rounded-3xl bg-ink text-raised p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <strong className="text-lg block">
              Enforce your revision limit automatically with Proof Portal
            </strong>
            <p className="text-sm text-(--media-muted)">
              Stop chasing approvals and free revisions — Try Proof Portal Free.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 rounded-full px-5 min-h-11 font-semibold text-sm bg-signal text-ink hover:bg-raised"
          >
            Try Proof Portal Free <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
