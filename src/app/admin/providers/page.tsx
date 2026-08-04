"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";

interface Provider { key: string; label: string; model: string; }

export default function AdminProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/providers").then((r) => r.json()).then((d) => { if (d.ok) setProviders(d.data.providers || []); }).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader message="Loading providers..." />;

  return (
    <main className="p-8 overflow-y-auto">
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
  );
}
