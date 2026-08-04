"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";
import Link from "next/link";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left panel ─────────────────────────────── */}
      <div className="hidden lg:flex lg:w-1/2 bg-[var(--brand-primary)] relative overflow-hidden">
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute inset-0" style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)',
            backgroundSize: '48px 48px'
          }} />
        </div>

        {/* Radial glow */}
        <div className="absolute inset-0">
          <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-[var(--brand-accent)]/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/3 w-72 h-72 bg-[var(--brand-secondary)]/10 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <span className="h-10 w-10 rounded-lg bg-white/10 flex items-center justify-center text-white backdrop-blur-sm group-hover:bg-white/15 transition-colors">
                <i className="fa-solid fa-file-contract"></i>
              </span>
              <span className="font-serif text-xl font-semibold text-white">BA SOW Maker</span>
            </Link>
          </div>

          <div className="space-y-8">
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-[var(--brand-accent)] font-medium mb-3">
                Get started
              </p>
              <h1 className="font-serif text-4xl font-semibold text-white leading-tight mb-4">
                Create your free<br />account
              </h1>
              <p className="text-white/50 text-sm leading-relaxed max-w-sm">
                Start generating professional deliverables in under a minute.
              </p>
            </div>

            {/* Stats / proof points */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { value: "80%", label: "Time saved" },
                { value: "10k+", label: "SOWs generated" },
                { value: "Free", label: "To get started" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
                  <div className="font-mono text-lg font-semibold text-[var(--brand-accent)]">{stat.value}</div>
                  <div className="text-[11px] text-white/40 mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-white/30">
            © {new Date().getFullYear()} BA SOW Maker
          </p>
        </div>
      </div>

      {/* ── Right panel (form) ─────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-paper overflow-y-auto">
        <div className="w-full max-w-md anim-fade-in">
          {/* Mobile brand */}
          <div className="lg:hidden mb-10">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="h-10 w-10 rounded-lg bg-[var(--brand-primary)] flex items-center justify-center text-white">
                <i className="fa-solid fa-file-contract"></i>
              </span>
              <span className="font-serif text-xl font-semibold text-primary">BA SOW Maker</span>
            </Link>
          </div>

          <div className="mb-8">
            <h2 className="font-serif text-2xl font-semibold text-primary mb-2">Create account</h2>
            <p className="text-sm text-muted">
              Fill in your details to get started. No credit card required.
            </p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            {error && (
              <div className="rounded-lg border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-4 py-3 text-sm text-[var(--danger)]" role="alert">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-circle-exclamation text-xs" />
                  {error}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="reg-name" className="block text-sm font-medium text-primary">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-base"
                placeholder="Jane Doe"
                autoComplete="name"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-email" className="block text-sm font-medium text-primary">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-base"
                placeholder="you@company.com"
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-password" className="block text-sm font-medium text-primary">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base"
                placeholder="At least 12 characters"
                autoComplete="new-password"
              />
              <p className="text-xs text-muted">
                Must be at least 12 characters. Use a mix of letters, numbers & symbols.
              </p>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:brightness-110 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {busy ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <SpinnerInline /> Creating account...
                </span>
              ) : (
                "Create account"
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-muted">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[var(--brand-secondary)] hover:text-[var(--brand-primary)] transition-colors">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
