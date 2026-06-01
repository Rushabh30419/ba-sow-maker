"use client";

import { useEffect, useState } from "react";

interface ProjectRow {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  updatedAt: string;
  steps: { stepKey: string }[];
}

const FEATURES = [
  {
    title: "Technical Questions",
    body: "Only the important, unclear technical points a developer must have answered before building. Pick the ones you want and copy them.",
  },
  {
    title: "Statement of Work",
    body: "A full SOW in the original format: scope, exclusions, client responsibilities, risks, failure workflows and measurable acceptance criteria.",
  },
  {
    title: "Milestones",
    body: "A phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
  },
];

export default function Home() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects((d.projects || []).slice(0, 4)))
      .catch(() => {});
  }, []);

  return (
    <main>
      {/* Hero */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50">
        <div className="mx-auto max-w-6xl px-5 py-16 text-center">
          <span className="inline-block rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
            BA assistant for agencies and freelancers
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">
            Turn a raw brief into a Senior BA deliverable pack
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600">
            Paste your project requirements once. Generate technical questions, a full
            Statement of Work, and a milestone plan, step by step. Eliminate assumptions,
            control scope, and reduce risk.
          </p>
          <div className="mt-7 flex items-center justify-center gap-3">
            <a
              href="/projects/new"
              className="rounded-md bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Start a new project
            </a>
            <a
              href="/projects"
              className="rounded-md border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-white"
            >
              View projects
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-5 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
                {i + 1}
              </div>
              <h3 className="mb-1.5 text-base font-semibold">{f.title}</h3>
              <p className="text-sm leading-relaxed text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent projects */}
      {projects.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 pb-16">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent projects</h2>
            <a href="/projects" className="text-sm text-brand hover:underline">
              See all
            </a>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {projects.map((p) => (
              <a
                key={p.id}
                href={`/projects/${p.id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 hover:border-brand hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">{p.name}</h3>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize text-slate-600">
                    {p.status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {p.clientName || "No client"} · {p.steps.length}/3 deliverables ·{" "}
                  {new Date(p.updatedAt).toLocaleDateString()}
                </p>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
