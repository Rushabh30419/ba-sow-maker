"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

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
  return n < 1 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function statusVariant(status: string): "success" | "warning" | "info" | "neutral" {
  if (status === "completed") return "success";
  if (status === "in_progress") return "warning";
  return "neutral";
}

export default function DashboardPage() {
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
      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="stat-card h-32 animate-pulse bg-paper" />
          ))}
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="max-w-7xl mx-auto px-6 py-8">
        <EmptyState
          icon={<i className="fa-solid fa-chart-line text-3xl" />}
          headline="Unable to load dashboard"
          body="Check your connection and try again."
          actionLabel="Retry"
          onAction={() => window.location.reload()}
        />
      </main>
    );
  }

  const { counts, usageThisMonth, recentProjects, recentActivity, activeJobs, tenant } = data;

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* ── Header ─────────────────────────────── */}
      <PageHeader
        title="Dashboard"
        action={
          <Link href="/projects/new">
            <Button variant="primary" size="sm">
              <i className="fa-solid fa-plus text-xs" /> New project
            </Button>
          </Link>
        }
      />

      {/* ── Active jobs banner ─────────────────── */}
      {activeJobs.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--brand-secondary)]/20 bg-[var(--brand-secondary)]/5 px-5 py-3.5 anim-fade-in">
          <i className="fa-solid fa-spinner fa-spin text-[var(--brand-secondary)]" />
          <p className="text-sm font-medium text-primary">
            {activeJobs.length} generation{activeJobs.length > 1 ? "s are" : " is"} running in{" "}
            <span className="font-semibold">{tenant.name}</span>
          </p>
        </div>
      )}

      {/* ── Stats grid ─────────────────────────── */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Projects */}
        <Card padding="sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted mb-2">Projects</p>
              <p className="text-3xl font-semibold text-primary">{counts.projects}</p>
              <p className="mt-1.5 text-xs text-muted">
                {counts.projectsInProgress} in progress · {counts.projectsCompleted} done
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-[var(--brand-primary)]/8 flex items-center justify-center text-[var(--brand-primary)]">
              <i className="fa-solid fa-folder-open"></i>
            </div>
          </div>
        </Card>

        {/* Deliverables */}
        <Card padding="sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted mb-2">Deliverables</p>
              <p className="text-3xl font-semibold text-primary">{counts.deliverables}</p>
              <p className="mt-1.5 text-xs text-muted">Generated documents</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-[var(--brand-secondary)]/8 flex items-center justify-center text-[var(--brand-secondary)]">
              <i className="fa-solid fa-file-lines"></i>
            </div>
          </div>
        </Card>

        {/* Knowledge base */}
        <Card padding="sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted mb-2">Knowledge base</p>
              <p className="text-3xl font-semibold text-primary">{counts.documents}</p>
              <p className="mt-1.5 text-xs text-muted">{counts.documentsIndexed} indexed</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-[var(--success)]/8 flex items-center justify-center text-[var(--success)]">
              <i className="fa-solid fa-database"></i>
            </div>
          </div>
        </Card>

        {/* Usage or Members */}
        <Card padding="sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted mb-2">
                {usageThisMonth ? "Spend this month" : "Members"}
              </p>
              <p className="text-3xl font-semibold text-primary">
                {usageThisMonth ? money(usageThisMonth.costUsd) : counts.members}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                {usageThisMonth
                  ? `${usageThisMonth.generations} gens · ${compact(usageThisMonth.inputTokens + usageThisMonth.outputTokens)} tokens`
                  : `in ${tenant.name}`
                }
              </p>
            </div>
            <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
              usageThisMonth ? "bg-[var(--brand-accent)]/8 text-[var(--brand-accent)]" : "bg-paper border border-hair text-muted"
            }`}>
              <i className={`fa-solid ${usageThisMonth ? "fa-coins" : "fa-users"}`}></i>
            </div>
          </div>
        </Card>
      </div>

      {/* ── Main content grid ───────────────────── */}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Recent projects */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg font-semibold text-primary">Recent projects</h2>
            <Link href="/projects" className="text-sm font-medium text-[var(--brand-secondary)] hover:text-[var(--brand-primary)] transition-colors">
              View all →
            </Link>
          </div>

          {recentProjects.length > 0 ? (
            <Card padding="none" className="divide-y divide-hair">
              {recentProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="flex items-center justify-between gap-4 p-4 hover:bg-paper transition-colors group"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-primary truncate group-hover:text-[var(--brand-secondary)] transition-colors">{p.name}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {p.clientName || "No client"} · {p.stepCount} deliverable{p.stepCount !== 1 ? "s" : ""} · {relative(p.updatedAt)}
                    </p>
                  </div>
                  <Badge variant={statusVariant(p.status)}>
                    {p.status.replace("_", " ")}
                  </Badge>
                </Link>
              ))}
            </Card>
          ) : (
            <EmptyState
              icon={<i className="fa-solid fa-folder-plus text-2xl" />}
              headline="No projects yet"
              body="Create your first project to get started."
              actionLabel="Create project"
              onAction={() => window.location.href = "/projects/new"}
            />
          )}
        </div>

        {/* Activity feed + Quick actions */}
        <div className="space-y-6">
          {/* Activity */}
          <div>
            <h2 className="font-serif text-lg font-semibold text-primary mb-4">Activity</h2>
            {recentActivity.length > 0 ? (
              <Card padding="none" className="max-h-[400px] overflow-y-auto scroll-slim">
                <div className="divide-y divide-hair">
                  {recentActivity.slice(0, 15).map((a) => (
                    <div key={a.id} className="flex items-start gap-3 px-4 py-3">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[var(--brand-secondary)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-primary">
                          <span className="font-medium">{a.actorName || "Someone"}</span>{" "}
                          {ACTION_LABEL[a.action] ?? a.action.replace(/[._]/g, " ")}
                        </p>
                        <p className="text-xs text-muted mt-0.5">{relative(a.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : (
              <Card padding="md">
                <p className="text-sm text-muted text-center py-4">No activity yet.</p>
              </Card>
            )}
          </div>

          {/* Quick actions */}
          <div>
            <h2 className="font-serif text-lg font-semibold text-primary mb-4">Quick actions</h2>
            <div className="space-y-2.5">
              <Link href="/projects/new" className="flex items-center gap-3 rounded-lg border border-hair p-3.5 hover:border-[var(--brand-secondary)] hover:bg-paper transition-all group">
                <span className="h-9 w-9 rounded-md bg-[var(--brand-primary)]/8 flex items-center justify-center text-[var(--brand-primary)] group-hover:bg-[var(--brand-primary)] group-hover:text-white transition-all">
                  <i className="fa-solid fa-plus text-sm"></i>
                </span>
                <div>
                  <p className="text-sm font-medium text-primary">New project</p>
                  <p className="text-xs text-muted">Start from a brief or RFP</p>
                </div>
              </Link>

              <Link href="/organizations" className="flex items-center gap-3 rounded-lg border border-hair p-3.5 hover:border-[var(--brand-secondary)] hover:bg-paper transition-all group">
                <span className="h-9 w-9 rounded-md bg-[var(--brand-secondary)]/8 flex items-center justify-center text-[var(--brand-secondary)] group-hover:bg-[var(--brand-secondary)] group-hover:text-white transition-all">
                  <i className="fa-solid fa-building text-sm"></i>
                </span>
                <div>
                  <p className="text-sm font-medium text-primary">Organizations</p>
                  <p className="text-xs text-muted">Manage workspaces & members</p>
                </div>
              </Link>

              <Link href="/analytics" className="flex items-center gap-3 rounded-lg border border-hair p-3.5 hover:border-[var(--brand-secondary)] hover:bg-paper transition-all group">
                <span className="h-9 w-9 rounded-md bg-[var(--brand-accent)]/8 flex items-center justify-center text-[var(--brand-accent)] group-hover:bg-[var(--brand-accent)] group-hover:text-white transition-all">
                  <i className="fa-solid fa-chart-line text-sm"></i>
                </span>
                <div>
                  <p className="text-sm font-medium text-primary">Usage analytics</p>
                  <p className="text-xs text-muted">View costs & token consumption</p>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
