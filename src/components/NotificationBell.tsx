"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

// Polling, not a socket. Everything announced here is something the user
// started and walked away from, so a minute of latency costs nothing and a
// socket would cost a connection per tab.
const POLL_MS = 60_000;

function relativeTime(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const ICONS: Record<string, string> = {
  "job.completed": "fa-circle-check text-emerald-600",
  "job.failed": "fa-triangle-exclamation text-rose-600",
  "document.failed": "fa-file-circle-exclamation text-amber-600",
};

export default function NotificationBell() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?take=15", { cache: "no-store" });
      if (!res.ok) return; // signed out or offline; the next tick tries again
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnread(data.unreadCount ?? 0);
    } catch {
      // A failed poll is not worth showing anyone.
    }
  }, []);

  useEffect(() => {
    load();
    timer.current = setInterval(load, POLL_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  async function markAllRead() {
    // Optimistic: the badge is the whole point of the click.
    setUnread(0);
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => load());
  }

  return (
    <div className="relative ml-1">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white transition hover:bg-white/15"
      >
        <i className="fa-solid fa-bell text-[13px]" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="anim-fade-in absolute right-0 z-20 mt-2 max-h-96 w-80 overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Notifications
              </span>
              {unread > 0 && (
                <button
                  onClick={markAllRead}
                  className="text-[11px] font-semibold text-violet-600 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">Nothing yet.</p>
            ) : (
              items.map((n) => {
                const inner = (
                  <>
                    <i
                      className={`fa-solid ${ICONS[n.type] ?? "fa-circle-info text-slate-400"} mt-0.5 text-sm`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {n.title}
                      </span>
                      {n.body && (
                        <span className="mt-0.5 block line-clamp-2 text-xs text-slate-500">
                          {n.body}
                        </span>
                      )}
                      <span className="mt-1 block text-[11px] text-slate-400">
                        {relativeTime(n.createdAt)}
                      </span>
                    </span>
                  </>
                );
                const className = `flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${
                  n.readAt ? "" : "bg-violet-50/40"
                }`;

                return n.link ? (
                  <a key={n.id} href={n.link} className={className} role="menuitem">
                    {inner}
                  </a>
                ) : (
                  <div key={n.id} className={className} role="menuitem">
                    {inner}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
