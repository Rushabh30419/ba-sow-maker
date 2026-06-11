"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";
import RichEditor from "@/components/RichEditor";

// Strip tags to check the brief actually has text (not just empty markup).
function hasText(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim().length > 0;
}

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
  const [files, setFiles] = useState<File[]>([]);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  function addFiles(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list);
    // De-dupe by name+size so re-selecting the same file does not double-add.
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
      return [...prev, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))];
    });
  }

  function removeFile(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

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

  // Fetch the live model list whenever the selected provider changes.
  useEffect(() => {
    if (!provider) {
      setModels([]);
      return;
    }
    setModel("");
    setModelsLoading(true);
    fetch(`/api/providers/${provider}/models`)
      .then((r) => r.json())
      .then((d) => setModels(d.models || []))
      .catch(() => setModels([]))
      .finally(() => setModelsLoading(false));
  }, [provider]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim() || !hasText(requirements)) {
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
      const projectId = data.project.id;

      // Upload any selected files to the new project (RAG knowledge base).
      // One failure does not abort the rest; failures are surfaced after.
      const failed: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setProgress(`Uploading ${i + 1}/${files.length}: ${f.name}`);
        const fd = new FormData();
        fd.append("file", f);
        const up = await fetch(`/api/projects/${projectId}/documents`, {
          method: "POST",
          body: fd,
        }).catch(() => null);
        if (!up || !up.ok) failed.push(f.name);
      }
      if (failed.length) {
        // Project exists; just warn and continue to it.
        console.warn("Some files failed to upload:", failed);
      }
      router.push(`/projects/${projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setCreating(false);
      setProgress("");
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
            <div className="brand-gradient px-6 py-5">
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
                <RichEditor
                  value={requirements}
                  onChange={setRequirements}
                  minHeight="13rem"
                  placeholder="Paste everything: goals, features, integrations, tech stack, constraints…"
                />
              </label>

              <div className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Reference files{" "}
                  <span className="text-slate-400 font-normal">
                    (optional, PDF/DOCX/TXT, max 15 MB each)
                  </span>
                </span>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 px-4 py-6 text-center transition hover:border-violet-400 hover:bg-violet-50/40">
                  <i className="fa-solid fa-cloud-arrow-up mb-2 text-2xl text-violet-400"></i>
                  <span className="text-sm font-medium text-slate-600">
                    Click to upload files
                  </span>
                  <span className="text-xs text-slate-400">
                    Briefs, RFPs, specs, prior SOWs — used to ground the AI
                  </span>
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {files.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {files.map((f, i) => (
                      <li
                        key={`${f.name}:${f.size}:${i}`}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        <i className="fa-regular fa-file text-violet-500"></i>
                        <span className="flex-1 truncate text-slate-700">{f.name}</span>
                        <span className="text-xs text-slate-400">
                          {(f.size / 1024 / 1024).toFixed(2)} MB
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          className="text-slate-400 hover:text-red-500"
                          title="Remove"
                        >
                          <i className="fa-solid fa-xmark"></i>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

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
                    Model{" "}
                    <span className="text-slate-400 font-normal">(optional)</span>
                    {modelsLoading && <i className="fa-solid fa-spinner fa-spin ml-1 text-slate-400"></i>}
                  </span>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    <option value="">Provider default</option>
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="submit"
                disabled={creating || providers.length === 0}
                className="brand-btn w-full rounded-lg px-5 py-3 text-sm font-bold"
              >
                {creating ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerInline /> {progress || "Creating project..."}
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
