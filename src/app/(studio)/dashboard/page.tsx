"use client";
import { Loading } from "@/components/ui/Loading";
import { Action, api, useData } from "@/components/studio/client";
import { useState } from "react";
import Link from "next/link";
type Row = {
  project: {
    id: string;
    title: string;
    clientName: string;
    status: string;
    revisionsUsed: number;
    revisionLimit: number;
  };
  latestVersion: number | null;
  hasLink: boolean;
};
export default function Dashboard() {
  const [filter, setFilter] = useState(""),
    [search, setSearch] = useState("");
  const { data, error, reload } = useData<Row[]>("projects");
  const rows = data?.filter(
    ({ project: p }) =>
      (!filter || p.status === filter) &&
      (p.title + " " + p.clientName)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <h1>Projects</h1>
      <div className="studio-grid">
        <section className="sheet">
          <div className="bar">
            <label className="flex-1">
              Find a project
              <input
                type="search"
                placeholder="Project or client"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label>
              Status
              <select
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
                    {t.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          {!data && !error && <Loading label="Loading projects" />}
          {rows?.length === 0 && (
            <p>
              {data?.length
                ? "No matching projects."
                : "Add your first project to start sharing proofs."}
            </p>
          )}
          {rows?.map(({ project: p, latestVersion, hasLink }) => (
            <div className="row" key={p.id}>
              <div>
                <Link href={"/projects/" + p.id}>{p.title}</Link>
                <p>{p.clientName}</p>
              </div>
              <span>{p.status.replaceAll("_", " ")}</span>
              <small>
                {p.revisionsUsed} of {p.revisionLimit} revisions
                <br />
                {latestVersion ? "v" + latestVersion : "No proofs"} ·{" "}
                {hasLink ? "Link active" : "No active link"}
              </small>
            </div>
          ))}
        </section>
        <section className="sheet self-start">
          <h2>New project</h2>
          <Action
            label="Create project"
            submit={async (v) => {
              await api("projects", {
                ...v,
                revisionLimit: Number(v.revisionLimit),
              });
              await reload();
            }}
          >
            <label>
              Project title
              <input required name="title" minLength={2} maxLength={140} />
            </label>
            <label>
              Client name
              <input required name="clientName" maxLength={120} />
            </label>
            <label>
              Client email (optional)
              <input type="email" name="clientEmail" />
            </label>
            <label>
              Revision limit
              <input
                required
                name="revisionLimit"
                type="number"
                min={1}
                defaultValue="3"
              />
            </label>
          </Action>
        </section>
      </div>
    </>
  );
}
