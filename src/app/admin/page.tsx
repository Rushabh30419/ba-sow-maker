"use client";

import { useEffect, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";

interface DashboardData {
  totalUsers: number;
  totalProjects: number;
  totalGenerations: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  costByProvider: { provider: string; model: string; _sum: { costUsd: number; inputTokens: number; outputTokens: number }; _count: number }[];
  recentUsage: { id: string; userId: string; kind: string; provider: string; model: string; inputTokens: number; outputTokens: number; costUsd: number; createdAt: string }[];
}

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "fa-chart-line" },
  { href: "/admin/users", label: "Users", icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts", label: "Prompts", icon: "fa-robot" },
  { href: "/admin/pricing", label: "Pricing", icon: "fa-dollar-sign" },
  { href: "/admin/providers", label: "Providers", icon: "fa-microchip" },
  { href: "/admin/usage", label: "Usage Log", icon: "fa-table" },
  { href: "/admin/settings", label: "Settings", icon: "fa-gear" },
];

function AdminNav() {
  return (
    <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
      <div className="px-4 py-5 border-b border-slate-100">
        <a href="/admin" className="text-lg font-bold text-ink">
          <i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin
        </a>
      </div>
      <nav className="flex-1 p-2 space-y-0.5">
        {NAV.map((n) => (
          <a
            key={n.href}
            href={n.href}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition"
          >
            <i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>
            {n.label}
          </a>
        ))}
      </nav>
      <div className="p-3 border-t border-slate-100">
        <a href="/projects" className="text-xs text-slate-500 hover:text-violet-600">
          <i className="fa-solid fa-arrow-left mr-1"></i> Back to app
        </a>
      </div>
    </aside>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: string; color: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <div className={`h-10 w-10 rounded-lg bg-gradient-to-br ${color} flex items-center justify-center text-white text-sm`}>
          <i className={`fa-solid ${icon}`}></i>
        </div>
        <div>
          <p className="text-xs text-slate-500 font-medium">{label}</p>
          <p className="text-lg font-bold text-ink">{value}</p>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((d) => { if (d.ok) setData(d.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader message="Loading dashboard..." />;
  if (!data) return <p className="p-8 text-red-600">Failed to load dashboard data.</p>;

  return (
    <div className="flex w-full min-h-screen">
      <AdminNav />
      <main className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6">
          <i className="fa-solid fa-chart-line mr-2 text-violet-600"></i>Dashboard
        </h1>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Users" value={String(data.totalUsers)} icon="fa-users" color="from-violet-500 to-purple-600" />
          <StatCard label="Projects" value={String(data.totalProjects)} icon="fa-folder-open" color="from-cyan-500 to-blue-500" />
          <StatCard label="Generations" value={String(data.totalGenerations)} icon="fa-wand-magic-sparkles" color="from-emerald-500 to-teal-500" />
          <StatCard label="Total Cost" value={`$${Number(data.totalCostUsd).toFixed(4)}`} icon="fa-dollar-sign" color="from-amber-500 to-orange-500" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-4">
              <i className="fa-solid fa-coins mr-1"></i> Cost by Provider/Model
            </h2>
            <div className="space-y-2">
              {data.costByProvider.length === 0 && (
                <p className="text-sm text-slate-400">No usage data yet.</p>
              )}
              {data.costByProvider.map((r, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{r.provider} / {r.model}</p>
                    <p className="text-xs text-slate-500">{r._count} calls · {(r._sum.inputTokens || 0).toLocaleString()} in / {(r._sum.outputTokens || 0).toLocaleString()} out</p>
                  </div>
                  <span className="text-sm font-bold text-violet-600">${Number(r._sum.costUsd || 0).toFixed(4)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-4">
              <i className="fa-solid fa-clock mr-1"></i> Recent Usage
            </h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {data.recentUsage.length === 0 && (
                <p className="text-sm text-slate-400">No usage recorded yet.</p>
              )}
              {data.recentUsage.map((u) => (
                <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                  <div>
                    <p className="text-xs font-semibold text-ink">{u.kind} · {u.provider}/{u.model}</p>
                    <p className="text-[10px] text-slate-400">{new Date(u.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-600">${Number(u.costUsd).toFixed(4)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
