"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";
import PageHeader from "@/components/ui/PageHeader";

interface UsageRow {
  id: string; userId: string; projectId: string | null; stepKey: string | null;
  kind: string; provider: string; model: string; inputTokens: number; outputTokens: number;
  costUsd: number; durationMs: number | null; createdAt: string;
}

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
    <main className="p-8 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <PageHeader title="Usage log" ledgerIndex="07" />
          <div className="flex gap-3">
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-lg border border-hair px-3 py-2 text-sm">
              <option value="">All kinds</option>
              <option value="step">Step</option>
              <option value="chat">Chat</option>
              <option value="full_flow">Full Flow</option>
              <option value="embedding">Embedding</option>
              <option value="search">Search</option>
            </select>
            <a href={`/api/admin/usage?format=csv${kind ? `&kind=${kind}` : ""}`} className="rounded-lg border border-hair px-4 py-2 text-sm font-medium text-muted hover:bg-paper">
              <i className="fa-solid fa-download mr-1"></i> CSV
            </a>
          </div>
        </div>

        <div className="rounded-lg border border-hair bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-paper border-b border-hair">
              <tr>
                <th className="text-left px-3 py-3 font-semibold text-muted">Kind</th>
                <th className="text-left px-3 py-3 font-semibold text-muted">Provider</th>
                <th className="text-left px-3 py-3 font-semibold text-muted">Model</th>
                <th className="text-right px-3 py-3 font-semibold text-muted">In</th>
                <th className="text-right px-3 py-3 font-semibold text-muted">Out</th>
                <th className="text-right px-3 py-3 font-semibold text-muted">Cost</th>
                <th className="text-right px-3 py-3 font-semibold text-muted">ms</th>
                <th className="text-left px-3 py-3 font-semibold text-muted">Date</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u, idx) => (
                <tr key={u.id} className={`border-b border-hair hover:bg-paper ${idx % 2 === 1 ? 'bg-paper' : ''}`}>
                  <td className="px-3 py-2"><span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${u.kind === "step" ? "bg-blue-100 text-blue-700" : u.kind === "chat" ? "bg-pink-100 text-pink-700" : u.kind === "full_flow" ? "bg-[var(--brand-secondary)]/10 text-[var(--brand-secondary)]" : "bg-paper text-muted"}`}>{u.kind}</span></td>
                  <td className="px-3 py-2 text-muted">{u.provider}</td>
                  <td className="px-3 py-2 text-muted text-xs">{u.model}</td>
                  <td className="px-3 py-2 text-right text-muted">{u.inputTokens.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right text-muted">{u.outputTokens.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right font-medium text-[var(--brand-secondary)]">${Number(u.costUsd).toFixed(4)}</td>
                  <td className="px-3 py-2 text-right text-slate-400">{u.durationMs?.toLocaleString() || "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-400">{new Date(u.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {usage.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No usage data yet.</p>}
        </div>
    </main>
  );
}
