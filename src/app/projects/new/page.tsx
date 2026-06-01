"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";

interface Provider {
  key: string;
  label: string;
  model: string;
}

export default function NewProjectPage() {
  const router = useRouter();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [requirements, setRequirements] = useState("");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => {
        const provs: Provider[] = d.providers || [];
        setProviders(provs);
        if (provs[0]) setProvider(provs[0].key);
      })
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim() || !requirements.trim()) {
      setError("Project name and requirements are required.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, clientName, requirements, provider, model: model || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create project");
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setCreating(false);
    }
  }

  return (
    <main className="w-full min-h-screen bg-slate-100">
      <div className="w-full px-5 py-8">
        <div className="max-w-2xl mx-auto">
          <a
            href="/projects"
            className="inline-flex items-center gap-1 text-sm text-violet-600 hover:text-violet-800 hover:underline mb-6"
          >
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to Projects
          </a>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-6 py-5">
              <h1 className="text-2xl font-bold text-white">
                <i className="fa-solid fa-plus mr-2"></i>New Project
              </h1>
              <p className="text-white/80 text-sm mt-1">
                Paste your brief to get started
              </p>
            </div>

            <form onSubmit={submit} className="p-6 space-y-5">
              {providers.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <i className="fa-solid fa-triangle-exclamation mr-2"></i>
                  No AI providers configured. Add an API key to <code className="bg-amber-100 px-1 rounded">.env.local</code> and restart.
                </div>
              )}
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <i className="fa-solid fa-circle-exclamation mr-2"></i>{error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Project name *
                  </span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VeylanLabs, Premium Trading SaaS"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Client
                  </span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Company name"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Project requirements / brief *
                </span>
                <textarea
                  className="h-52 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition resize-none"
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Paste everything: goals, features, integrations, tech stack, constraints…"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                    AI provider
                  </span>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                  >
                    {providers.length === 0 && <option value="">none configured</option>}
                    {providers.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label} ({p.model})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Model override{" "}
                    <span className="text-slate-400 font-normal">(optional)</span>
                  </span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="provider default"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={creating || providers.length === 0}
                className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 px-5 py-3 text-sm font-bold text-white hover:shadow-lg transition-all disabled:opacity-50"
              >
                {creating ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerInline /> Creating project...
                  </span>
                ) : (
                  <span>
                    <i className="fa-solid fa-arrow-right mr-2"></i>Create project
                  </span>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
