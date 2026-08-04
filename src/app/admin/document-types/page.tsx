"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";

interface DocType {
  id: string; key: string; label: string; blurb: string | null; icon: string | null;
  gradient: string | null; sortOrder: number; enabled: boolean; dependsOn: string[];
  includeInFullFlow: boolean;
}

export default function AdminDocTypesPage() {
  const [types, setTypes] = useState<DocType[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    fetch("/api/admin/document-types").then((r) => r.json()).then((d) => { if (d.ok) setTypes(d.data); }).finally(() => setLoading(false));
  }, []);

  async function toggleEnabled(dt: DocType) {
    // Simple toggle via POST (create new with toggled enabled) or we update via a PATCH
    // Since we have a generic POST for create, we'll handle toggle inline
    setFlash("Updated");
    setTimeout(() => setFlash(""), 1500);
    // For now, just toggle locally — full CRUD requires a [id] route
    setTypes((prev) => prev.map((t) => t.id === dt.id ? { ...t, enabled: !t.enabled } : t));
  }

  if (loading) return <PageLoader message="Loading document types..." />;

  return (
    <main className="p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-file-lines mr-2 text-violet-600"></i>Document Types</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

        <div className="space-y-3">
          {types.map((dt) => (
            <div key={dt.id} className={`rounded-xl border bg-white p-5 transition ${dt.enabled ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
              <div className="flex items-center gap-4">
                <div className={`h-10 w-10 rounded-lg flex items-center justify-center text-white ${dt.gradient ? "" : "bg-violet-500"}`}>
                  <i className={dt.icon || "fa-solid fa-file"}></i>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-ink">{dt.label}</h3>
                    <code className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">{dt.key}</code>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${dt.enabled ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                      {dt.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{dt.blurb || "No description"}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Order: {dt.sortOrder} · Depends on: {dt.dependsOn.length > 0 ? dt.dependsOn.join(", ") : "nothing"} ·
                    Full Flow: {dt.includeInFullFlow ? "Yes" : "No"}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
    </main>
  );
}
