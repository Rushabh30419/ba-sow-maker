"use client";

import { useEffect, useState } from "react";
import { PageLoader, SkeletonBlock } from "@/components/LoadingSpinner";
import ErrorBoundary from "@/components/ErrorBoundary";

interface ProjectRow {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  updatedAt: string;
  steps: { stepKey: string }[];
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects(d.projects || []))
      .catch(() => setError("Failed to load. Is MySQL configured and reachable?"))
      .finally(() => setLoading(false));
  }, []);

  async function remove(id: string) {
    if (!confirm("Delete this project and all its deliverables?")) return;
    await fetch(`/api/projects/${id}`, { method: "DELETE" });
    setProjects((p) => p.filter((x) => x.id !== id));
  }

  if (loading) return <PageLoader message="Loading projects..." />;

  return (
    <ErrorBoundary>
    <main className="w-full min-h-screen bg-slate-100">
      <div className="w-full px-5 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-ink">Projects</h1>
              <p className="text-slate-500 mt-1">Manage your SOW projects</p>
            </div>
            <a
              href="/projects/new"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-6 py-3 text-sm font-bold text-white hover:shadow-lg transition-all"
            >
              <i className="fa-solid fa-plus"></i> New Project
            </a>
          </div>

          {error && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              <i className="fa-solid fa-triangle-exclamation mr-2"></i>{error}
            </div>
          )}

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-20 text-center">
              <div className="text-6xl text-slate-300 mb-6">
                <i className="fa-solid fa-folder-open"></i>
              </div>
              <p className="mb-2 text-lg font-semibold text-slate-700">No projects yet</p>
              <p className="mb-6 text-sm text-slate-500">
                Create your first project to start generating SOW documents
              </p>
              <a
                href="/projects/new"
                className="inline-block rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-6 py-3 text-sm font-bold text-white hover:shadow-lg transition-all"
              >
                <i className="fa-solid fa-plus mr-2"></i>Create your first project
              </a>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <a
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="group relative rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300 hover:shadow-lg transition-all"
                >
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      remove(p.id);
                    }}
                    className="absolute top-3 right-3 text-slate-400 hover:text-red-500 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <i className="fa-solid fa-trash-can"></i>
                  </button>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white font-bold shadow">
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-ink group-hover:text-violet-600 transition-colors truncate">
                        {p.name}
                      </h3>
                      <p className="text-xs text-slate-500">{p.clientName || "No client"}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className={`h-1.5 w-8 rounded-full ${
                            n <= p.steps.length
                              ? "bg-gradient-to-r from-violet-500 to-purple-500"
                              : "bg-slate-200"
                          }`}
                        ></div>
                      ))}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                        p.status === "completed"
                          ? "bg-emerald-100 text-emerald-700"
                          : p.status === "in_progress"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {p.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    <i className="fa-regular fa-clock mr-1"></i>
                    Updated {new Date(p.updatedAt).toLocaleDateString()}
                  </p>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
    </ErrorBoundary>
  );
}
