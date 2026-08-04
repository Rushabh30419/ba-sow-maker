"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "fa-chart-line" },
  { href: "/admin/users", label: "Users", icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts", label: "Prompts", icon: "fa-robot" },
  { href: "/admin/pricing", label: "Pricing", icon: "fa-dollar-sign" },
  { href: "/admin/providers", label: "Providers", icon: "fa-microchip" },
  { href: "/admin/usage", label: "Usage Log", icon: "fa-table" },
  { href: "/admin/settings", label: "Settings", icon: "fa-gear" },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile toggle button — visible below md */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-[57px] left-4 z-40 rounded-lg bg-[var(--brand-primary)] p-2.5 text-white shadow-lg"
        aria-label="Open admin navigation"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
        </svg>
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          w-56 shrink-0 bg-[var(--brand-primary)] text-white flex flex-col min-h-[calc(100vh-57px)]
          fixed md:static inset-y-0 left-0 z-50 transform transition-transform duration-200 ease-in-out
          ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
        aria-label="Admin navigation"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <Link
            href="/admin"
            className="flex items-center gap-2.5 font-serif text-lg font-semibold tracking-tight"
            onClick={() => setMobileOpen(false)}
          >
            <i className="fa-solid fa-shield-halved text-[var(--brand-accent)]"></i>
            <span>Admin</span>
          </Link>
          {/* Mobile close button */}
          <button
            onClick={() => setMobileOpen(false)}
            className="md:hidden rounded-md p-1 text-white/70 hover:text-white"
            aria-label="Close navigation"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV.map((n, i) => {
            const isActive =
              pathname === n.href ||
              (n.href !== "/admin" && pathname.startsWith(n.href));
            const ledgerNum = String(i + 1).padStart(2, "0");

            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition min-h-[44px]
                  ${
                    isActive
                      ? "bg-white/10 text-white border-l-2 border-[var(--brand-accent)]"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                aria-current={isActive ? "page" : undefined}
              >
                <span
                  className={`font-mono text-[11px] w-5 text-center shrink-0 ${
                    isActive ? "text-[var(--brand-accent)] font-semibold" : "text-slate-500 group-hover:text-slate-400"
                  }`}
                >
                  {ledgerNum}
                </span>
                <i className={`fa-solid ${n.icon} w-4 text-center shrink-0 ${isActive ? "text-[var(--brand-accent)]/80" : "text-slate-500 group-hover:text-slate-400"}`}></i>
                <span>{n.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-white/10">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-xs text-slate-400 transition hover:text-[var(--brand-accent)] min-h-[44px]"
          >
            <i className="fa-solid fa-arrow-left"></i>
            Back to app
          </Link>
        </div>
      </aside>
    </>
  );
}
