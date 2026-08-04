import React from "react";

interface PageHeaderProps {
  title: string;
  ledgerIndex?: string;
  action?: React.ReactNode;
  backLink?: { label: string; href: string };
  className?: string;
}

export default function PageHeader({
  title,
  ledgerIndex,
  action,
  backLink,
  className = "",
}: PageHeaderProps) {
  return (
    <div className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6 ${className}`}>
      <div className="flex items-center gap-3">
        {backLink && (
          <a
            href={backLink.href}
            className="rounded-md p-1 text-muted transition hover:bg-paper hover:text-primary"
            aria-label={backLink.label}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </a>
        )}
        <div className="flex items-baseline gap-3">
          {ledgerIndex && (
            <span className="font-mono text-sm font-semibold tracking-wider text-[var(--brand-accent)]">
              {ledgerIndex}
            </span>
          )}
          <h1 className="font-serif text-2xl font-semibold text-primary">{title}</h1>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
