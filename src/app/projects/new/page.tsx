"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SpinnerInline } from "@/components/LoadingSpinner";
import RichEditor from "@/components/RichEditor";
import Link from "next/link";

function hasText(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim().length > 0;
}

function fileType(name: string): "pdf" | "docx" | "md" | "txt" | "csv" | "json" | "html" | "other" {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "md" || ext === "markdown") return "md";
  if (ext === "txt") return "txt";
  if (ext === "csv") return "csv";
  if (ext === "json") return "json";
  if (ext === "html" || ext === "htm") return "html";
  return "other";
}

const FT_META: Record<string, { label: string; icon: string }> = {
  pdf:  { label: "PDF",  icon: "fa-file-pdf" },
  docx: { label: "DOCX", icon: "fa-file-word" },
  md:   { label: "MD",   icon: "fa-file-lines" },
  txt:  { label: "TXT",  icon: "fa-file-lines" },
  csv:  { label: "CSV",  icon: "fa-file-csv" },
  json: { label: "JSON", icon: "fa-file-code" },
  html: { label: "HTML", icon: "fa-file-code" },
  other:{ label: "FILE", icon: "fa-file" },
};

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
  const [drag, setDrag] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list);
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
      return [...prev, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))];
    });
  }

  function removeFile(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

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
      if (failed.length) console.warn("Some files failed to upload:", failed);
      router.push(`/projects/${projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setCreating(false);
      setProgress("");
    }
  }

  return (
    <main className="w-full min-h-[calc(100vh-64px)]">
      <div className="w-full px-5 py-8 sm:py-10">
        <div className="max-w-3xl mx-auto anim-slide-up">
          {/* Back link */}
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-[var(--brand-secondary)] mb-5 transition group"
          >
            <i className="fa-solid fa-arrow-left text-xs group-hover:-translate-x-0.5 transition-transform"></i>
            Back to Projects
          </Link>

          {/* Hero / progress card */}
          <div className="card overflow-hidden">
            <div className="hero-dark relative px-6 py-7 sm:px-8 sm:py-9">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 shrink-0 rounded-lg bg-white/10 backdrop-blur border border-white/15 flex items-center justify-center text-white text-xl shadow-lg">
                  <i className="fa-solid fa-rocket"></i>
                </div>
                <div className="flex-1">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-white">New Project</h1>
                  <p className="text-white/75 text-sm mt-1.5 max-w-xl">
                    Paste your brief to get started. The more detail you give, the better the deliverables.
                  </p>
                </div>
              </div>

              {/* Step dots */}
              <div className="mt-6 flex items-center gap-2 text-xs text-white/70">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-5 w-5 rounded-full bg-white text-[var(--brand-secondary)] flex items-center justify-center text-[10px] font-semibold">1</span>
                  Brief
                </span>
                <span className="h-px flex-1 bg-white/20"></span>
                <span className="inline-flex items-center gap-1.5 text-white/50">
                  <span className="h-5 w-5 rounded-full bg-white/15 text-white/70 flex items-center justify-center text-[10px] font-semibold">2</span>
                  Generate
                </span>
                <span className="h-px flex-1 bg-white/10"></span>
                <span className="inline-flex items-center gap-1.5 text-white/50">
                  <span className="h-5 w-5 rounded-full bg-white/15 text-white/70 flex items-center justify-center text-[10px] font-semibold">3</span>
                  Export
                </span>
              </div>
            </div>

            <form onSubmit={submit} className="p-6 sm:p-8 space-y-6">
              {providers.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-start gap-2.5">
                  <i className="fa-solid fa-triangle-exclamation mt-0.5"></i>
                  <span>
                    No AI providers configured. Add an API key to{" "}
                    <code className="bg-amber-100 px-1.5 py-0.5 rounded text-xs">.env.local</code> and restart.
                  </span>
                </div>
              )}
              {error && (
                <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-4 py-3 text-sm text-[var(--danger)] flex items-start gap-2.5 anim-fade-in">
                  <i className="fa-solid fa-circle-exclamation mt-0.5"></i>
                  <span>{error}</span>
                </div>
              )}

              {/* Name + client */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <i className="fa-solid fa-folder text-[var(--brand-secondary)] text-xs"></i>
                    Project name <span className="text-[var(--danger)]">*</span>
                  </span>
                  <input
                    className="input-base"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. VeylanLabs Premium Trading SaaS"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <i className="fa-solid fa-building text-[var(--brand-secondary)] text-xs"></i>
                    Client
                  </span>
                  <input
                    className="input-base"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Company name"
                  />
                </label>
              </div>

              {/* Brief */}
              <div>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <i className="fa-solid fa-file-lines text-[var(--brand-secondary)] text-xs"></i>
                    Project requirements / brief <span className="text-[var(--danger)]">*</span>
                  </span>
                  <RichEditor
                    value={requirements}
                    onChange={setRequirements}
                    minHeight="14rem"
                    placeholder="Paste everything: goals, features, integrations, tech stack, constraints, deadlines…"
                  />
                  <span className="mt-1.5 block text-xs text-muted">
                    <i className="fa-solid fa-lightbulb text-amber-400 mr-1"></i>
                    Tip: include audience, success metrics and any must-have integrations for sharper outputs.
                  </span>
                </label>
              </div>

              {/* Reference files (drag & drop) */}
              <div>
                <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                  <i className="fa-solid fa-paperclip text-[var(--brand-secondary)] text-xs"></i>
                  Reference files
                  <span className="text-muted font-normal">
                    — optional, PDF / DOCX / TXT / MD, max 15 MB each
                  </span>
                </span>
                <label
                  className={`drop-zone cursor-pointer ${drag ? "is-drag" : ""}`}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
                  }}
                >
                  <div className="h-12 w-12 rounded-lg bg-[var(--brand-secondary)]/5 text-[var(--brand-secondary)] flex items-center justify-center text-xl">
                    <i className="fa-solid fa-cloud-arrow-up"></i>
                  </div>
                  <p className="text-sm font-semibold text-primary">
                    {drag ? "Drop to upload" : "Drag & drop or click to upload"}
                  </p>
                  <p className="text-xs text-muted">
                    Briefs, RFPs, specs, prior SOWs — used to ground the AI
                  </p>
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
                  <ul className="mt-3 space-y-1.5">
                    {files.map((f, i) => {
                      const ft = fileType(f.name);
                      const meta = FT_META[ft];
                      return (
                        <li
                          key={`${f.name}:${f.size}:${i}`}
                          className="flex items-center gap-2.5 rounded-lg border border-hair bg-white px-3 py-2 text-sm group"
                        >
                          <span className={`h-8 w-8 rounded-lg flex items-center justify-center text-white text-xs shadow-sm fileicon-${ft}`}>
                            <i className={`fa-solid ${meta.icon}`}></i>
                          </span>
                          <span className={`filepill-${ft} text-[10px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5`}>
                            {meta.label}
                          </span>
                          <span className="flex-1 truncate text-primary">{f.name}</span>
                          <span className="text-xs text-muted tabular-nums">
                            {(f.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFile(i)}
                            className="h-7 w-7 rounded-md text-muted hover:text-[var(--danger)] hover:bg-[var(--danger)]/5 transition flex items-center justify-center"
                            title="Remove"
                          >
                            <i className="fa-solid fa-xmark text-xs"></i>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* AI provider + model */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <i className="fa-solid fa-microchip text-[var(--brand-secondary)] text-xs"></i>
                    AI provider
                  </span>
                  <select
                    className="select-base"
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
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <i className="fa-solid fa-cube text-[var(--brand-secondary)] text-xs"></i>
                    Model
                    <span className="text-muted font-normal">(optional)</span>
                    {modelsLoading && (
                      <i className="fa-solid fa-spinner fa-spin text-muted text-xs"></i>
                    )}
                  </span>
                  <select
                    className="select-base"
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

              <div className="border-t border-hair pt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  disabled={creating || providers.length === 0}
                  className="brand-btn rounded-lg px-6 py-3 text-sm font-semibold flex-1 sm:flex-none"
                >
                  {creating ? (
                    <span className="inline-flex items-center gap-2">
                      <SpinnerInline /> {progress || "Creating project..."}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <i className="fa-solid fa-wand-magic-sparkles"></i>
                      Create project
                      <i className="fa-solid fa-arrow-right text-xs opacity-80"></i>
                    </span>
                  )}
                </button>
                <Link
                  href="/projects"
                  className="text-sm text-muted hover:text-primary font-medium text-center sm:text-left px-3 py-2"
                >
                  Cancel
                </Link>
                {creating && (
                  <div className="flex-1 min-w-[160px]">
                    <div className="progress-track">
                      <div className="progress-bar indeterminate"></div>
                    </div>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
