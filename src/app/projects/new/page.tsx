"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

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
    <main className="mx-auto max-w-3xl px-5 py-8">
      <a href="/projects" className="text-sm text-brand hover:underline">
        ← Projects
      </a>
      <h1 className="mb-1 mt-3 text-2xl font-bold">New project</h1>
      <p className="mb-6 text-sm text-slate-500">
        Paste the brief. The assistant will generate the deliverables step by step.
      </p>

      {providers.length === 0 && (
        <div className="mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No AI providers are configured. Add an API key (for example{" "}
          <code>MINIMAX_API_KEY</code> or <code>ZAI_API_KEY</code>) to{" "}
          <code>.env.local</code> and restart.
        </div>
      )}
      {error && (
        <div className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={submit}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Project name *</span>
            <input
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VeylanLabs, Premium Trading SaaS"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Client</span>
            <input
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Company name"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            Project requirements / brief *
          </span>
          <textarea
            className="h-56 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder="Paste everything: goals, features, integrations, tech stack, constraints…"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">AI provider</span>
            <select
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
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
            <span className="mb-1 block text-sm font-medium">
              Model override <span className="text-slate-400">(optional)</span>
            </span>
            <input
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="provider default"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={creating || providers.length === 0}
          className="rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {creating ? "Creating…" : "Create project →"}
        </button>
      </form>
    </main>
  );
}
