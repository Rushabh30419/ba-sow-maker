"use client";

import { useEffect, useState } from "react";

interface Profile {
  id: string;
  email: string;
  name: string | null;
  role: string;
  lastLoginAt: string | null;
}

/**
 * The signed-in person's own account: display name, email address, password,
 * and signing out everywhere. Distinct from workspace branding, which is what
 * the rest of the settings page covers.
 */
export default function ProfileCard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function load() {
    const res = await fetch("/api/users/me");
    if (!res.ok) return;
    const { user } = await res.json();
    setProfile(user);
    setName(user.name ?? "");
    setEmail(user.email);
  }

  useEffect(() => {
    load();
  }, []);

  function announce(message: string) {
    setFlash(message);
    setError("");
    setTimeout(() => setFlash(""), 3000);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim() || null, email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save your profile.");
      announce(
        data.otherSessionsRevoked
          ? "Profile saved. Your other devices have been signed out."
          : "Profile saved."
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/password", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not change your password.");
      setCurrentPassword("");
      setNewPassword("");
      announce("Password changed. Your other devices have been signed out.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutEverywhere() {
    if (!confirm("Sign out on every device, including this one?")) return;
    await fetch("/api/auth/sessions", { method: "DELETE" });
    window.location.href = "/login";
  }

  if (!profile) return null;

  return (
    <section className="card overflow-hidden">
      <header className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500 text-white shadow">
          <i className="fa-solid fa-user text-sm" />
        </span>
        <div className="flex-1">
          <h2 className="text-base font-bold text-slate-900">Your account</h2>
          <p className="text-xs text-slate-500">
            Name, email address and password.
            {profile.lastLoginAt
              ? ` Last signed in ${new Date(profile.lastLoginAt).toLocaleString()}.`
              : ""}
          </p>
        </div>
        {profile.role === "admin" && <span className="badge badge-violet">Platform admin</span>}
      </header>

      <div className="space-y-6 p-6">
        {flash && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
            <i className="fa-solid fa-check mr-1" />
            {flash}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
          >
            <i className="fa-solid fa-circle-exclamation mr-1" />
            {error}
          </p>
        )}

        <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Display name</span>
            <input
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 input-base"
              placeholder="Your name"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Email address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 input-base"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Changing this signs you out on every other device.
            </span>
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="brand-btn rounded-xl px-4 py-2 text-sm font-bold"
            >
              Save profile
            </button>
          </div>
        </form>

        <form onSubmit={changePassword} className="grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Current password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 input-base"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">New password</span>
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 input-base"
              placeholder="At least 12 characters"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={busy || !currentPassword || !newPassword}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Change password
            </button>
            <button
              type="button"
              onClick={signOutEverywhere}
              className="rounded-xl px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Sign out everywhere
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
