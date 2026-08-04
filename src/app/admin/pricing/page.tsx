"use client";

import { useEffect, useState } from "react";
import { PageLoader, SpinnerInline } from "@/components/LoadingSpinner";
import PageHeader from "@/components/ui/PageHeader";

interface PricingRow {
  id: string; provider: string; model: string; inputPerMtok: number; outputPerMtok: number; active: boolean; updatedAt: string;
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
    <main className="p-8 overflow-y-auto">
        <PageHeader title="Pricing" ledgerIndex="05" />
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

        <div className="rounded-lg border border-hair bg-white p-5 mb-6">
          <h3 className="text-sm font-semibold text-primary mb-3">Add / Update Pricing</h3>
          <div className="flex flex-wrap gap-3">
            <input value={newProvider} onChange={(e) => setNewProvider(e.target.value)} placeholder="Provider" className="rounded-lg border border-hair px-3 py-2 text-sm w-32" />
            <input value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="Model" className="rounded-lg border border-hair px-3 py-2 text-sm w-48" />
            <input value={newInput} onChange={(e) => setNewInput(e.target.value)} placeholder="$/1M input" type="number" step="0.01" className="rounded-lg border border-hair px-3 py-2 text-sm w-28" />
            <input value={newOutput} onChange={(e) => setNewOutput(e.target.value)} placeholder="$/1M output" type="number" step="0.01" className="rounded-lg border border-hair px-3 py-2 text-sm w-28" />
            <button onClick={addPricing} disabled={adding} className="brand-btn rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
              {adding ? <SpinnerInline /> : "Add"}
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-hair bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-paper border-b border-hair">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-muted">Provider</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Model</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">$/1M Input</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">$/1M Output</th>
                <th className="text-left px-4 py-3 font-semibold text-muted">Updated</th>
              </tr>
            </thead>
            <tbody>
              {pricing.map((p, idx) => (
                <tr key={p.id} className={`border-b border-hair hover:bg-paper ${idx % 2 === 1 ? 'bg-paper' : ''}`}>
                  <td className="px-4 py-3 font-medium text-primary">{p.provider}</td>
                  <td className="px-4 py-3 text-muted">{p.model}</td>
                  <td className="px-4 py-3 text-muted">${Number(p.inputPerMtok).toFixed(4)}</td>
                  <td className="px-4 py-3 text-muted">${Number(p.outputPerMtok).toFixed(4)}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{new Date(p.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pricing.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No pricing data. Add your first entry above.</p>}
        </div>
    </main>
  );
}
