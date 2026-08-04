"use client";

import WorkspaceDashboard from "@/components/WorkspaceDashboard";
import Link from "next/link";

const FEATURES = [
  {
    title: "Technical Questions",
    body: "Surface the unclear points a developer must have answered before building.",
    icon: "fa-solid fa-circle-question",
    color: "bg-[var(--brand-accent)]",
  },
  {
    title: "Statement of Work",
    body: "Full SOW: scope, exclusions, client responsibilities, risks, acceptance criteria.",
    icon: "fa-solid fa-file-contract",
    color: "bg-[var(--brand-secondary)]",
  },
  {
    title: "Milestones",
    body: "Phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
    icon: "fa-solid fa-bullseye",
    color: "bg-[var(--success)]",
  },
];

const DOC_VISUALS = [
  { key: "sow", label: "SOW", icon: "fa-file-contract", color: "bg-[var(--brand-primary)]", rotate: "-6deg" },
  { key: "tq",  label: "TQs",  icon: "fa-circle-question", color: "bg-[var(--brand-secondary)]",  rotate: "4deg" },
  { key: "ms",  label: "Plan", icon: "fa-bullseye",         color: "bg-[var(--success)]", rotate: "-3deg" },
];

export default function Home() {
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden hero-dark">
        <div className="relative max-w-6xl mx-auto px-5 py-20 text-center anim-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 backdrop-blur px-4 py-1.5 text-xs font-semibold text-white mb-6">
            <i className="fa-solid fa-wand-magic-sparkles text-[var(--brand-accent)]"></i> BA assistant for agencies & freelancers
          </span>
          <h1 className="mx-auto max-w-3xl font-serif text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Turn a raw brief into a{" "}
            <span className="text-[var(--brand-accent)]">
              Senior BA deliverable pack
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-white/80">
            Paste your project requirements once. Generate technical questions, a full Statement of
            Work, and a milestone plan — step by step.
          </p>
          <div className="mt-10 flex items-center justify-center gap-4 flex-wrap">
            <Link
              href="/projects/new"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-7 py-3.5 text-sm font-semibold text-slate-900 hover:shadow-xl transition-all hover:-translate-y-0.5"
            >
              <i className="fa-solid fa-plus text-[var(--brand-primary)]"></i>Start a new project
            </Link>
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/5 backdrop-blur px-7 py-3.5 text-sm font-semibold text-white hover:bg-white/15 transition-all"
            >
              <i className="fa-solid fa-folder-open"></i>View projects
            </Link>
          </div>

          {/* Floating doc visuals */}
          <div className="hidden md:flex absolute inset-y-0 left-0 right-0 items-center pointer-events-none">
            <div className="relative w-full max-w-6xl mx-auto h-full">
              {DOC_VISUALS.map((d, i) => (
                <div
                  key={d.key}
                  className="doc-visual absolute w-20 h-24 rounded-xl bg-white/95 shadow-xl flex flex-col items-center justify-center text-slate-800 border border-hair"
                  style={{
                    top: i === 0 ? "20%" : i === 1 ? "55%" : "35%",
                    left: i === 0 ? "4%" : i === 1 ? "92%" : "88%",
                    transform: `rotate(${d.rotate})`,
                    animationDelay: `${i * 0.7}s`,
                  }}
                >
                  <span className={`h-9 w-9 rounded-lg ${d.color} flex items-center justify-center text-white text-base shadow-md`}>
                    <i className={d.icon}></i>
                  </span>
                  <span className="mt-1.5 text-[10px] font-mono uppercase tracking-wider text-muted">{d.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Workspace-scoped metrics */}
      <WorkspaceDashboard />

      {/* Features */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <div className="text-center mb-12">
          <h2 className="font-serif text-3xl font-semibold text-primary mb-3">How it works</h2>
          <p className="text-muted">Three steps to professional deliverables</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="card card-hover p-6 anim-slide-up"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className={`inline-flex h-14 w-14 items-center justify-center rounded-lg ${f.color} text-white text-xl mb-4 shadow-sm`}>
                <i className={f.icon}></i>
              </div>
              <h3 className="font-serif text-lg font-semibold mb-2 text-primary">{f.title}</h3>
              <p className="text-sm text-muted leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="hero-dark py-20">
        <div className="max-w-4xl mx-auto text-center px-5 anim-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 backdrop-blur px-4 py-1.5 text-xs font-semibold text-white mb-5">
            <i className="fa-solid fa-rocket text-[var(--brand-accent)]"></i> Ready in minutes
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white mb-4">
            Stop writing SOWs from scratch
          </h2>
          <p className="text-white/75 mb-8 max-w-2xl mx-auto">
            Join agencies and freelancers who deliver professional documents with a single brief.
          </p>
          <Link
            href="/projects/new"
            className="inline-inline-flex items-center gap-2 rounded-lg bg-white px-8 py-4 text-sm font-semibold text-slate-900 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <i className="fa-solid fa-rocket text-[var(--brand-primary)]"></i>Create your first project
          </Link>
        </div>
      </section>
    </main>
  );
}
