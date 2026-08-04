import React from "react";

type SkeletonVariant = "card" | "table" | "stat" | "text";

interface LoadingSkeletonProps {
  variant?: SkeletonVariant;
  count?: number;
}

function CardSkeleton() {
  return (
    <div className="rounded-lg border border-hair bg-surface p-5 shadow-sm">
      <div className="skeleton-bar h-5 w-2/5 mb-4" />
      <div className="skeleton-bar h-3.5 w-full mb-2" />
      <div className="skeleton-bar h-3.5 w-3/4" />
    </div>
  );
}

function TableSkeleton() {
  const rows = 5;
  return (
    <div className="w-full overflow-hidden rounded-lg border border-hair bg-surface">
      {/* Header */}
      <div className="flex gap-4 border-b border-hair px-5 py-3">
        {[40, 25, 20, 15].map((w, i) => (
          <div key={i} className={`skeleton-bar h-4`} style={{ width: `${w}%` }} />
        ))}
      </div>
      {/* Rows */}
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`flex gap-4 px-5 py-3 ${i % 2 === 0 ? "bg-paper" : ""}`}
        >
          {[35, 28, 22, 15].map((w, j) => (
            <div key={j} className={`skeleton-bar h-3.5`} style={{ width: `${w}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function StatSkeleton() {
  return (
    <div className="stat-card">
      <div className="flex items-center gap-3">
        <div className="skeleton-bar h-10 w-10 rounded-lg" />
        <div className="flex-1">
          <div className="skeleton-bar h-3 w-20 mb-2" />
          <div className="skeleton-bar h-6 w-24" />
        </div>
      </div>
    </div>
  );
}

function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="skeleton-bar h-3.5"
          style={{ width: i === lines - 1 ? "60%" : "100%" }}
        />
      ))}
    </div>
  );
}

const variantMap: Record<SkeletonVariant, React.FC<{ count?: number }>> = {
  card: ({ count }) => (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count || 3 }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  ),
  table: () => <TableSkeleton />,
  stat: ({ count }) => (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count || 4 }).map((_, i) => (
        <StatSkeleton key={i} />
      ))}
    </div>
  ),
  text: ({ count }) => <TextSkeleton lines={count || 3} />,
};

export default function LoadingSkeleton({
  variant = "text",
  count,
}: LoadingSkeletonProps) {
  const Component = variantMap[variant];
  return <Component count={count} />;
}
