"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";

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
    <main className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="mx-auto h-14 w-14 rounded-2xl brand-gradient flex items-center justify-center text-white text-2xl shadow-lg mb-3">
            <i className="fa-solid fa-file-contract"></i>
          </div>
          <h1 className="text-2xl font-bold text-ink">Create your account</h1>
          <p className="text-sm text-slate-500">Start building SOWs in minutes</p>
        </div>

        <form
          onSubmit={submit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <i className="fa-solid fa-circle-exclamation mr-1.5"></i>
              {error}
            </div>
          )}
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              placeholder="Jane Doe"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              placeholder="you@company.com"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              placeholder="At least 8 characters"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="brand-btn w-full rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <SpinnerInline /> Creating...
              </span>
            ) : (
              "Create account"
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          Already have an account?{" "}
          <a href="/login" className="brand-text font-semibold hover:underline">
            Sign in
          </a>
        </p>
      </div>
    </main>
  );
}
