"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";
import Link from "next/link";

interface Provider { key: string; label: string; model: string; }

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

export default function AdminProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/providers").then((r) => r.json()).then((d) => { if (d.ok) setProviders(d.data.providers || []); }).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader message="Loading providers..." />;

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
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-microchip mr-2 text-violet-600"></i>Providers</h1>
        <p className="text-sm text-slate-500 mb-6">These providers have API keys configured in the environment. Provider configuration is managed via environment variables.</p>
        <div className="space-y-3">
          {providers.map((p) => (
            <div key={p.key} className="rounded-xl border border-slate-200 bg-white p-5 flex items-center gap-4">
              <div className="h-10 w-10 rounded-lg bg-emerald-500 flex items-center justify-center text-white">
                <i className="fa-solid fa-plug"></i>
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-ink">{p.label}</h3>
                <p className="text-xs text-slate-500">Key: <code className="bg-slate-100 px-1 rounded">{p.key}</code> · Default model: <code className="bg-slate-100 px-1 rounded">{p.model}</code></p>
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Active</span>
            </div>
          ))}
          {providers.length === 0 && <p className="text-sm text-slate-400">No providers configured. Set API keys in your .env file.</p>}
        </div>
      </main>
    </div>
  );
}
