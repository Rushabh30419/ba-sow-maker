"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SpinnerInline } from "@/components/LoadingSpinner";

interface Doc {
  id: string;
  filename: string;
  mimeType: string | null;
  source: string | null;
  bytes: number;
  status: string;
  error: string | null;
  contextId: string | null;
  createdAt: string;
  _count?: { chunks: number };
}

type FType = "pdf" | "docx" | "md" | "txt" | "csv" | "json" | "html" | "other";

function fileType(name: string, mime: string | null): FType {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (ext === "docx" || mime?.includes("wordprocessingml")) return "docx";
  if (ext === "md" || ext === "markdown") return "md";
  if (ext === "txt") return "txt";
  if (ext === "csv") return "csv";
  if (ext === "json") return "json";
  if (ext === "html" || ext === "htm") return "html";
  return "other";
}

const FT_META: Record<FType, { label: string; icon: string }> = {
  pdf:  { label: "PDF",  icon: "fa-file-pdf" },
  docx: { label: "DOCX", icon: "fa-file-word" },
  md:   { label: "MD",   icon: "fa-file-lines" },
  txt:  { label: "TXT",  icon: "fa-file-lines" },
  csv:  { label: "CSV",  icon: "fa-file-csv" },
  json: { label: "JSON", icon: "fa-file-code" },
  html: { label: "HTML", icon: "fa-file-code" },
  other:{ label: "FILE", icon: "fa-file" },
};

function humanSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function statusBadge(s: string) {
  if (s === "ready")  return "badge badge-emerald";
  if (s === "failed") return "badge badge-red";
  return "badge badge-amber";
}

export default function DocumentsPanel({
  projectId,
  reloadSignal = 0,
}: {
  projectId: string;
  reloadSignal?: number;
}) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/documents`);
    if (res.ok) {
      const d = await res.json();
      setDocs(d.documents || []);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, reloadSignal]);

  async function upload(file: File) {
    setUploading(true);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    if (source.trim()) fd.append("source", source.trim());
    const res = await fetch(`/api/projects/${projectId}/documents`, { method: "POST", body: fd });
    setUploading(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Upload failed");
    } else {
      setSource("");
    }
    load();
  }

  async function uploadMany(list: FileList | File[]) {
    const arr = Array.from(list);
    for (const f of arr) {
      await upload(f);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this document and its embeddings?")) return;
    await fetch(`/api/projects/${projectId}/documents/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="max-w-3xl mx-auto anim-fade-in">
      <h2 className="text-xl font-bold text-slate-900 mb-1">
        <i className="fa-solid fa-folder-tree mr-2 text-violet-600"></i>Knowledge Base
      </h2>
      <p className="text-sm text-slate-500 mb-5">
        Upload briefs, transcripts, specs or notes. They are embedded and used to ground
        generation and chat answers (RAG) for this project only.
      </p>

      {/* Upload card with drop zone */}
      <div className="card p-5 mb-5">
        <label className="block mb-3">
          <span className="text-xs font-semibold text-slate-600">Context label (optional)</span>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Free text, e.g. Client brief, Kickoff call, Spec v2"
            className="mt-1 input-base"
          />
        </label>

        <div
          className={`drop-zone ${drag ? "is-drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (e.dataTransfer.files.length) uploadMany(e.dataTransfer.files);
          }}
          onClick={() => fileRef.current?.click()}
        >
          <div className="h-12 w-12 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center text-xl">
            <i className="fa-solid fa-cloud-arrow-up"></i>
          </div>
          <p className="text-sm font-semibold text-slate-700">
            {uploading ? "Uploading & embedding..." : drag ? "Drop to upload" : "Drag & drop or click to upload"}
          </p>
          <p className="text-xs text-slate-500">PDF, DOCX, TXT, MD, CSV, JSON, HTML up to 15 MB each</p>
          {uploading && (
            <div className="w-48 mt-2"><div className="progress-track"><div className="progress-bar indeterminate"></div></div></div>
          )}
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            accept=".pdf,.docx,.txt,.md,.csv,.json,.html,.htm"
            onChange={(e) => {
              if (e.target.files?.length) uploadMany(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-600">
            <i className="fa-solid fa-circle-exclamation mr-1"></i>{error}
          </p>
        )}
      </div>

      {/* List */}
      {loading ? (
        <p className="text-sm text-slate-400"><SpinnerInline /> Loading documents...</p>
      ) : docs.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300 text-2xl mb-3">
            <i className="fa-solid fa-inbox"></i>
          </div>
          <p className="text-sm font-semibold text-slate-600">No documents yet.</p>
          <p className="text-xs text-slate-500 mt-1">Drop files above to get started.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {docs.map((d) => {
            const ft = fileType(d.filename, d.mimeType);
            const meta = FT_META[ft];
            return (
              <div key={d.id} className="card p-3 flex items-center gap-3 group">
                <div className={`h-10 w-10 rounded-lg flex items-center justify-center text-white shadow-sm fileicon-${ft}`}>
                  <i className={`fa-solid ${meta.icon}`}></i>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{d.filename}</p>
                    <span className={`filepill-${ft} text-[10px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {d.source ? <span className="font-medium">{d.source} · </span> : null}
                    {humanSize(d.bytes)}
                    {d._count ? ` · ${d._count.chunks} chunks` : ""}
                  </p>
                  {d.status === "failed" && d.error && (
                    <p className="text-xs text-red-600 mt-0.5">{d.error}</p>
                  )}
                </div>
                <span className={statusBadge(d.status)}>
                  {d.status === "ready" ? "Ready" : d.status === "failed" ? "Failed" : "Processing"}
                </span>
                <button
                  onClick={() => remove(d.id)}
                  className="h-8 w-8 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                  title="Delete"
                >
                  <i className="fa-solid fa-trash text-xs"></i>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
