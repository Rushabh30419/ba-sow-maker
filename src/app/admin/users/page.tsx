"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";
import Link from "next/link";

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

const NAV_LINKS = [
  { href: "/admin", label: "Dashboard", icon: "fa-chart-line" },
  { href: "/admin/users", label: "Users", icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts", label: "Prompts", icon: "fa-robot" },
  { href: "/admin/pricing", label: "Pricing", icon: "fa-dollar-sign" },
  { href: "/admin/providers", label: "Providers", icon: "fa-microchip" },
  { href: "/admin/usage", label: "Usage Log", icon: "fa-table" },
  { href: "/admin/settings", label: "Settings", icon: "fa-gear" },
];

function Nav() {
  return (
    <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
      <div className="px-4 py-5 border-b border-slate-100">
        <Link href="/admin" className="text-lg font-bold text-ink"><i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin</Link>
      </div>
      <nav className="flex-1 p-2 space-y-0.5">
        {NAV_LINKS.map((n) => (
          <Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition">
            <i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>{n.label}
          </Link>
        ))}
      </nav>
      <div className="p-3 border-t border-slate-100">
        <Link href="/projects" className="text-xs text-slate-500 hover:text-violet-600"><i className="fa-solid fa-arrow-left mr-1"></i> Back to app</Link>
      </div>
    </aside>
  );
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
    <div className="flex w-full min-h-screen">
      <Nav />
      <main className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-users mr-2 text-violet-600"></i>Users</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}
        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            <i className="fa-solid fa-circle-exclamation mr-1"></i>{error}
          </p>
        )}

        <div className="mb-4 flex gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by email or name..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none" />
          <button onClick={load} className="brand-btn rounded-lg px-4 py-2 text-sm font-bold">Search</button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Email</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Name</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Role</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Projects</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Generations</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Joined</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-ink">{u.email}</td>
                  <td className="px-4 py-3 text-slate-600">{u.name || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      u.status === "ACTIVE"
                        ? "bg-emerald-100 text-emerald-700"
                        : u.status === "SUSPENDED"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                    }`}>
                      {u.status.toLowerCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u._count.projects}</td>
                  <td className="px-4 py-3 text-slate-600">{u._count.generationUsage}</td>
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
                        className="text-xs text-violet-600 hover:underline disabled:opacity-50"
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
                        className="text-xs text-red-600 hover:underline disabled:opacity-50"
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
    </div>
  );
}
