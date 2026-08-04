"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";
import PageHeader from "@/components/ui/PageHeader";

interface User {
  id: string;
  email: string;
  name: string | null;
  role: string;
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
  createdAt: string;
  lastLoginAt: string | null;
  _count: { projects: number; generationUsage: number; orgMemberships: number };
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const params = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await fetch(`/api/admin/users${params}`);
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  /** Apply a change and surface the server's refusal rather than swallowing it. */
  async function patch(user: User, body: Record<string, string>, message: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "That change was refused.");
      setFlash(message);
      setTimeout(() => setFlash(""), 2500);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That change was refused.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(user: User) {
    if (!confirm(`Delete ${user.email} and all of their data? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "That account could not be deleted.");
      setFlash(`${user.email} deleted`);
      setTimeout(() => setFlash(""), 2500);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That account could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageLoader message="Loading users..." />;

  return (
    <main className="p-8 overflow-y-auto">
        <PageHeader title="Users" ledgerIndex="02" />
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}
        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-3 py-2 text-sm font-medium text-[var(--danger)]">
            <i className="fa-solid fa-circle-exclamation mr-1"></i>{error}
          </p>
        )}

        <div className="mb-4 flex gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by email or name..."
            className="flex-1 rounded-lg border border-hair px-3 py-2 text-sm focus:border-violet-500 focus:outline-none" />
          <button onClick={load} className="brand-btn rounded-lg px-4 py-2 text-sm font-medium">Search</button>
        </div>

        <div className="rounded-lg border border-hair bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-paper border-b border-hair">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-muted">Email</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Name</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Role</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Projects</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Generations</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Joined</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u, idx) => (
                <tr key={u.id} className={`border-b border-hair hover:bg-paper ${idx % 2 === 1 ? 'bg-paper' : ''}`}>
                  <td className="px-4 py-3 font-medium text-primary">{u.email}</td>
                  <td className="px-4 py-3 text-muted">{u.name || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-[var(--brand-secondary)]/10 text-[var(--brand-secondary)]" : "bg-paper text-muted"}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      u.status === "ACTIVE"
                        ? "bg-emerald-100 text-emerald-700"
                        : u.status === "SUSPENDED"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-paper text-muted"
                    }`}>
                      {u.status.toLowerCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{u._count.projects}</td>
                  <td className="px-4 py-3 text-muted">{u._count.generationUsage}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        disabled={busy}
                        onClick={() =>
                          patch(
                            u,
                            { role: u.role === "admin" ? "user" : "admin" },
                            `${u.email} is now ${u.role === "admin" ? "user" : "admin"}`
                          )
                        }
                        className="text-xs text-[var(--brand-secondary)] hover:underline disabled:opacity-50"
                      >
                        {u.role === "admin" ? "Demote" : "Promote"}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          patch(
                            u,
                            { status: u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" },
                            `${u.email} ${u.status === "ACTIVE" ? "suspended" : "reactivated"}`
                          )
                        }
                        className="text-xs text-amber-600 hover:underline disabled:opacity-50"
                      >
                        {u.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => remove(u)}
                        className="text-xs text-[var(--danger)] hover:underline disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No users found.</p>}
        </div>
    </main>
  );
}
