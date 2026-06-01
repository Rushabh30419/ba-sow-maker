"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface Step {
  stepKey: string;
  content: string | null;
  version: number;
  updatedAt: string;
}
interface Project {
  id: string;
  name: string;
  clientName: string | null;
  requirements: string | null;
  provider: string | null;
  model: string | null;
  status: string;
  steps: Step[];
}
interface Provider {
  key: string;
  label: string;
  model: string;
}

const STEP_META = [
  { key: "questions", label: "Technical Questions", n: 1 },
  { key: "sow", label: "Statement of Work", n: 2 },
  { key: "milestones", label: "Milestones", n: 3 },
];

export default function ProjectOverview({ params }: { params: { id: string } }) {
  const { id } = params;
  const [project, setProject] = useState<Project | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [editing, setEditing] = useState(false);
  const [reqDraft, setReqDraft] = useState("");
  const [flash, setFlash] = useState("");
  const [notFound, setNotFound] = useState(false);

  const reload = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}`);
    if (!res.ok) return setNotFound(true);
    const d = await res.json();
    setProject(d.project);
    setReqDraft(d.project.requirements || "");
  }, [id]);

  useEffect(() => {
    reload();
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => setProviders(d.providers || []));
  }, [reload]);

  const stepMap = useMemo(() => {
    const m: Record<string, Step> = {};
    project?.steps.forEach((s) => (m[s.stepKey] = s));
    return m;
  }, [project]);

  async function patch(p: Record<string, unknown>) {
    await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    });
    await reload();
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
  }

  if (notFound)
    return (
      <main className="mx-auto max-w-3xl px-5 py-12">
        <p className="text-red-600">Project not found.</p>
        <a href="/projects" className="text-sm text-brand hover:underline">
          ← Projects
        </a>
      </main>
    );
  if (!project)
    return <main className="mx-auto max-w-5xl px-5 py-12 text-slate-500">Loading…</main>;

  const generatedCount = project.steps.filter((s) => s.content).length;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <div className="mb-5 flex items-center justify-between">
        <a href="/projects" className="text-sm text-brand hover:underline">
          ← Projects
        </a>
        <span className="text-xs text-emerald-600">{flash}</span>
      </div>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{project.name}</h1>
          <p className="text-sm text-slate-500">
            {project.clientName || "No client"} · {generatedCount}/3 deliverables
          </p>
        </div>
        {generatedCount > 0 && (
          <a
            href={`/api/projects/${id}/export?step=all`}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Download full pack (.docx)
          </a>
        )}
      </header>

      {/* Requirements + engine */}
      <section className="mb-7 rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Brief and AI engine
          </h2>
          <button
            onClick={() => setEditing((v) => !v)}
            className="text-xs text-brand hover:underline"
          >
            {editing ? "Cancel" : "Edit brief"}
          </button>
        </div>

        {editing ? (
          <div className="space-y-2">
            <textarea
              className="h-44 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              value={reqDraft}
              onChange={(e) => setReqDraft(e.target.value)}
            />
            <button
              onClick={async () => {
                await patch({ requirements: reqDraft });
                setEditing(false);
              }}
              className="rounded-md bg-brand px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-dark"
            >
              Save brief
            </button>
          </div>
        ) : (
          <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-sm text-slate-600">
            {project.requirements || "-"}
          </p>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Provider</span>
            <select
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              value={project.provider || ""}
              onChange={(e) => patch({ provider: e.target.value })}
            >
              {providers.length === 0 && <option value="">none configured</option>}
              {providers.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} ({p.model})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Model override (optional)
            </span>
            <input
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              defaultValue={project.model || ""}
              onBlur={(e) => patch({ model: e.target.value || null })}
              placeholder="provider default"
            />
          </label>
        </div>
      </section>

      {/* Deliverable cards */}
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        Deliverables
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {STEP_META.map((s) => {
          const done = !!stepMap[s.key]?.content;
          return (
            <a
              key={s.key}
              href={`/projects/${id}/${s.key}`}
              className={`flex flex-col rounded-xl border bg-white p-5 transition hover:shadow-sm ${
                done ? "border-emerald-200" : "border-slate-200 hover:border-brand"
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
                  {s.n}
                </div>
                {done ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                    v{stepMap[s.key].version} ✓
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                    Not started
                  </span>
                )}
              </div>
              <h3 className="font-semibold">{s.label}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {done ? "Open to view, update or export" : "Open to generate"}
              </p>
            </a>
          );
        })}
      </div>

      <div className="mt-8">
        <a
          href={`/projects/${id}/questions`}
          className="rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Start the wizard →
        </a>
      </div>
    </main>
  );
}
