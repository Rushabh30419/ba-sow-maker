"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";

interface User {
  id: string; email: string; name: string | null; role: string; createdAt: string;
  _count: { projects: number; generationUsage: number };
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
        <a href="/admin" className="text-lg font-bold text-ink"><i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin</a>
      </div>
      <nav className="flex-1 p-2 space-y-0.5">
        {NAV_LINKS.map((n) => (
          <a key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition">
            <i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>{n.label}
          </a>
        ))}
      </nav>
      <div className="p-3 border-t border-slate-100">
        <a href="/projects" className="text-xs text-slate-500 hover:text-violet-600"><i className="fa-solid fa-arrow-left mr-1"></i> Back to app</a>
      </div>
    </aside>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [flash, setFlash] = useState("");

  async function load() {
    const params = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await fetch(`/api/admin/users${params}`);
    if (res.ok) { const d = await res.json(); setUsers(d.data || []); }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function toggleRole(user: User) {
    const newRole = user.role === "admin" ? "user" : "admin";
    await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id, role: newRole }),
    });
    setFlash(`${user.email} → ${newRole}`);
    setTimeout(() => setFlash(""), 2000);
    load();
  }

  if (loading) return <PageLoader message="Loading users..." />;

  return (
    <div className="flex w-full min-h-screen">
      <Nav />
      <main className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-users mr-2 text-violet-600"></i>Users</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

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
                  <td className="px-4 py-3 text-slate-600">{u._count.projects}</td>
                  <td className="px-4 py-3 text-slate-600">{u._count.generationUsage}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleRole(u)} className="text-xs text-violet-600 hover:underline">
                      {u.role === "admin" ? "Demote" : "Promote"}
                    </button>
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
