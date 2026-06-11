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

function humanSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function DocumentsPanel({
  projectId,
  reloadSignal = 0,
}: {
  projectId: string;
  // Bump from the parent to force a reload (e.g. after a sidebar upload).
  reloadSignal?: number;
}) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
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

  async function remove(id: string) {
    if (!window.confirm("Delete this document and its embeddings?")) return;
    await fetch(`/api/projects/${projectId}/documents/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="max-w-3xl mx-auto anim-fade-in">
      <h2 className="text-xl font-bold text-ink mb-1">
        <i className="fa-solid fa-folder-tree mr-2 brand-text"></i> Knowledge Base
      </h2>
      <p className="text-sm text-slate-500 mb-5">
        Upload briefs, transcripts, specs or notes. They are embedded and used to ground
        generation and chat answers (RAG) for this project only.
      </p>

      {/* Upload card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 mb-5">
        <label className="block mb-2">
          <span className="text-xs font-semibold text-slate-600">Context label (optional)</span>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Free text, e.g. Client brief, Kickoff call, Spec v2"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
          />
        </label>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".pdf,.docx,.txt,.md,.csv,.json,.html,.htm"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="brand-btn rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"
        >
          {uploading ? (
            <span className="inline-flex items-center gap-2"><SpinnerInline /> Processing & embedding...</span>
          ) : (
            <span><i className="fa-solid fa-cloud-arrow-up mr-2"></i>Upload document</span>
          )}
        </button>
        <p className="mt-2 text-xs text-slate-400">PDF, DOCX, TXT, MD, CSV, JSON, HTML up to 15 MB.</p>
        {error && (
          <p className="mt-2 text-xs text-red-600">
            <i className="fa-solid fa-circle-exclamation mr-1"></i>{error}
          </p>
        )}
      </div>

      {/* List */}
      {loading ? (
        <p className="text-sm text-slate-400"><SpinnerInline /> Loading documents...</p>
      ) : docs.length === 0 ? (
        <div className="text-center py-10 text-slate-400">
          <i className="fa-solid fa-inbox text-4xl mb-3"></i>
          <p className="text-sm">No documents yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <div className="h-10 w-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                <i className="fa-solid fa-file-lines"></i>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink truncate">{d.filename}</p>
                <p className="text-xs text-slate-500">
                  {d.source ? <span className="font-medium">{d.source} · </span> : null}
                  {humanSize(d.bytes)}
                  {d._count ? ` · ${d._count.chunks} chunks` : ""}
                </p>
                {d.status === "failed" && d.error && (
                  <p className="text-xs text-red-600 mt-0.5">{d.error}</p>
                )}
              </div>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                  d.status === "ready"
                    ? "bg-emerald-100 text-emerald-700"
                    : d.status === "failed"
                    ? "bg-red-100 text-red-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {d.status === "ready" ? "Ready" : d.status === "failed" ? "Failed" : "Processing"}
              </span>
              <button
                onClick={() => remove(d.id)}
                className="text-slate-400 hover:text-red-500 px-1"
                title="Delete"
              >
                <i className="fa-solid fa-trash"></i>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
