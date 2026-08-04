"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";
import Link from "next/link";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/projects";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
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
                Welcome back
              </p>
              <h1 className="font-serif text-4xl font-semibold text-white leading-tight mb-4">
                Sign in to your<br />workspace
              </h1>
              <p className="text-white/50 text-sm leading-relaxed max-w-sm">
                Access your projects, generate deliverables, and collaborate with your team.
              </p>
            </div>

            <div className="space-y-3">
              {[
                "Generate SOWs in minutes, not hours",
                "AI-powered technical question sets",
                "Export to DOCX, PDF, or Markdown",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm text-white/60">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)] shrink-0" />
                  {item}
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
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-paper">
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
            <h2 className="font-serif text-2xl font-semibold text-primary mb-2">Sign in</h2>
            <p className="text-sm text-muted">
              Enter your credentials to access your workspace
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
              <label htmlFor="login-email" className="block text-sm font-medium text-primary">
                Email address
              </label>
              <input
                id="login-email"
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
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-primary">
                  Password
                </label>
                {/* TODO: Add forgot password link */}
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base"
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:brightness-110 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {busy ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <SpinnerInline /> Signing in...
                </span>
              ) : (
                "Sign in to workspace"
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-muted">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="font-semibold text-[var(--brand-secondary)] hover:text-[var(--brand-primary)] transition-colors">
              Create one free
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
