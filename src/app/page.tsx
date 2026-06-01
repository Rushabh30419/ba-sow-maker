"use client";

import { useEffect, useState } from "react";
import { SkeletonBlock } from "@/components/LoadingSpinner";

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
    body: "Generate the unclear technical points a developer must have answered before building.",
    icon: "fa-solid fa-circle-question",
    gradient: "from-pink-500 to-rose-500",
  },
  {
    title: "Statement of Work",
    body: "Full SOW: scope, exclusions, client responsibilities, risks, and acceptance criteria.",
    icon: "fa-solid fa-file-contract",
    gradient: "from-cyan-500 to-blue-500",
  },
  {
    title: "Milestones",
    body: "Phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
    icon: "fa-solid fa-bullseye",
    gradient: "from-emerald-500 to-teal-500",
  },
];

export default function Home() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects((d.projects || []).slice(0, 4)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700">
        <div className="relative max-w-6xl mx-auto px-5 py-20 text-center anim-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/20 backdrop-blur-sm px-5 py-2 text-sm font-medium text-white mb-6">
            <i className="fa-solid fa-wand-magic-sparkles"></i> BA assistant for agencies and freelancers
          </span>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Turn a raw brief into a Senior BA deliverable pack
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-white/90">
            Paste your project requirements once. Generate technical questions, a full Statement of
            Work, and a milestone plan — step by step.
          </p>
          <div className="mt-10 flex items-center justify-center gap-4">
            <a
              href="/projects/new"
              className="rounded-xl bg-white px-8 py-4 text-base font-bold text-violet-700 hover:shadow-xl transition-all"
            >
              <i className="fa-solid fa-plus mr-2"></i>Start a new project
            </a>
            <a
              href="/projects"
              className="rounded-xl border-2 border-white/50 px-8 py-4 text-base font-bold text-white hover:bg-white/10 transition-all"
            >
              <i className="fa-solid fa-folder-open mr-2"></i>View projects
            </a>
          </div>
        </div>
        <div className="absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-slate-100 to-transparent"></div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-ink mb-3">How it works</h2>
          <p className="text-slate-600">Three steps to professional deliverables</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 hover:shadow-lg hover:-translate-y-1 transition-all anim-slide-up"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div
                className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${f.gradient} text-white text-xl mb-4 shadow`}
              >
                <i className={f.icon}></i>
              </div>
              <h3 className="text-lg font-bold mb-2">{f.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent projects */}
      {loading ? (
        <div className="max-w-6xl mx-auto px-5 pb-16">
          <div className="rounded-2xl border border-slate-200 bg-white">
            <SkeletonBlock />
          </div>
        </div>
      ) : projects.length > 0 ? (
        <section className="max-w-6xl mx-auto px-5 pb-16">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-ink">Recent projects</h2>
            <a href="/projects" className="text-sm font-medium text-violet-600 hover:underline">
              See all <i className="fa-solid fa-arrow-right ml-1 text-xs"></i>
            </a>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {projects.map((p) => (
              <a
                key={p.id}
                href={`/projects/${p.id}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300 hover:shadow-lg transition-all"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                      p.status === "completed"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {p.status.replace("_", " ")}
                  </span>
                </div>
                <h3 className="font-semibold text-ink group-hover:text-violet-600 transition-colors">
                  {p.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {p.clientName || "No client"} · {p.steps.length}/3
                </p>
                <div className="mt-3 flex gap-1">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className={`h-1.5 flex-1 rounded-full ${
                        n <= p.steps.length
                          ? "bg-gradient-to-r from-violet-500 to-purple-500"
                          : "bg-slate-200"
                      }`}
                    ></div>
                  ))}
                </div>
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {/* CTA */}
      <section className="bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 py-16">
        <div className="max-w-4xl mx-auto text-center px-5">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to get started?</h2>
          <p className="text-white/90 mb-8">
            Join agencies and freelancers who deliver professional documents.
          </p>
          <a
            href="/projects/new"
            className="inline-block rounded-xl bg-white px-8 py-4 text-base font-bold text-violet-700 hover:shadow-xl transition-all"
          >
            <i className="fa-solid fa-rocket mr-2"></i>Create your first project
          </a>
        </div>
      </section>
    </main>
  );
}
