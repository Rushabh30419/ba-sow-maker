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
    <main className="min-h-screen flex items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-md anim-slide-up">
        <div className="text-center mb-6">
          <div className="mx-auto h-14 w-14 rounded-lg flex items-center justify-center text-white text-2xl shadow-md mb-3 brand-bg">
            <i className="fa-solid fa-file-contract"></i>
          </div>
          <h1 className="font-serif text-2xl font-semibold text-primary">Welcome back</h1>
          <p className="text-sm text-muted">Sign in to your workspace</p>
        </div>

        <form onSubmit={submit} className="card p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-3 py-2.5 text-sm text-[var(--danger)]" role="alert">
              <i className="fa-solid fa-circle-exclamation mr-1.5"></i>
              {error}
            </div>
          )}
          <label className="block">
            <span className="text-sm font-medium text-primary">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 input-base"
              placeholder="you@company.com"
              id="login-email"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-primary">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 input-base"
              placeholder="••••••••"
              id="login-password"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="brand-btn w-full rounded-lg px-4 py-3 text-sm font-medium"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <SpinnerInline /> Signing in...
              </span>
            ) : (
              <>
                <i className="fa-solid fa-right-to-bracket mr-1.5"></i>Sign in
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-muted">
          No account?{" "}
          <Link href="/register" className="font-medium text-[var(--brand-secondary)] underline-offset-4 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}
