"use client";

import { useEffect, useState } from "react";

interface Totals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

interface Breakdown extends Totals {
  key: string;
  label: string;
}

interface Report {
  tenantId: string;
  from: string;
  to: string;
  totals: Totals;
  byDay: (Totals & { date: string })[];
  byModel: Breakdown[];
  byKind: Breakdown[];
  byProject: Breakdown[];
}

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

function money(n: number): string {
  // Provider costs are frequently fractions of a cent, and rounding them to two
  // decimals shows every row as $0.00.
  if (n === 0) return "$0";
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function BreakdownTable({ title, rows }: { title: string; rows: Breakdown[] }) {
  const max = Math.max(...rows.map((r) => r.costUsd), 0);

  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-bold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing in this range.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th className="pb-2 font-semibold">Name</th>
                <th className="pb-2 text-right font-semibold">Calls</th>
                <th className="pb-2 text-right font-semibold">Tokens</th>
                <th className="pb-2 text-right font-semibold">Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key || r.label} className="border-t border-slate-100">
                  <td className="max-w-[240px] truncate py-2 font-medium text-slate-800">
                    <span className="relative block">
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 -z-10 rounded bg-violet-100"
                        style={{ width: max > 0 ? `${(r.costUsd / max) * 100}%` : 0 }}
                      />
                      {r.label}
                    </span>
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-600">{r.calls}</td>
                  <td className="py-2 text-right tabular-nums text-slate-600">
                    {compact(r.inputTokens + r.outputTokens)}
                  </td>
                  <td className="py-2 text-right tabular-nums font-semibold text-slate-900">
                    {money(r.costUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function AnalyticsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/analytics/usage?from=${encodeURIComponent(isoDaysAgo(days))}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          // 403 is the expected answer for a contributor, not a fault.
          setError(data.error || "Could not load usage.");
          setReport(null);
        } else {
          setReport(data);
        }
      })
      .catch(() => !cancelled && setError("Could not load usage."))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [days]);

  const peak = Math.max(...(report?.byDay.map((d) => d.costUsd) ?? [0]), 0);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Usage and cost</h1>
          <p className="text-sm text-slate-500">
            Provider spend for this workspace, by day, model, call type and project.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full border border-slate-200 p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setDays(r.days)}
                aria-pressed={days === r.days}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  days === r.days ? "bg-violet-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <a
            href={`/api/analytics/usage?format=csv&from=${encodeURIComponent(isoDaysAgo(days))}`}
            className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <i className="fa-solid fa-download mr-1.5 text-[11px]" />
            CSV
          </a>
        </div>
      </header>

      {loading && <p className="text-sm text-slate-500">Loading...</p>}

      {error && !loading && (
        <div className="card p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">{error}</p>
          <p className="mt-1 text-sm text-slate-500">
            Seeing cost figures needs the usage.read capability, which owners,
            admins and managers have.
          </p>
        </div>
      )}

      {report && !loading && !error && (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Cost", value: money(report.totals.costUsd) },
              { label: "Calls", value: String(report.totals.calls) },
              { label: "Input tokens", value: compact(report.totals.inputTokens) },
              { label: "Output tokens", value: compact(report.totals.outputTokens) },
            ].map((t) => (
              <div key={t.label} className="card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t.label}
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{t.value}</p>
              </div>
            ))}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Daily cost</h2>
            {report.byDay.length === 0 ? (
              <p className="text-sm text-slate-500">No usage in this range.</p>
            ) : (
              <div className="flex h-32 items-end gap-1 overflow-x-auto">
                {report.byDay.map((d) => (
                  <div
                    key={d.date}
                    title={`${d.date}: ${money(d.costUsd)} over ${d.calls} calls`}
                    className="min-w-[6px] flex-1 rounded-t bg-violet-500/80"
                    style={{ height: peak > 0 ? `${Math.max((d.costUsd / peak) * 100, 2)}%` : "2%" }}
                  />
                ))}
              </div>
            )}
          </section>

          <BreakdownTable title="By model" rows={report.byModel} />
          <BreakdownTable title="By project" rows={report.byProject} />
          <BreakdownTable title="By call type" rows={report.byKind} />
        </div>
      )}
    </main>
  );
}
