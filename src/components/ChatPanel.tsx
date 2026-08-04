"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SpinnerInline } from "@/components/LoadingSpinner";
import Markdown from "@/components/Markdown";

interface Ctx {
  id: string;
  name: string;
  createdAt: string;
  _count?: { messages: number; documents: number };
}
interface Msg {
  id: string;
  role: string;
  content: string;
  citations: string | null;
  createdAt: string;
}
interface Citation {
  documentId: string;
  filename: string;
  snippet: string;
}

function useAutoGrow<T extends HTMLTextAreaElement>(dep: string) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [dep]);
  return ref;
}

export default function ChatPanel({ projectId }: { projectId: string }) {
  const [contexts, setContexts] = useState<Ctx[]>([]);
  const [activeCtx, setActiveCtx] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useAutoGrow<HTMLTextAreaElement>(input);

  const loadContexts = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/contexts`);
    if (!res.ok) return;
    const d = await res.json();
    setContexts(d.contexts || []);
    setActiveCtx((cur) => cur || d.contexts?.[0]?.id || null);
  }, [projectId]);

  const loadMessages = useCallback(async (ctxId: string) => {
    const res = await fetch(`/api/projects/${projectId}/contexts/${ctxId}/messages`);
    if (!res.ok) return;
    const d = await res.json();
    setMessages(d.messages || []);
  }, [projectId]);

  useEffect(() => { loadContexts(); }, [loadContexts]);
  useEffect(() => {
    if (activeCtx) loadMessages(activeCtx);
    else setMessages([]);
  }, [activeCtx, loadMessages]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function createContext() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    const res = await fetch(`/api/projects/${projectId}/contexts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setCreating(false);
    if (res.ok) {
      const d = await res.json();
      setNewName("");
      await loadContexts();
      setActiveCtx(d.context.id);
    }
  }

  async function renameContext(ctx: Ctx) {
    const name = window.prompt("Rename context", ctx.name);
    if (!name?.trim()) return;
    await fetch(`/api/projects/${projectId}/contexts/${ctx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    loadContexts();
  }

  async function deleteContext(ctx: Ctx) {
    if (!window.confirm(`Delete context "${ctx.name}" and its messages?`)) return;
    await fetch(`/api/projects/${projectId}/contexts/${ctx.id}`, { method: "DELETE" });
    if (activeCtx === ctx.id) setActiveCtx(null);
    loadContexts();
  }

  async function send() {
    const content = input.trim();
    if (!content || !activeCtx) return;
    setError("");
    setInput("");
    setSending(true);
    setMessages((m) => [
      ...m,
      { id: `tmp-${Date.now()}`, role: "user", content, citations: null, createdAt: new Date().toISOString() },
    ]);
    try {
      const res = await fetch(`/api/projects/${projectId}/contexts/${activeCtx}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Chat failed");
      await loadMessages(activeCtx);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setSending(false);
    }
  }

  async function uploadToContext(file: File) {
    if (!activeCtx) return;
    setUploading(true);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("contextId", activeCtx);
    fd.append("source", "Chat upload");
    const res = await fetch(`/api/projects/${projectId}/documents`, { method: "POST", body: fd });
    setUploading(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Upload failed");
    } else {
      loadContexts();
    }
  }

  function parseCitations(raw: string | null): Citation[] {
    if (!raw) return [];
    try { return JSON.parse(raw); } catch { return []; }
  }

  return (
    <div className="flex h-[calc(100vh-9.5rem)] gap-4 anim-fade-in">
      {/* Thread list */}
      <div className="w-64 shrink-0 rounded-2xl border border-slate-200 bg-white flex flex-col overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
            <i className="fa-solid fa-comments text-violet-500"></i> Threads
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1 scroll-slim">
          {contexts.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6 px-2">
              No threads yet. Create one below (e.g. a topic, a client, anything you like).
            </p>
          )}
          {contexts.map((c) => {
            const active = activeCtx === c.id;
            const count = c._count?.messages ?? 0;
            return (
              <div
                key={c.id}
                className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 cursor-pointer transition border ${
                  active
                    ? "bg-violet-50 border-violet-200 text-violet-700"
                    : "hover:bg-slate-50 border border-transparent text-slate-700"
                }`}
                onClick={() => setActiveCtx(c.id)}
              >
                <div className={`h-7 w-7 rounded-lg flex items-center justify-center text-xs ${
                  active ? "bg-violet-200 text-violet-700" : "bg-slate-100 text-slate-500"
                }`}>
                  <i className="fa-solid fa-message"></i>
                </div>
                <span className="flex-1 text-sm font-medium truncate">{c.name}</span>
                <span className={`badge ${count > 0 ? "badge-violet" : "badge-slate"}`}>{count}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); renameContext(c); }}
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-violet-600 text-xs px-1"
                  title="Rename"
                >
                  <i className="fa-solid fa-pen"></i>
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteContext(c); }}
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 text-xs px-1"
                  title="Delete"
                >
                  <i className="fa-solid fa-trash"></i>
                </button>
              </div>
            );
          })}
        </div>
        <div className="p-2 border-t border-slate-100 flex gap-1.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createContext()}
            placeholder="New thread name"
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:bg-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100 transition"
          />
          <button
            onClick={createContext}
            disabled={creating || !newName.trim()}
            className="brand-btn rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
            title="Create thread"
          >
            {creating ? <SpinnerInline /> : <i className="fa-solid fa-plus"></i>}
          </button>
        </div>
      </div>

      {/* Conversation */}
      <div className="flex-1 rounded-2xl border border-slate-200 bg-white flex flex-col overflow-hidden shadow-sm">
        {!activeCtx ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300 text-3xl mb-4">
              <i className="fa-solid fa-comments"></i>
            </div>
            <p className="text-slate-700 font-semibold">Select or create a thread to start chatting</p>
            <p className="text-sm text-slate-500 mt-1 max-w-md">
              The assistant answers using your project brief and any documents you upload.
            </p>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 scroll-slim scroll-brand">
              {messages.length === 0 && (
                <div className="text-center py-10">
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center text-xl mb-3">
                    <i className="fa-solid fa-wand-magic-sparkles"></i>
                  </div>
                  <p className="text-sm font-semibold text-slate-700">Ask anything about this project</p>
                  <p className="text-xs text-slate-500 mt-1">Upload documents to ground the answers.</p>
                </div>
              )}
              {messages.map((m) => {
                const cites = parseCitations(m.citations);
                const isUser = m.role === "user";
                return (
                  <div key={m.id} className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}>
                    {!isUser && (
                      <div className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs shadow shrink-0 brand-bg">
                        <i className="fa-solid fa-robot"></i>
                      </div>
                    )}
                    <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 ${
                      isUser ? "chat-bubble-user text-white" : "bg-slate-100 text-slate-800"
                    }`}>
                      {isUser ? (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</p>
                      ) : (
                        <Markdown text={m.content} />
                      )}
                      {cites.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-200/60 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Sources</p>
                          {cites.map((c, i) => (
                            <p key={i} className="text-[11px] text-slate-500">
                              <i className="fa-solid fa-file-lines mr-1"></i>
                              {c.filename}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                    {isUser && (
                      <div className="h-8 w-8 rounded-full bg-slate-300 flex items-center justify-center text-white text-xs font-bold shrink-0">
                        U
                      </div>
                    )}
                  </div>
                );
              })}
              {sending && (
                <div className="flex gap-2.5 justify-start">
                  <div className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs shadow shrink-0 brand-bg">
                    <i className="fa-solid fa-robot"></i>
                  </div>
                  <div className="rounded-2xl bg-slate-100 px-4 py-3 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-400 anim-typing-dot"></span>
                    <span className="h-2 w-2 rounded-full bg-slate-400 anim-typing-dot"></span>
                    <span className="h-2 w-2 rounded-full bg-slate-400 anim-typing-dot"></span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {error && (
              <div className="mx-5 mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <i className="fa-solid fa-circle-exclamation mr-1"></i>{error}
              </div>
            )}

            <div className="border-t border-slate-100 p-3 bg-slate-50/40">
              <div className="flex items-end gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadToContext(f);
                    e.target.value = "";
                  }}
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  title="Upload a document to this thread"
                  className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-50 transition flex items-center justify-center"
                >
                  {uploading ? <SpinnerInline /> : <i className="fa-solid fa-paperclip"></i>}
                </button>
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  placeholder="Type a message... (Enter to send, Shift+Enter for newline)"
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100 leading-relaxed max-h-40"
                />
                <button
                  onClick={send}
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="brand-btn h-10 rounded-xl px-4 text-sm font-bold disabled:opacity-50"
                >
                  <i className="fa-solid fa-paper-plane" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
