"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Dashboard {
  tenant: { id: string; name: string; orgId: string; orgName: string };
  viewer: { orgRole: string; tenantRole: string | null; canSeeUsage: boolean };
  counts: {
    projects: number;
    projectsDraft: number;
    projectsInProgress: number;
    projectsCompleted: number;
    deliverables: number;
    documents: number;
    documentsIndexed: number;
    chatMessages: number;
    members: number;
  };
  usageThisMonth: {
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    generations: number;
  } | null;
  usageAllTime: { costUsd: number; generations: number } | null;
  activeJobs: { id: string; projectId: string; status: string; createdAt: string }[];
  recentProjects: {
    id: string;
    name: string;
    clientName: string | null;
    status: string;
    updatedAt: string;
    stepCount: number;
  }[];
  recentActivity: {
    id: string;
    action: string;
    actorName: string | null;
    targetType: string | null;
    createdAt: string;
  }[];
}

/** Human wording for the dotted audit action names. */
const ACTION_LABEL: Record<string, string> = {
  "project.created": "created a project",
  "project.updated": "updated a project",
  "project.deleted": "deleted a project",
  "document.uploaded": "uploaded a document",
  "document.deleted": "deleted a document",
  "tenant.created": "created this workspace",
  "tenant.updated": "renamed this workspace",
  "member.joined": "joined the workspace",
  "member.invited": "invited someone",
  "member.removed": "removed a member",
  "member.role_changed": "changed a member's role",
  "auth.login": "signed in",
  "auth.tenant_switched": "switched to this workspace",
};

function relative(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function money(n: number): string {
  // Fractions of a cent are normal here and rounding them to 0 reads as broken.
  return n < 1 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function statusBadge(s: string) {
  if (s === "completed") return "badge badge-emerald";
  if (s === "in_progress") return "badge badge-cyan";
  return "badge badge-slate";
}

function Stat({
  label,
  value,
  icon,
  color,
  hint,
  delay,
}: {
  label: string;
  value: string;
  icon: string;
  color: string;
  hint?: string;
  delay: number;
}) {
  return (
    <div className="stat-card anim-slide-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-mono uppercase tracking-wider text-muted">{label}</p>
          <p className="mt-2 text-3xl font-semibold text-primary">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </div>
        <span className={`stat-icon ${color}`}>
          <i className={`fa-solid ${icon}`} />
        </span>
      </div>
    </div>
  );
}

/**
 * Real, workspace-scoped metrics. Every figure is aggregated server-side; the
 * previous version counted whatever the first page of /api/projects returned,
 * so it quietly under-reported past 25 projects.
 */
export default function WorkspaceDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d?.dashboard ?? null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <section className="relative z-10 mx-auto -mt-10 max-w-6xl px-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="stat-card h-28 animate-pulse bg-paper" />
          ))}
        </div>
      </section>
    );
  }

  if (!data) return null;

  const { counts, usageThisMonth, recentProjects, recentActivity, activeJobs } = data;

  return (
    <>
      <section className="relative z-10 mx-auto -mt-10 max-w-6xl px-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Projects"
            value={String(counts.projects)}
            hint={`${counts.projectsInProgress} in progress · ${counts.projectsCompleted} complete`}
            icon="fa-folder-open"
            color="bg-[var(--brand-primary)]"
            delay={0}
          />
          <Stat
            label="Deliverables"
            value={String(counts.deliverables)}
            hint="generated documents"
            icon="fa-file-lines"
            color="bg-[var(--brand-secondary)]"
            delay={80}
          />
          <Stat
            label="Knowledge base"
            value={String(counts.documents)}
            hint={`${counts.documentsIndexed} indexed for retrieval`}
            icon="fa-database"
            color="bg-[var(--success)]"
            delay={160}
          />
          {usageThisMonth ? (
            <Stat
              label="Spend this month"
              value={money(usageThisMonth.costUsd)}
              hint={`${usageThisMonth.generations} generations · ${compact(
                usageThisMonth.inputTokens + usageThisMonth.outputTokens
              )} tokens`}
              icon="fa-coins"
              color="bg-[var(--brand-accent)]"
              delay={240}
            />
          ) : (
            <Stat
              label="Members"
              value={String(counts.members)}
              hint={`in ${data.tenant.name}`}
              icon="fa-users"
              color="bg-[var(--brand-accent)]"
              delay={240}
            />
          )}
        </div>

        {activeJobs.length > 0 && (
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-[var(--brand-secondary)]/30 bg-[var(--brand-secondary)]/5 px-5 py-3">
            <i className="fa-solid fa-spinner fa-spin text-[var(--brand-secondary)]" />
            <p className="text-sm font-medium text-primary">
              {activeJobs.length} generation {activeJobs.length === 1 ? "run is" : "runs are"}{" "}
              in progress in this workspace.
            </p>
          </div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-14">
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          {/* ── Recent projects ────────────────────────────────────── */}
          <div>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="font-serif text-lg font-semibold text-primary">Recent projects</h2>
              <Link href="/projects" className="text-sm font-medium text-[var(--brand-secondary)] hover:underline">
                View all
              </Link>
            </div>

            <div className="card divide-y divide-hair">
              {recentProjects.map((p) => (
                <Link
                  key={p.id} href={`/projects/${p.id}`}
                  className="flex items-center justify-between gap-3 p-4 transition hover:bg-paper"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-primary">{p.name}</p>
                    <p className="truncate text-xs text-muted">
                      {p.clientName || "No client"} &middot; {p.stepCount}{" "}
                      {p.stepCount === 1 ? "deliverable" : "deliverables"} &middot;{" "}
                      {relative(p.updatedAt)}
                    </p>
                  </div>
                  <span className={statusBadge(p.status)}>{p.status.replace("_", " ")}</span>
                </Link>
              ))}

              {recentProjects.length === 0 && (
                <div className="p-10 text-center">
                  <p className="text-sm text-muted">No projects in this workspace yet.</p>
                  <Link
                    href="/projects/new"
                    className="brand-btn mt-4 inline-block rounded-lg px-4 py-2 text-sm font-medium"
                  >
                    Create the first one
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* ── Activity ───────────────────────────────────────────── */}
          <div>
            <h2 className="mb-3 font-serif text-lg font-semibold text-primary">Activity</h2>
            <div className="card p-2">
              {recentActivity.map((a) => (
                <div key={a.id} className="flex items-start gap-3 px-3 py-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-secondary)]" />
                  <div className="min-w-0">
                    <p className="text-sm text-primary">
                      <span className="font-medium">{a.actorName || "Someone"}</span>{" "}
                      {ACTION_LABEL[a.action] ?? a.action.replace(/[._]/g, " ")}
                    </p>
                    <p className="text-xs text-muted">{relative(a.createdAt)}</p>
                  </div>
                </div>
              ))}

              {recentActivity.length === 0 && (
                  <p className="p-8 text-center text-sm text-muted">
                  Nothing has happened in this workspace yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
