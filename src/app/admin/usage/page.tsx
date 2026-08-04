"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";
import Link from "next/link";

interface UsageRow {
  id: string; userId: string; projectId: string | null; stepKey: string | null;
  kind: string; provider: string; model: string; inputTokens: number; outputTokens: number;
  costUsd: number; durationMs: number | null; createdAt: string;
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

export default function AdminUsagePage() {
  const [usage, setUsage] = useState<UsageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState("");

  useEffect(() => {
    const params = kind ? `?kind=${kind}` : "";
    fetch(`/api/admin/usage${params}`).then((r) => r.json()).then((d) => { if (d.ok) setUsage(d.data || []); }).finally(() => setLoading(false));
  }, [kind]);

  if (loading) return <PageLoader message="Loading usage..." />;

  return (
    <div className="flex w-full min-h-screen">
      <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-5 border-b border-slate-100"><Link href="/admin" className="text-lg font-bold text-ink"><i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin</Link></div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV_LINKS.map((n) => (<Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition"><i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>{n.label}</Link>))}
        </nav>
        <div className="p-3 border-t border-slate-100"><Link href="/projects" className="text-xs text-slate-500 hover:text-violet-600"><i className="fa-solid fa-arrow-left mr-1"></i> Back to app</Link></div>
      </aside>
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-ink"><i className="fa-solid fa-table mr-2 text-violet-600"></i>Usage Log</h1>
          <div className="flex gap-3">
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">All kinds</option>
              <option value="step">Step</option>
              <option value="chat">Chat</option>
              <option value="full_flow">Full Flow</option>
              <option value="embedding">Embedding</option>
              <option value="search">Search</option>
            </select>
            <a href={`/api/admin/usage?format=csv${kind ? `&kind=${kind}` : ""}`} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <i className="fa-solid fa-download mr-1"></i> CSV
            </a>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-3 py-3 font-semibold text-slate-600">Kind</th>
                <th className="text-left px-3 py-3 font-semibold text-slate-600">Provider</th>
                <th className="text-left px-3 py-3 font-semibold text-slate-600">Model</th>
                <th className="text-right px-3 py-3 font-semibold text-slate-600">In</th>
                <th className="text-right px-3 py-3 font-semibold text-slate-600">Out</th>
                <th className="text-right px-3 py-3 font-semibold text-slate-600">Cost</th>
                <th className="text-right px-3 py-3 font-semibold text-slate-600">ms</th>
                <th className="text-left px-3 py-3 font-semibold text-slate-600">Date</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-3 py-2"><span className={`text-xs font-bold px-1.5 py-0.5 rounded ${u.kind === "step" ? "bg-blue-100 text-blue-700" : u.kind === "chat" ? "bg-pink-100 text-pink-700" : u.kind === "full_flow" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>{u.kind}</span></td>
                  <td className="px-3 py-2 text-slate-600">{u.provider}</td>
                  <td className="px-3 py-2 text-slate-600 text-xs">{u.model}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{u.inputTokens.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{u.outputTokens.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right font-medium text-violet-600">${Number(u.costUsd).toFixed(4)}</td>
                  <td className="px-3 py-2 text-right text-slate-400">{u.durationMs?.toLocaleString() || "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-400">{new Date(u.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {usage.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No usage data yet.</p>}
        </div>
      </main>
    </div>
  );
}
