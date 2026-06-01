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

  useEffect(() => {
    loadContexts();
  }, [loadContexts]);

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
    // Optimistic user bubble.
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
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  return (
    <div className="flex h-[calc(100vh-9.5rem)] gap-4 anim-fade-in">
      {/* Contexts rail */}
      <div className="w-64 shrink-0 rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            <i className="fa-solid fa-layer-group mr-1.5"></i> Contexts
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {contexts.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6 px-2">
              No contexts yet. Create one below (e.g. a thread, a client, anything you like).
            </p>
          )}
          {contexts.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-2 rounded-lg px-3 py-2 cursor-pointer transition ${
                activeCtx === c.id ? "bg-violet-50 border border-violet-200" : "hover:bg-slate-50 border border-transparent"
              }`}
              onClick={() => setActiveCtx(c.id)}
            >
              <i className="fa-solid fa-comments text-slate-400 text-xs"></i>
              <span className="flex-1 text-sm font-medium text-slate-700 truncate">{c.name}</span>
              <span className="text-[10px] text-slate-400">{c._count?.messages ?? 0}</span>
              <button
                onClick={(e) => { e.stopPropagation(); renameContext(c); }}
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-violet-600 text-xs"
                title="Rename"
              >
                <i className="fa-solid fa-pen"></i>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); deleteContext(c); }}
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 text-xs"
                title="Delete"
              >
                <i className="fa-solid fa-trash"></i>
              </button>
            </div>
          ))}
        </div>
        <div className="p-2 border-t border-slate-100 flex gap-1.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createContext()}
            placeholder="New context name"
            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-violet-500 focus:outline-none"
          />
          <button
            onClick={createContext}
            disabled={creating || !newName.trim()}
            className="brand-btn rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
          >
            {creating ? <SpinnerInline /> : <i className="fa-solid fa-plus"></i>}
          </button>
        </div>
      </div>

      {/* Conversation */}
      <div className="flex-1 rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden">
        {!activeCtx ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <i className="fa-solid fa-comments text-5xl text-slate-200 mb-4"></i>
            <p className="text-slate-600 font-semibold">Select or create a context to start chatting</p>
            <p className="text-sm text-slate-400 mt-1">
              The assistant answers using your project brief and any documents you upload.
            </p>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <p className="text-center text-sm text-slate-400 py-8">
                  Ask anything about this project. Upload documents to ground the answers.
                </p>
              )}
              {messages.map((m) => {
                const cites = parseCitations(m.citations);
                const isUser = m.role === "user";
                return (
                  <div key={m.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
                      isUser ? "chat-bubble-user text-white" : "bg-slate-100 text-slate-800"
                    }`}>
                      {isUser ? (
                        <p className="whitespace-pre-wrap text-sm">{m.content}</p>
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
                  </div>
                );
              })}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-slate-100 px-4 py-3">
                    <SpinnerInline /> <span className="text-sm text-slate-500 ml-1">Thinking...</span>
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

            <div className="border-t border-slate-100 p-3">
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
                  title="Upload a document to this context"
                  className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
                >
                  {uploading ? <SpinnerInline /> : <i className="fa-solid fa-paperclip"></i>}
                </button>
                <textarea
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
                  className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-violet-500 focus:outline-none max-h-32"
                />
                <button
                  onClick={send}
                  disabled={sending || !input.trim()}
                  className="brand-btn h-10 rounded-lg px-4 text-sm font-bold disabled:opacity-50"
                >
                  <i className="fa-solid fa-paper-plane"></i>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
