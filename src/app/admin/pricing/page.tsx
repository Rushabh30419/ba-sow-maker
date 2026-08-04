"use client";

import { useEffect, useState } from "react";
import { PageLoader, SpinnerInline } from "@/components/LoadingSpinner";
import Link from "next/link";

interface PricingRow {
  id: string; provider: string; model: string; inputPerMtok: number; outputPerMtok: number; active: boolean; updatedAt: string;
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
      <div className="px-4 py-5 border-b border-slate-100"><Link href="/admin" className="text-lg font-bold text-ink"><i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin</Link></div>
      <nav className="flex-1 p-2 space-y-0.5">
        {NAV_LINKS.map((n) => (<Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition"><i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>{n.label}</Link>))}
      </nav>
      <div className="p-3 border-t border-slate-100"><Link href="/projects" className="text-xs text-slate-500 hover:text-violet-600"><i className="fa-solid fa-arrow-left mr-1"></i> Back to app</Link></div>
    </aside>
  );
}

export default function AdminPricingPage() {
  const [pricing, setPricing] = useState<PricingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState("");
  const [adding, setAdding] = useState(false);
  const [newProvider, setNewProvider] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newInput, setNewInput] = useState("");
  const [newOutput, setNewOutput] = useState("");

  useEffect(() => {
    fetch("/api/admin/pricing").then((r) => r.json()).then((d) => { if (d.ok) setPricing(d.data); }).finally(() => setLoading(false));
  }, []);

  async function addPricing() {
    if (!newProvider || !newModel || !newInput || !newOutput) return;
    setAdding(true);
    const res = await fetch("/api/admin/pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: newProvider, model: newModel, inputPerMtok: parseFloat(newInput), outputPerMtok: parseFloat(newOutput) }),
    });
    setAdding(false);
    if (res.ok) {
      setNewProvider(""); setNewModel(""); setNewInput(""); setNewOutput("");
      setFlash("Added");
      setTimeout(() => setFlash(""), 1500);
      const d = await (await fetch("/api/admin/pricing")).json();
      if (d.ok) setPricing(d.data);
    }
  }

  if (loading) return <PageLoader message="Loading pricing..." />;

  return (
    <div className="flex w-full min-h-screen">
      <Nav />
      <main className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-dollar-sign mr-2 text-violet-600"></i>Model Pricing</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

        <div className="rounded-xl border border-slate-200 bg-white p-5 mb-6">
          <h3 className="text-sm font-bold text-slate-700 mb-3">Add / Update Pricing</h3>
          <div className="flex flex-wrap gap-3">
            <input value={newProvider} onChange={(e) => setNewProvider(e.target.value)} placeholder="Provider" className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-32" />
            <input value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="Model" className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-48" />
            <input value={newInput} onChange={(e) => setNewInput(e.target.value)} placeholder="$/1M input" type="number" step="0.01" className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-28" />
            <input value={newOutput} onChange={(e) => setNewOutput(e.target.value)} placeholder="$/1M output" type="number" step="0.01" className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-28" />
            <button onClick={addPricing} disabled={adding} className="brand-btn rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50">
              {adding ? <SpinnerInline /> : "Add"}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Provider</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Model</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">$/1M Input</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">$/1M Output</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Updated</th>
              </tr>
            </thead>
            <tbody>
              {pricing.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-ink">{p.provider}</td>
                  <td className="px-4 py-3 text-slate-600">{p.model}</td>
                  <td className="px-4 py-3 text-slate-600">${Number(p.inputPerMtok).toFixed(4)}</td>
                  <td className="px-4 py-3 text-slate-600">${Number(p.outputPerMtok).toFixed(4)}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{new Date(p.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pricing.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No pricing data. Add your first entry above.</p>}
        </div>
      </main>
    </div>
  );
}
