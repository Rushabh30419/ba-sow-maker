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
      router.replace("/projects");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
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
          <h1 className="font-serif text-2xl font-semibold text-primary">Create your account</h1>
          <p className="text-sm text-muted">Start building SOWs in minutes</p>
        </div>

        <form onSubmit={submit} className="card p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-3 py-2.5 text-sm text-[var(--danger)]" role="alert">
              <i className="fa-solid fa-circle-exclamation mr-1.5"></i>
              {error}
            </div>
          )}
          <label className="block">
            <span className="text-sm font-medium text-primary">Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 input-base"
              placeholder="Jane Doe"
              id="reg-name"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-primary">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 input-base"
              placeholder="you@company.com"
              id="reg-email"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-primary">Password</span>
            <input
              type="password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 input-base"
              placeholder="At least 12 characters"
              id="reg-password"
            />
            <span className="mt-1 block text-xs text-muted">
              Use upper and lower case, plus a number or symbol.
            </span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="brand-btn w-full rounded-lg px-4 py-3 text-sm font-medium"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <SpinnerInline /> Creating...
              </span>
            ) : (
              <>
                <i className="fa-solid fa-user-plus mr-1.5"></i>Create account
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-[var(--brand-secondary)] underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
