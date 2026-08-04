"use client";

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

  return (
    <aside className="w-56 shrink-0 bg-[var(--brand-primary)] text-white flex flex-col min-h-[calc(100vh-57px)]">
      {/* Header */}
      <div className="px-5 py-5 border-b border-white/10">
        <Link
          href="/admin"
          className="flex items-center gap-2.5 font-serif text-lg font-semibold tracking-tight"
        >
          <i className="fa-solid fa-shield-halved text-[var(--brand-accent)]"></i>
          <span>Admin</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-0.5" aria-label="Admin navigation">
        {NAV.map((n, i) => {
          const isActive =
            pathname === n.href ||
            (n.href !== "/admin" && pathname.startsWith(n.href));
          const ledgerNum = String(i + 1).padStart(2, "0");

          return (
            <Link
              key={n.href}
              href={n.href}
              className={`group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition
                ${
                  isActive
                    ? "bg-white/10 text-white border-l-2 border-[var(--brand-accent)]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              aria-current={isActive ? "page" : undefined}
            >
              {/* Ledger index numeral */}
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
          href="/projects"
          className="flex items-center gap-2 text-xs text-slate-400 transition hover:text-[var(--brand-accent)]"
        >
          <i className="fa-solid fa-arrow-left"></i>
          Back to app
        </Link>
      </div>
    </aside>
  );
}
