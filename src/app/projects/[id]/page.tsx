"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";
import Markdown from "@/components/Markdown";
import QuestionsView from "@/components/QuestionsView";
import ChatPanel from "@/components/ChatPanel";
import DocumentsPanel from "@/components/DocumentsPanel";
import RichEditor from "@/components/RichEditor";
import ErrorBoundary from "@/components/ErrorBoundary";

interface Step {
  stepKey: string;
  content: string | null;
  version: number;
  provider: string | null;
  model: string | null;
  updatedAt: string;
}
interface Project {
  id: string;
  name: string;
  clientName: string | null;
  requirements: string | null;
  provider: string | null;
  model: string | null;
  status: string;
  steps: Step[];
}
interface Provider {
  key: string;
  label: string;
  model: string;
}
interface Version {
  version: number;
  content: string | null;
  updateNote: string | null;
  provider: string | null;
  model: string | null;
  createdAt: string;
}
interface DocType {
  key: string;
  label: string;
  blurb: string | null;
  icon: string | null;
  gradient: string | null;
  sortOrder: number;
  dependsOn: string[];
  includeInFullFlow: boolean;
}

const UTILITY_TABS = [
  { key: "documents", label: "Documents", icon: "fa-solid fa-folder-tree", gradient: "from-indigo-500 to-violet-500" },
  { key: "chat", label: "Chat", icon: "fa-solid fa-comments", gradient: "from-fuchsia-500 to-pink-500" },
  { key: "export", label: "Export", icon: "fa-solid fa-download", gradient: "from-amber-500 to-orange-500" },
];

const UTILITY_KEYS = UTILITY_TABS.map((t) => t.key);

type TabKey = string;

export default function ProjectDetail({ params }: { params: { id: string } }) {
  const { id } = params;
  const [project, setProject] = useState<Project | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [docTypes, setDocTypes] = useState<DocType[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("questions");
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<"" | "generate" | "regenerate" | "update" | "fullflow">("");
  const [error, setError] = useState("");
  const [updateNote, setUpdateNote] = useState("");
  const [focusNote, setFocusNote] = useState("");
  const [copied, setCopied] = useState("");
  const [editing, setEditing] = useState(false);
  const [reqDraft, setReqDraft] = useState("");
  const [flash, setFlash] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [msMode, setMsMode] = useState<"auto" | "fixed">("auto");
  const [msNum, setMsNum] = useState(6);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [addNote, setAddNote] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [docsRefresh, setDocsRefresh] = useState(0);
  const [fullFlowBusy, setFullFlowBusy] = useState(false);
  const [fullFlowJobId, setFullFlowJobId] = useState<string | null>(null);
  const [fullFlowSteps, setFullFlowSteps] = useState<{ key: string; status: string; error?: string }[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);

  const reload = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}`);
    if (!res.ok) return setNotFound(true);
    const d = await res.json();
    setProject(d.project);
    setReqDraft(d.project.requirements || "");
  }, [id]);

  useEffect(() => {
    reload().finally(() => setLoading(false));
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => setProviders(d.providers || []));
    fetch("/api/document-types")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setDocTypes(d.data || []);
      });
  }, [reload]);

  useEffect(() => {
    const key = project?.provider;
    if (!key) { setModels([]); return; }
    setModelsLoading(true);
    fetch(`/api/providers/${key}/models`)
      .then((r) => r.json())
      .then((d) => setModels(d.models || []))
      .catch(() => setModels([]))
      .finally(() => setModelsLoading(false));
  }, [project?.provider]);

  const stepMap = useMemo(() => {
    const m: Record<string, Step> = {};
    project?.steps.forEach((s) => (m[s.stepKey] = s));
    return m;
  }, [project]);

  useEffect(() => {
    if (!project || docTypes.length === 0) return;
    const firstGenerated = docTypes.find((dt) => stepMap[dt.key]?.content);
    if (firstGenerated) setActiveTab(firstGenerated.key);
    else if (docTypes.length > 0) setActiveTab(docTypes[0].key);
  }, [project, stepMap, docTypes]);

  useEffect(() => {
    const s = stepMap[activeTab];
    setSelectedVersion(null);
    if (s?.content && s.version > 1 && !UTILITY_KEYS.includes(activeTab)) {
      loadVersions();
    } else {
      setVersions([]);
    }
  }, [activeTab, stepMap]);

  useEffect(() => {
    if (!fullFlowJobId) return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/projects/${id}/full-flow/${fullFlowJobId}`);
      if (!res.ok) return;
      const d = await res.json();
      const job = d.data;
      if (job) {
        setFullFlowSteps((job.steps || []) as any);
        if (["completed", "failed", "cancelled"].includes(job.status)) {
          setFullFlowBusy(false);
          setFullFlowJobId(null);
          reload();
          clearInterval(interval);
        }
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [fullFlowJobId, id, reload]);

  async function patch(data: Record<string, unknown>) {
    await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await reload();
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
  }

  async function generate(
    withUpdate: boolean,
    action: "generate" | "regenerate" | "update" = withUpdate ? "update" : "generate"
  ) {
    setError("");
    setBusy(true);
    setBusyAction(action);
    setStreamingText("");
    setIsStreaming(true);
    try {
      const res = await fetch(`/api/projects/${id}/generate/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stepKey: activeTab,
          updateNote: withUpdate ? updateNote : undefined,
          focusNote: !withUpdate ? focusNote.trim() || undefined : undefined,
          milestoneCount: activeTab === "milestones" && msMode === "fixed" ? msNum : undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Generation failed" }));
        throw new Error(data.error || "Generation failed");
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.type === "text" && evt.text) {
              setStreamingText((prev) => prev + evt.text);
            } else if (evt.type === "done") {
              setUpdateNote("");
              setFocusNote("");
              await reload();
            } else if (evt.type === "error") {
              throw new Error(evt.error || "Generation failed");
            }
          } catch (e) {
            if (e instanceof Error && e.message !== "Generation failed") throw e;
          }
        }
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
      setBusyAction("");
      setStreamingText("");
      setIsStreaming(false);
    }
  }

  async function startFullFlow() {
    if (!project?.provider) {
      setError("Select an AI provider first.");
      return;
    }
    setFullFlowBusy(true);
    setBusyAction("fullflow");
    setError("");
    try {
      const res = await fetch(`/api/projects/${id}/full-flow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: project.provider,
          model: project.model,
          focusNote: focusNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start full flow");
      setFullFlowJobId(data.data.id);
      setFullFlowSteps([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start full flow");
      setFullFlowBusy(false);
      setBusyAction("");
    }
  }

  async function addClientNote() {
    const note = addNote.trim();
    if (!note || !project) return;
    setAddBusy(true);
    const stamp = new Date().toLocaleDateString();
    const block = `\n\n--- Client update (${stamp}) ---\n${note}`;
    const next = (project.requirements || "") + block;
    try {
      await patch({ requirements: next });
      setAddNote("");
    } finally {
      setAddBusy(false);
    }
  }

  async function uploadSidebarFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setAddBusy(true);
    try {
      for (const f of Array.from(list)) {
        const fd = new FormData();
        fd.append("file", f);
        await fetch(`/api/projects/${id}/documents`, { method: "POST", body: fd }).catch(() => null);
      }
      setFlash("Documents added");
      setTimeout(() => setFlash(""), 1500);
      setDocsRefresh((n) => n + 1);
      setActiveTab("documents");
    } finally {
      setAddBusy(false);
    }
  }

  async function loadVersions() {
    const res = await fetch(`/api/projects/${id}/generate?stepKey=${activeTab}`);
    if (res.ok) {
      const d = await res.json();
      setVersions(d.versions || []);
    }
  }

  function copyRaw() {
    const step = stepMap[activeTab];
    if (step?.content)
      navigator.clipboard.writeText(step.content).then(() => {
        setCopied("Copied!");
        setTimeout(() => setCopied(""), 1500);
      });
  }

  function handleTabChange(tab: TabKey) {
    setActiveTab(tab);
    setError("");
    setUpdateNote("");
    setFocusNote("");
    setSelectedVersion(null);
  }

  function getTabIcon(tabKey: string): string {
    const dt = docTypes.find((d) => d.key === tabKey);
    if (dt?.icon) return dt.icon;
    const ut = UTILITY_TABS.find((t) => t.key === tabKey);
    return ut?.icon || "fa-solid fa-file";
  }

  function getTabGradient(tabKey: string): string {
    const dt = docTypes.find((d) => d.key === tabKey);
    if (dt?.gradient) return dt.gradient;
    const ut = UTILITY_TABS.find((t) => t.key === tabKey);
    return ut?.gradient || "from-violet-500 to-purple-500";
  }

  const currentStep = stepMap[activeTab];
  const generatedCount = project?.steps.filter((s) => s.content).length || 0;
  const totalDocTypes = docTypes.length || 3;

  const allTabs = [
    ...docTypes.map((dt) => ({ key: dt.key, label: dt.label })),
    ...UTILITY_TABS,
  ];

  if (notFound)
    return (
      <main className="w-full min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <i className="fa-solid fa-circle-exclamation text-red-400 text-4xl mb-4"></i>
          <p className="text-red-600 font-semibold text-lg mb-4">Project not found.</p>
          <a href="/projects" className="text-sm text-violet-600 hover:underline">
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to Projects
          </a>
        </div>
      </main>
    );

  if (loading || !project) return <PageLoader message="Loading project..." />;

  return (
    <ErrorBoundary>
      <main className="w-full h-screen bg-slate-100 flex overflow-hidden">
      <aside className="w-[30%] min-w-[280px] max-w-[400px] bg-white border-r border-slate-200 flex flex-col overflow-y-auto">
        <div className="px-5 pt-5">
          <a href="/projects" className="inline-flex items-center gap-1 text-sm text-violet-600 hover:text-violet-800 hover:underline">
            <i className="fa-solid fa-arrow-left mr-1"></i> Projects
          </a>
        </div>

        <div className="px-5 pt-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shrink-0">
              {project.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-ink truncate">{project.name}</h1>
              <p className="text-xs text-slate-500">
                <i className="fa-solid fa-building mr-1"></i>
                {project.clientName || "No client"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-slate-600">Progress</span>
            <span className="text-xs text-violet-600 font-bold">{generatedCount}/{totalDocTypes}</span>
          </div>
          <div className="flex gap-1.5">
            {docTypes.slice(0, 8).map((dt) => (
              <div
                key={dt.key}
                className={`h-2 flex-1 rounded-full ${
                  stepMap[dt.key]?.content
                    ? "bg-gradient-to-r from-violet-500 to-purple-500"
                    : "bg-slate-200"
                }`}
              ></div>
            ))}
          </div>

          {!fullFlowBusy && docTypes.length > 0 && (
            <button
              onClick={startFullFlow}
              disabled={busy || !project.provider}
              className="mt-3 w-full rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white hover:shadow-lg transition-all disabled:opacity-50"
            >
              <i className="fa-solid fa-bolt mr-1"></i> Generate Full Flow
            </button>
          )}

          {fullFlowBusy && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-amber-700">
                  <SpinnerInline /> Full Flow running...
                </p>
                {fullFlowJobId && (
                  <button
                    onClick={async () => {
                      await fetch(`/api/projects/${id}/full-flow/${fullFlowJobId}/cancel`, { method: "POST" });
                    }}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Cancel
                  </button>
                )}
              </div>
              {fullFlowSteps.map((s, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-slate-600">
                  {s.status === "done" ? <i className="fa-solid fa-check text-emerald-500"></i> :
                   s.status === "running" ? <i className="fa-solid fa-spinner fa-spin text-amber-500"></i> :
                   s.status === "failed" ? <i className="fa-solid fa-xmark text-red-500"></i> :
                   <i className="fa-solid fa-clock text-slate-400"></i>}
                  <span>{s.key}</span>
                  {s.error && <span className="text-red-500 truncate">({s.error})</span>}
                </div>
              ))}
            </div>
          )}

          {flash && (
            <p className="mt-2 text-xs text-emerald-600 font-medium anim-fade-in">
              <i className="fa-solid fa-check mr-1"></i>{flash}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-b border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              <i className="fa-solid fa-file-lines mr-1"></i> Brief
            </h2>
            <button onClick={() => setEditing((v) => !v)} className="text-xs text-violet-600 hover:underline">
              {editing ? "Cancel" : "Edit"}
            </button>
          </div>
          {editing ? (
            <div className="space-y-2">
              <RichEditor value={reqDraft} onChange={setReqDraft} minHeight="9rem" placeholder="Paste or write the project brief..." />
              <button
                onClick={async () => { await patch({ requirements: reqDraft }); setEditing(false); }}
                className="brand-btn rounded-lg px-4 py-1.5 text-xs font-bold"
              >
                <i className="fa-solid fa-floppy-disk mr-1"></i> Save
              </button>
            </div>
          ) : project.requirements ? (
            /^\s*<[a-z]/i.test(project.requirements) ? (
              <div className="prose-doc text-xs max-h-28 overflow-y-auto" dangerouslySetInnerHTML={{ __html: project.requirements }} />
            ) : (
              <p className="text-xs text-slate-600 leading-relaxed max-h-28 overflow-y-auto whitespace-pre-wrap">{project.requirements}</p>
            )
          ) : (
            <p className="text-xs text-slate-400">No brief added.</p>
          )}
        </div>

        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
            <i className="fa-solid fa-circle-plus mr-1"></i> Add client info
          </h2>
          <p className="text-[11px] text-slate-400 mb-2 leading-snug">
            New details or documents from the client. Added here, they are used in every future generation.
          </p>
          <textarea
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs resize-none focus:border-violet-500 focus:outline-none"
            rows={3} value={addNote} onChange={(e) => setAddNote(e.target.value)}
            placeholder="e.g. Client confirmed they use Google Workspace for calendar/booking..."
          />
          <button onClick={addClientNote} disabled={addBusy || !addNote.trim()}
            className="mt-2 w-full brand-btn rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50">
            {addBusy ? <span className="inline-flex items-center gap-1.5"><SpinnerInline /> Saving...</span> :
              <span><i className="fa-solid fa-plus mr-1"></i> Add to brief</span>}
          </button>
          <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-violet-400 hover:bg-violet-50/40">
            <i className="fa-solid fa-paperclip text-violet-400"></i> Attach document(s)
            <input type="file" multiple className="hidden" disabled={addBusy}
              onChange={(e) => { uploadSidebarFiles(e.target.files); e.target.value = ""; }} />
          </label>
        </div>

        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
            <i className="fa-solid fa-microchip mr-1"></i> AI Engine
          </h2>
          <label className="block mb-2">
            <span className="text-xs text-slate-500">Provider</span>
            <select className="mt-0.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              value={project.provider || ""} onChange={(e) => patch({ provider: e.target.value })}>
              {providers.length === 0 && <option value="">none</option>}
              {providers.map((p) => (<option key={p.key} value={p.key}>{p.label} ({p.model})</option>))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">
              Model {modelsLoading && <i className="fa-solid fa-spinner fa-spin ml-1"></i>}
            </span>
            <select className="mt-0.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              value={project.model || ""} onChange={(e) => patch({ model: e.target.value || null })}>
              <option value="">Provider default</option>
              {project.model && !models.includes(project.model) && (<option value={project.model}>{project.model}</option>)}
              {models.map((m) => (<option key={m} value={m}>{m}</option>))}
            </select>
          </label>
        </div>

        <div className="px-5 py-4 flex-1">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
            <i className="fa-solid fa-list-check mr-1"></i> Deliverables
          </h2>
          <div className="space-y-2">
            {docTypes.map((dt) => {
              const done = !!stepMap[dt.key]?.content;
              return (
                <button key={dt.key} onClick={() => handleTabChange(dt.key)}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                    activeTab === dt.key ? "bg-violet-50 border border-violet-200 text-violet-700" : "hover:bg-slate-50 text-slate-600"}`}>
                  <i className={`${dt.icon || "fa-solid fa-file"} text-base w-5 text-center`}></i>
                  <span className="flex-1 text-left">{dt.label}</span>
                  {done ? (
                    <span className="text-xs text-emerald-600 font-bold">v{stepMap[dt.key].version} <i className="fa-solid fa-check text-[10px]"></i></span>
                  ) : (<span className="text-xs text-slate-400">—</span>)}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      <section className="flex-1 flex flex-col overflow-hidden">
        <div className="bg-white border-b border-slate-200 px-6">
          <div className="flex items-center gap-1 overflow-x-auto">
            {allTabs.map((t) => {
              const visuallyActive = activeTab === t.key;
              return (
                <button key={t.key} onClick={() => handleTabChange(t.key)}
                  className={`relative px-4 py-3 text-sm font-semibold transition-all whitespace-nowrap ${
                    visuallyActive ? "brand-text" : "text-slate-500 hover:text-slate-700"}`}>
                  <i className={`${getTabIcon(t.key)} mr-1.5`}></i>
                  {t.label}
                  {visuallyActive && (<div className="absolute bottom-0 left-2 right-2 h-0.5 brand-gradient rounded-full"></div>)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 anim-fade-in">
              <i className="fa-solid fa-circle-exclamation mr-2"></i>{error}
            </div>
          )}

          {activeTab === "export" && (
            <div className="max-w-2xl mx-auto anim-fade-in">
              <h2 className="text-xl font-bold text-ink mb-2"><i className="fa-solid fa-download mr-2 text-violet-500"></i>Export Deliverables</h2>
              <p className="text-sm text-slate-500 mb-6">Download your generated documents as .docx or .md files.</p>
              <div className="space-y-3">
                <a href={`/api/projects/${id}/export?step=all`}
                  className={`flex items-center gap-4 rounded-xl border bg-white p-5 hover:shadow-md transition-all ${
                    generatedCount > 0 ? "border-slate-200 hover:border-violet-300" : "border-slate-100 opacity-50 pointer-events-none"}`}>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-lg shadow">
                    <i className="fa-solid fa-box-archive"></i>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-ink">Full Pack (all deliverables)</h3>
                    <p className="text-xs text-slate-500">All {generatedCount} generated documents in one file</p>
                  </div>
                  <span className="text-sm font-bold text-violet-600"><i className="fa-solid fa-arrow-down mr-1"></i>.docx</span>
                </a>
                <a href={`/api/projects/${id}/export?step=all&format=pdf`}
                  className={`flex items-center gap-4 rounded-xl border bg-white p-5 hover:shadow-md transition-all ${
                    generatedCount > 0 ? "border-slate-200 hover:border-amber-300" : "border-slate-100 opacity-50 pointer-events-none"}`}>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center text-white text-lg shadow">
                    <i className="fa-solid fa-file-pdf"></i>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-ink">Full Pack (PDF)</h3>
                    <p className="text-xs text-slate-500">All deliverables in one PDF file</p>
                  </div>
                  <span className="text-sm font-bold text-amber-600"><i className="fa-solid fa-arrow-down mr-1"></i>.pdf</span>
                </a>
                <a href={`/api/projects/${id}/export?step=all&format=md`}
                  className={`flex items-center gap-4 rounded-xl border bg-white p-5 hover:shadow-md transition-all ${
                    generatedCount > 0 ? "border-slate-200 hover:border-emerald-300" : "border-slate-100 opacity-50 pointer-events-none"}`}>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center text-white text-lg shadow">
                    <i className="fa-solid fa-file-code"></i>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-ink">Full Pack (Markdown)</h3>
                    <p className="text-xs text-slate-500">All deliverables as raw markdown</p>
                  </div>
                  <span className="text-sm font-bold text-emerald-600"><i className="fa-solid fa-arrow-down mr-1"></i>.md</span>
                </a>
                {docTypes.map((dt) => {
                  const done = !!stepMap[dt.key]?.content;
                  return (
                    <div key={dt.key}
                      className={`flex items-center gap-4 rounded-xl border bg-white p-5 transition-all ${
                        done ? "border-slate-200 hover:border-violet-300 hover:shadow-md" : "border-slate-100 opacity-50 pointer-events-none"}`}>
                      <div className={`h-10 w-10 rounded-lg bg-gradient-to-br ${dt.gradient || "from-violet-500 to-purple-500"} flex items-center justify-center text-white shadow`}>
                        <i className={dt.icon || "fa-solid fa-file"}></i>
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-ink">{dt.label}</h3>
                        <p className="text-xs text-slate-500">{done ? `Version ${stepMap[dt.key].version}` : "Not generated yet"}</p>
                      </div>
                      {done && (
                        <div className="flex gap-2">
                          <a href={`/api/projects/${id}/export?step=${dt.key}`}
                            className="text-xs font-bold text-violet-600 hover:underline"><i className="fa-solid fa-file-word mr-1"></i>.docx</a>
                          <a href={`/api/projects/${id}/export?step=${dt.key}&format=pdf`}
                            className="text-xs font-bold text-amber-600 hover:underline"><i className="fa-solid fa-file-pdf mr-1"></i>.pdf</a>
                          <a href={`/api/projects/${id}/export?step=${dt.key}&format=md`}
                            className="text-xs font-bold text-emerald-600 hover:underline"><i className="fa-solid fa-file-code mr-1"></i>.md</a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "documents" && <DocumentsPanel projectId={id} reloadSignal={docsRefresh} />}
          {activeTab === "chat" && <ChatPanel projectId={id} />}

          {!UTILITY_KEYS.includes(activeTab) && (
            <div className="w-full flex gap-6 items-start anim-fade-in">
              <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-ink">
                    <i className={`${getTabIcon(activeTab)} mr-2 brand-text`}></i>
                    {docTypes.find((d) => d.key === activeTab)?.label || activeTab}
                  </h2>
                  {currentStep && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedVersion ? `Viewing v${selectedVersion}` : `v${currentStep.version}`} · {currentStep.provider}/{currentStep.model}
                    </p>
                  )}
                </div>
              </div>

              {activeTab === "milestones" && !currentStep?.content && (
                <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm font-bold text-slate-700 mb-2"><i className="fa-solid fa-sliders mr-1"></i> How many milestones?</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                      <input type="radio" name="msmode" checked={msMode === "auto"} onChange={() => setMsMode("auto")} className="accent-violet-600" />
                      Auto
                    </label>
                    <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                      <input type="radio" name="msmode" checked={msMode === "fixed"} onChange={() => setMsMode("fixed")} className="accent-violet-600" />
                      Specify
                    </label>
                    <input type="number" min={1} max={20} value={msNum} disabled={msMode !== "fixed"}
                      onChange={(e) => setMsNum(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                      className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100 disabled:text-slate-400" />
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                {!currentStep?.content ? (
                  <div className="p-12 text-center">
                    <div className="text-5xl text-slate-300 mb-4"><i className={getTabIcon(activeTab)}></i></div>
                    <p className="text-lg font-semibold text-slate-700 mb-2">Not generated yet</p>
                    <p className="text-sm text-slate-500 mb-5">Click below to generate this deliverable</p>
                    <div className="mx-auto mb-5 max-w-lg text-left">
                      <label className="mb-1.5 block text-xs font-bold text-slate-600">
                        <i className="fa-solid fa-bullseye mr-1 brand-text"></i>
                        Any additional requirements or specific details to focus on?
                        <span className="ml-1 font-normal text-slate-400">(optional)</span>
                      </label>
                      <textarea
                        className="h-24 w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
                        value={focusNote} onChange={(e) => setFocusNote(e.target.value)}
                        placeholder="e.g. Emphasise WhatsApp Business API limits, GA4 + GTM setup..."
                      />
                    </div>
                    <button onClick={() => generate(false)} disabled={busy}
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-8 py-3 text-sm font-bold text-white hover:shadow-lg transition-all disabled:opacity-50">
                      {busy ? <span className="inline-flex items-center gap-2"><SpinnerInline /> Generating...</span> :
                        <span><i className="fa-solid fa-wand-magic-sparkles mr-2"></i>Generate {docTypes.find((d) => d.key === activeTab)?.label || activeTab}</span>}
                    </button>
                  </div>
                ) : (
                  <div className="p-5">
                    <div className="flex flex-wrap gap-2 mb-4">
                      <button onClick={copyRaw} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition">
                        <i className="fa-regular fa-copy mr-1"></i> Copy
                      </button>
                      <a href={`/api/projects/${id}/export?step=${activeTab}`}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition">
                        <i className="fa-solid fa-file-arrow-down mr-1"></i> .docx
                      </a>
                      <a href={`/api/projects/${id}/export?step=${activeTab}&format=md`}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition">
                        <i className="fa-solid fa-file-code mr-1"></i> .md
                      </a>
                      <a href={`/api/projects/${id}/export?step=${activeTab}&format=pdf`}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition">
                        <i className="fa-solid fa-file-pdf mr-1"></i> .pdf
                      </a>
                      <button onClick={() => generate(false, "regenerate")} disabled={busy}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition disabled:opacity-50">
                        {busyAction === "regenerate" ? <span className="inline-flex items-center gap-1.5"><SpinnerInline /> Regenerating...</span> :
                          <span><i className="fa-solid fa-rotate mr-1"></i> Regenerate</span>}
                      </button>
                      <span className="self-center text-xs text-emerald-600 font-medium anim-fade-in">{copied}</span>
                    </div>

                    <div className="relative rounded-lg border border-slate-100 bg-slate-50 p-5">
                      {(busyAction === "regenerate" || busyAction === "update") && !isStreaming && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-white/70 backdrop-blur-sm anim-fade-in">
                          <div className="flex flex-col items-center gap-3 text-center">
                            <div className="spinner-lg"></div>
                            <p className="text-sm font-semibold text-violet-700">Preparing...</p>
                          </div>
                        </div>
                      )}
                      {isStreaming && streamingText ? (
                        <div>
                          <p className="text-xs font-bold text-violet-600 mb-3">
                            <i className="fa-solid fa-spinner fa-spin mr-1"></i> Generating...
                          </p>
                          {activeTab === "questions" ?
                            <QuestionsView content={streamingText} /> :
                            <Markdown text={streamingText} />}
                        </div>
                      ) : selectedVersion !== null && versions.length > 0 ? (
                        <div>
                          <p className="text-xs font-bold text-violet-600 mb-3">Viewing v{selectedVersion}</p>
                          {activeTab === "questions" ?
                            <QuestionsView content={versions.find((v) => v.version === selectedVersion)?.content || ""} /> :
                            <Markdown text={versions.find((v) => v.version === selectedVersion)?.content || ""} />}
                        </div>
                      ) : activeTab === "questions" ?
                        <QuestionsView content={currentStep.content} /> :
                        <Markdown text={currentStep.content} />}
                    </div>

                    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <h3 className="text-sm font-bold text-slate-700 mb-1"><i className="fa-solid fa-pen-to-square mr-1"></i> Update this step</h3>
                      <p className="text-xs text-slate-500 mb-3">Describe what changed. A new version will be generated.</p>
                      <textarea
                        className="h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm resize-none focus:border-violet-500 focus:outline-none mb-2"
                        value={updateNote} onChange={(e) => setUpdateNote(e.target.value)}
                        placeholder="e.g. Client confirmed TradingView access is invite-only..."
                      />
                      <button onClick={() => generate(true, "update")} disabled={busy || !updateNote.trim()}
                        className="rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 px-5 py-2 text-xs font-bold text-white hover:shadow-lg transition-all disabled:opacity-50">
                        {busyAction === "update" ? <span className="inline-flex items-center gap-2"><SpinnerInline /> Updating...</span> :
                          <span><i className="fa-solid fa-arrow-rotate-right mr-1"></i> Update & regenerate</span>}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>

              {currentStep?.content && versions.length > 1 && (
                <aside className="w-72 shrink-0 rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-sm font-bold text-slate-700 mb-3">
                    <i className="fa-solid fa-clock-rotate-left mr-1 brand-text"></i> Versions
                  </h3>
                  <div className="space-y-1.5 max-h-[70vh] overflow-y-auto">
                    <button onClick={() => setSelectedVersion(null)}
                      className={`w-full text-left rounded-lg px-3 py-2 text-sm transition border ${
                        selectedVersion === null ? "bg-violet-50 border-violet-200" : "border-transparent hover:bg-slate-50"}`}>
                      <span className="font-bold brand-text">v{currentStep.version}</span>
                      <span className="ml-2 text-xs text-emerald-600 font-semibold">Current</span>
                    </button>
                    {versions.filter((v) => v.version !== currentStep.version).map((v) => (
                      <button key={v.version} onClick={() => setSelectedVersion(v.version)}
                        className={`w-full text-left rounded-lg px-3 py-2 transition border ${
                          selectedVersion === v.version ? "bg-violet-50 border-violet-200" : "border-transparent hover:bg-slate-50"}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-600 text-sm">v{v.version}</span>
                          <span className="text-[10px] text-slate-400">{new Date(v.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{v.updateNote || "Initial generation"}</p>
                      </button>
                    ))}
                  </div>
                  {selectedVersion !== null && (
                    <button onClick={() => setSelectedVersion(null)}
                      className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                      <i className="fa-solid fa-arrow-left mr-1"></i> Back to current
                    </button>
                  )}
                </aside>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
    </ErrorBoundary>
  );
}
