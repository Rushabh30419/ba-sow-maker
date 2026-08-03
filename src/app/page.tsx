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
    body: "Surface the unclear points a developer must have answered before building.",
    icon: "fa-solid fa-circle-question",
    color: "bg-pink-500",
  },
  {
    title: "Statement of Work",
    body: "Full SOW: scope, exclusions, client responsibilities, risks, acceptance criteria.",
    icon: "fa-solid fa-file-contract",
    color: "bg-cyan-500",
  },
  {
    title: "Milestones",
    body: "Phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
    icon: "fa-solid fa-bullseye",
    color: "bg-emerald-500",
  },
];

const DOC_VISUALS = [
  { key: "sow", label: "SOW", icon: "fa-file-contract", color: "bg-violet-500", rotate: "-6deg" },
  { key: "tq",  label: "TQs",  icon: "fa-circle-question", color: "bg-cyan-500",  rotate: "4deg" },
  { key: "ms",  label: "Plan", icon: "fa-bullseye",         color: "bg-emerald-500", rotate: "-3deg" },
];

function statusBadge(s: string) {
  if (s === "completed") return "badge badge-emerald";
  if (s === "in_progress") return "badge badge-cyan";
  return "badge badge-slate";
}

export default function Home() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ projects: 0, docs: 0, completed: 0 });

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => {
        const list: ProjectRow[] = d.projects || [];
        setProjects(list.slice(0, 4));
        const docs = list.reduce((acc, p) => acc + (p.steps?.length || 0), 0);
        const completed = list.filter((p) => p.status === "completed").length;
        setStats({ projects: list.length, docs, completed });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <main>
      {/* Hero — solid dark */}
      <section className="relative overflow-hidden hero-dark">
        <div className="relative max-w-6xl mx-auto px-5 py-20 text-center anim-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 backdrop-blur px-4 py-1.5 text-xs font-semibold text-white mb-6">
            <i className="fa-solid fa-wand-magic-sparkles text-cyan-300"></i> BA assistant for agencies & freelancers
          </span>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Turn a raw brief into a{" "}
            <span className="text-cyan-300">
              Senior BA deliverable pack
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-white/80">
            Paste your project requirements once. Generate technical questions, a full Statement of
            Work, and a milestone plan — step by step.
          </p>
          <div className="mt-10 flex items-center justify-center gap-4 flex-wrap">
            <a
              href="/projects/new"
              className="rounded-xl bg-white px-7 py-3.5 text-sm font-bold text-slate-900 hover:shadow-2xl transition-all hover:-translate-y-0.5"
            >
              <i className="fa-solid fa-plus mr-2 text-violet-600"></i>Start a new project
            </a>
            <a
              href="/projects"
              className="rounded-xl border border-white/30 bg-white/5 backdrop-blur px-7 py-3.5 text-sm font-bold text-white hover:bg-white/15 transition-all"
            >
              <i className="fa-solid fa-folder-open mr-2"></i>View projects
            </a>
          </div>

          {/* Floating doc visuals */}
          <div className="hidden md:flex absolute inset-y-0 left-0 right-0 items-center pointer-events-none">
            <div className="relative w-full max-w-6xl mx-auto h-full">
              {DOC_VISUALS.map((d, i) => (
                <div
                  key={d.key}
                  className="doc-visual absolute w-20 h-24 rounded-2xl bg-white/95 shadow-2xl flex flex-col items-center justify-center text-slate-800 border border-white/40"
                  style={{
                    top: i === 0 ? "20%" : i === 1 ? "55%" : "35%",
                    left: i === 0 ? "4%" : i === 1 ? "92%" : "88%",
                    transform: `rotate(${d.rotate})`,
                    animationDelay: `${i * 0.7}s`,
                  }}
                >
                  <span className={`h-9 w-9 rounded-xl ${d.color} flex items-center justify-center text-white text-base shadow-md`}>
                    <i className={d.icon}></i>
                  </span>
                  <span className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{d.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live stat cards */}
      <section className="max-w-6xl mx-auto px-5 -mt-10 relative z-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="stat-card anim-slide-up" style={{ animationDelay: "0ms" }}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total projects</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{loading ? "—" : stats.projects}</p>
              </div>
              <span className="stat-icon bg-violet-500">
                <i className="fa-solid fa-folder-open"></i>
              </span>
            </div>
          </div>
          <div className="stat-card anim-slide-up" style={{ animationDelay: "80ms" }}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Docs generated</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{loading ? "—" : stats.docs}</p>
              </div>
              <span className="stat-icon bg-cyan-500">
                <i className="fa-solid fa-file-lines"></i>
              </span>
            </div>
          </div>
          <div className="stat-card anim-slide-up" style={{ animationDelay: "160ms" }}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Completed</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{loading ? "—" : stats.completed}</p>
              </div>
              <span className="stat-icon bg-emerald-500">
                <i className="fa-solid fa-circle-check"></i>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-slate-900 mb-3">How it works</h2>
          <p className="text-slate-600">Three steps to professional deliverables</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="card card-hover p-6 anim-slide-up"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ${f.color} text-white text-xl mb-4 shadow-lg`}>
                <i className={f.icon}></i>
              </div>
              <h3 className="text-lg font-bold mb-2 text-slate-900">{f.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent projects */}
      {loading ? (
        <div className="max-w-6xl mx-auto px-5 pb-16">
          <div className="card">
            <SkeletonBlock />
          </div>
        </div>
      ) : projects.length > 0 ? (
        <section className="max-w-6xl mx-auto px-5 pb-16">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-slate-900">Recent projects</h2>
            <a href="/projects" className="text-sm font-semibold text-violet-600 hover:underline">
              See all <i className="fa-solid fa-arrow-right ml-1 text-xs"></i>
            </a>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {projects.map((p) => (
              <a
                key={p.id}
                href={`/projects/${p.id}`}
                className="group card card-hover p-5"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="h-11 w-11 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow brand-bg">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <span className={statusBadge(p.status)}>{p.status.replace("_", " ")}</span>
                </div>
                <h3 className="font-semibold text-slate-900 group-hover:text-violet-600 transition-colors">
                  {p.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {p.clientName || "No client"} · {p.steps.length}/3
                </p>
                <div className="mt-3 progress-track">
                  <div
                    className="progress-bar"
                    style={{ width: `${Math.min(100, (p.steps.length / 3) * 100)}%` }}
                  ></div>
                </div>
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {/* CTA — solid dark */}
      <section className="hero-dark py-20">
        <div className="max-w-4xl mx-auto text-center px-5 anim-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 backdrop-blur px-4 py-1.5 text-xs font-semibold text-white mb-5">
            <i className="fa-solid fa-rocket text-cyan-300"></i> Ready in minutes
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Stop writing SOWs from scratch
          </h2>
          <p className="text-white/75 mb-8 max-w-2xl mx-auto">
            Join agencies and freelancers who deliver professional documents with a single brief.
          </p>
          <a
            href="/projects/new"
            className="inline-block rounded-xl bg-white px-8 py-4 text-sm font-bold text-slate-900 hover:shadow-2xl transition-all hover:-translate-y-0.5"
          >
            <i className="fa-solid fa-rocket mr-2 text-violet-600"></i>Create your first project
          </a>
        </div>
      </section>
    </main>
  );
}
