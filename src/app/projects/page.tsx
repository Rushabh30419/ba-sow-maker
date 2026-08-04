"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoader, SkeletonBlock } from "@/components/LoadingSpinner";
import ErrorBoundary from "@/components/ErrorBoundary";
import Link from "next/link";

interface ProjectRow {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  updatedAt: string;
  steps: { stepKey: string }[];
}

type StatusFilter = "all" | "draft" | "in_progress" | "completed";

const FILTERS: { key: StatusFilter; label: string; icon: string }[] = [
  { key: "all",         label: "All",         icon: "fa-layer-group" },
  { key: "draft",       label: "Draft",       icon: "fa-pen-to-square" },
  { key: "in_progress", label: "In progress", icon: "fa-spinner" },
  { key: "completed",   label: "Completed",   icon: "fa-circle-check" },
];

function statusBadge(s: string) {
  if (s === "completed")   return "badge badge-emerald";
  if (s === "in_progress") return "badge badge-cyan";
  return "badge badge-slate";
}

function deriveStatus(p: ProjectRow): string {
  if (p.status && p.status !== "draft") return p.status;
  if (p.steps.length === 0) return "draft";
  if (p.steps.length > 0 && p.status === "draft") return "in_progress";
  return p.status;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Search and status filtering happen server-side. Filtering in the browser
  // only ever searched the page already loaded, so anything past the first 25
  // was invisible to it.
  const load = useCallback(
    async (cursor?: string) => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("search", query.trim());
      if (filter !== "all") params.set("status", filter);
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`/api/projects?${params}`);
      if (!res.ok) throw new Error("Failed to load projects.");
      const d = await res.json();

      setProjects((prev) => (cursor ? [...prev, ...(d.projects || [])] : d.projects || []));
      setNextCursor(d.nextCursor ?? null);
    },
    [query, filter]
  );

  // Debounced so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      load()
        .catch(() => setError("Failed to load projects."))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      await load(nextCursor);
    } catch {
      setError("Failed to load more projects.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this project and all its deliverables?")) return;
    const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Could not delete that project.");
      return;
    }
    setProjects((p) => p.filter((x) => x.id !== id));
  }

  const counts = useMemo(() => {
    const c = { all: projects.length, draft: 0, in_progress: 0, completed: 0 };
    projects.forEach((p) => {
      const s = deriveStatus(p);
      if (s in c) (c as any)[s]++;
    });
    return c;
  }, [projects]);

  // The server already applied search and status, so this is the loaded set.
  const filtered = projects;

  if (loading) return <PageLoader message="Loading projects..." />;

  return (
    <ErrorBoundary>
      <main className="w-full min-h-[calc(100vh-64px)]">
        <div className="w-full px-5 py-8">
          <div className="max-w-6xl mx-auto">
            <div className="mb-6 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h1 className="text-3xl font-semibold text-primary">Projects</h1>
                <p className="text-muted mt-1 text-sm">Manage your SOW projects</p>
              </div>
              <Link
                href="/projects/new"
                className="brand-btn inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold"
              >
                <i className="fa-solid fa-plus"></i> New Project
              </Link>
            </div>

            {/* Search + filter pills */}
            <div className="card p-3 mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm"></i>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by project or client..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-hair bg-paper/50 text-sm input-base focus:bg-white focus:border-[var(--brand-secondary)]/30 focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]/10 transition"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto scroll-slim">
                {FILTERS.map((f) => {
                  const active = filter === f.key;
                  return (
                    <button
                      key={f.key}
                      onClick={() => setFilter(f.key)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition border ${
                        active
                          ? "bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-sm"
                          : "bg-white text-muted border-hair hover:border-[var(--brand-secondary)]/30 hover:text-[var(--brand-secondary)]"
                      }`}
                    >
                      <i className={`fa-solid ${f.icon} text-[10px]`}></i>
                      {f.label}
                      <span className={`text-[10px] tabular-nums ${active ? "text-white/80" : "text-muted"}`}>
                        {(counts as any)[f.key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="mb-6 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-5 py-4 text-sm text-[var(--danger)]">
                <i className="fa-solid fa-triangle-exclamation mr-2"></i>{error}
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="card p-16 text-center">
                <div className="mx-auto h-16 w-16 rounded-lg bg-paper flex items-center justify-center text-muted text-3xl mb-4">
                  <i className="fa-solid fa-folder-open"></i>
                </div>
                <p className="mb-1 text-lg font-semibold text-primary">
                  {projects.length === 0 ? "No projects yet" : "No projects match your filters"}
                </p>
                <p className="mb-5 text-sm text-muted">
                  {projects.length === 0
                    ? "Create your first project to start generating SOW documents"
                    : "Try a different search term or status filter"}
                </p>
                {projects.length === 0 && (
                  <Link
                    href="/projects/new"
                    className="brand-btn inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold"
                  >
                    <i className="fa-solid fa-plus"></i>Create your first project
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((p, idx) => {
                  const status = deriveStatus(p);
                  const pct = Math.min(100, (p.steps.length / 3) * 100);
                  return (
                    <Link
                      key={p.id} href={`/projects/${p.id}`}
                      className="group card card-hover p-5 anim-slide-up relative"
                      style={{ animationDelay: `${idx * 30}ms` }}
                    >
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          remove(p.id);
                        }}
                        className="absolute top-3 right-3 h-7 w-7 rounded-md text-muted hover:text-[var(--danger)] hover:bg-[var(--danger)]/5 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                        title="Delete project"
                      >
                        <i className="fa-solid fa-trash-can text-xs"></i>
                      </button>
                      <div className="flex items-center gap-3 mb-3">
                        <div
                          className="h-11 w-11 rounded-lg flex items-center justify-center text-white font-semibold shadow brand-bg"
                        >
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1 pr-7">
                          <h3 className="font-semibold text-primary group-hover:text-[var(--brand-secondary)] transition-colors truncate">
                            {p.name}
                          </h3>
                          <p className="text-xs text-muted truncate">{p.clientName || "No client"}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-muted font-medium">
                          {p.steps.length}/3 deliverables
                        </span>
                        <span className={statusBadge(status)}>{status.replace("_", " ")}</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-bar" style={{ width: `${pct}%` }}></div>
                      </div>
                      <p className="mt-3 text-xs text-muted">
                        <i className="fa-regular fa-clock mr-1"></i>
                        Updated {new Date(p.updatedAt).toLocaleDateString()}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}

            {nextCursor && (
              <div className="mt-6 text-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-lg border border-hair bg-white px-5 py-2.5 text-sm font-semibold text-primary transition hover:bg-paper disabled:opacity-50"
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </ErrorBoundary>
  );
}
