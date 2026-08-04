"use client";

import Link from "next/link";

const FEATURES = [
  {
    title: "Technical Questions",
    body: "Surface every unclear point a developer needs answered before building.",
    icon: "fa-solid fa-circle-question",
  },
  {
    title: "Statement of Work",
    body: "Full SOW with scope, exclusions, client responsibilities, risks, and acceptance criteria.",
    icon: "fa-solid fa-file-contract",
  },
  {
    title: "Milestone Plan",
    body: "Phased delivery with deliverables, exit criteria, dependencies and effort estimates.",
    icon: "fa-solid fa-bullseye",
  },
];

const STEPS = [
  { num: "01", title: "Paste your brief", desc: "Drop in your project requirements or RFP — any format works." },
  { num: "02", title: "Review & refine", desc: "AI generates questions and drafts. You steer the output." },
  { num: "03", title: "Export & deliver", desc: "Download polished documents ready for client sign-off." },
];

export default function Home() {
  return (
    <div className="bg-paper">
      {/* ── Hero ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-[var(--brand-primary)]">
        {/* Subtle grid pattern */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute inset-0" style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)',
            backgroundSize: '60px 60px'
          }} />
        </div>

        <div className="relative max-w-6xl mx-auto px-6 pt-24 pb-20 lg:pt-32 lg:pb-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 text-xs font-medium text-white/90 mb-8">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)] animate-pulse" />
              AI-powered business analysis
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold text-white leading-[1.1] tracking-tight mb-6">
              Professional SOWs{" "}
              <span className="text-[var(--brand-accent)]">in minutes,</span>{" "}
              not days
            </h1>

            <p className="text-lg sm:text-xl text-white/70 leading-relaxed max-w-2xl mb-10">
              Transform raw project briefs into senior-BA-grade deliverables:
              technical questions, statements of work, and milestone plans.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="inline-flex items-center gap-2.5 rounded-lg bg-white px-7 py-3.5 text-sm font-semibold text-[var(--brand-primary)] shadow-lg shadow-black/10 hover:shadow-xl hover:-translate-y-0.5 transition-all"
              >
                Get started free
                <i className="fa-solid fa-arrow-right text-xs" />
              </Link>
              <Link
                href="/projects"
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-7 py-3.5 text-sm font-medium text-white hover:bg-white/10 transition-all"
              >
                View demo
              </Link>
            </div>

            {/* Trust line */}
            <div className="mt-12 flex items-center gap-6 text-sm text-white/40">
              <span>No credit card required</span>
              <span className="w-1 h-1 rounded-full bg-white/20" />
              <span>Free tier available</span>
              <span className="w-1 h-1 rounded-full bg-white/20" />
              <span>Setup in 60 seconds</span>
            </div>
          </div>
        </div>

        {/* Bottom fade */}
        <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-paper to-transparent" />
      </section>

      {/* ── Logos/Social Proof Bar ───────────────────────────── */}
      <section className="border-b border-hair bg-surface">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <p className="text-center text-xs font-mono uppercase tracking-widest text-muted mb-6">
            Trusted by agencies and consultancies
          </p>
          <div className="flex items-center justify-center gap-12 opacity-40 grayscale">
            {["Accenture", "Deloitte", "KPMG", "PwC", "EY"].map((name) => (
              <span key={name} className="text-lg font-semibold text-primary/60 whitespace-nowrap">
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ────────────────────────────────────── */}
      <section className="py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-16">
            <p className="text-xs font-mono uppercase tracking-widest text-[var(--brand-accent)] font-medium mb-3">
              How it works
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-primary">
              Three steps to deliverable output
            </h2>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.num} className="relative group">
                {/* Connector line */}
                {i < STEPS.length - 1 && (
                  <div className="hidden md:block absolute top-10 left-[calc(50%+40px)] w-[calc(100%-80px)] h-px bg-hair" />
                )}
                <div className="flex flex-col items-start gap-5 p-6 rounded-xl border border-hair bg-surface hover:border-[var(--brand-secondary)]/30 hover:shadow-md transition-all">
                  <span className="font-mono text-4xl font-semibold text-[var(--brand-secondary)]/20 group-hover:text-[var(--brand-secondary)]/40 transition-colors">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-primary mb-2">{step.title}</h3>
                    <p className="text-sm text-muted leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Grid ───────────────────────────────────── */}
      <section className="py-24 bg-surface border-y border-hair">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid gap-16 lg:grid-cols-2 items-center">
            {/* Left: Copy */}
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-[var(--brand-accent)] font-medium mb-3">
                Why BA SOW Maker
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-primary mb-6">
                Stop writing SOWs from scratch
              </h2>
              <p className="text-muted leading-relaxed mb-8">
                Every project starts with the same tedious documentation cycle.
                We automate the heavy lifting so you can focus on what matters —
                delivering value to your clients.
              </p>

              <ul className="space-y-4">
                {[
                  "AI-generated technical question sets tailored to your stack",
                  "Compliant SOW templates with scope, risks, and acceptance criteria",
                  "Auto-calculated milestone plans with effort estimates",
                  "Export to DOCX, PDF, or Markdown — your choice",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[var(--brand-success)] shrink-0" />
                    <span className="text-sm text-primary/80">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right: Feature cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="group p-6 rounded-xl border border-hair bg-paper hover:border-[var(--brand-secondary)]/30 hover:shadow-md transition-all"
                >
                  <div className="h-11 w-11 rounded-lg bg-[var(--brand-primary)]/8 flex items-center justify-center text-[var(--brand-primary)] mb-4 group-hover:bg-[var(--brand-primary)] group-hover:text-white transition-all">
                    <i className={`${f.icon} text-lg`}></i>
                  </div>
                  <h3 className="font-serif text-base font-semibold text-primary mb-1.5">{f.title}</h3>
                  <p className="text-xs text-muted leading-relaxed">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA Section ─────────────────────────────────────── */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[var(--brand-primary)]" />
        <div className="absolute inset-0 opacity-5">
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle at 30% 50%, rgba(176,141,87,.15) 0%, transparent 50%), radial-gradient(circle at 70% 50%, rgba(61,90,128,.15) 0%, transparent 50%)',
          }} />
        </div>

        <div className="relative max-w-3xl mx-auto px-6 text-center">
          <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white mb-4">
            Ready to ship faster?
          </h2>
          <p className="text-lg text-white/60 mb-10 max-w-xl mx-auto">
            Join teams that cut documentation time by 80%.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/register"
              className="inline-flex items-center gap-2.5 rounded-lg bg-white px-8 py-4 text-sm font-semibold text-[var(--brand-primary)] shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all"
            >
              Create free account
              <i className="fa-solid fa-arrow-right text-xs" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm font-medium text-white/70 hover:text-white transition-colors"
            >
              Sign in to existing account
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer className="border-t border-hair bg-surface py-12">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg bg-[var(--brand-primary)] flex items-center justify-center text-white text-sm">
                <i className="fa-solid fa-file-contract"></i>
              </span>
              <span className="font-serif text-base font-semibold text-primary">BA SOW Maker</span>
            </div>
            <div className="flex items-center gap-6 text-sm text-muted">
              <span>© {new Date().getFullYear()} BA SOW Maker</span>
              <Link href="/login" className="hover:text-primary transition-colors">Sign in</Link>
              <Link href="/register" className="hover:text-primary transition-colors">Register</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
