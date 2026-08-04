import React from "react";

interface EmptyStateProps {
  icon?: React.ReactNode;
  headline: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({
  icon,
  headline,
  body,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      {icon && (
        <div className="mb-4 text-muted">{icon}</div>
      )}
      <h3 className="font-serif text-xl font-semibold text-primary mb-2">
        {headline}
      </h3>
      {body && (
        <p className="text-sm text-muted max-w-sm mb-6">{body}</p>
      )}
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="rounded-lg bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-medium text-white transition hover:brightness-105 focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
