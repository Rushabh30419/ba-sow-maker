"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "@/components/Markdown";
import QuestionsView from "@/components/QuestionsView";

interface Step {
  stepKey: string;
  content: string | null;
  version: number;
  provider: string | null;
  model: string | null;
}
interface Project {
  id: string;
  name: string;
  clientName: string | null;
  requirements: string | null;
  steps: Step[];
}

const STEPS = [
  { key: "questions", label: "Technical Questions", n: 1 },
  { key: "sow", label: "Statement of Work", n: 2 },
  { key: "milestones", label: "Milestones", n: 3 },
];

export default function StepPage({
  params,
}: {
  params: { id: string; step: string };
}) {
  const { id, step } = params;
  const router = useRouter();
  const idx = STEPS.findIndex((s) => s.key === step);
  const meta = STEPS[idx];

  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [updateNote, setUpdateNote] = useState("");
  const [copied, setCopied] = useState("");
  // Milestones-only: optionally fix how many milestones to produce.
  const [msMode, setMsMode] = useState<"auto" | "fixed">("auto");
  const [msNum, setMsNum] = useState(6);

  const reload = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}`);
    if (res.ok) setProject((await res.json()).project);
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const current = useMemo(
    () => project?.steps.find((s) => s.stepKey === step) || null,
    [project, step]
  );

  if (idx === -1)
    return <main className="mx-auto max-w-4xl px-5 py-12">Unknown step.</main>;

  async function generate(withUpdate: boolean) {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stepKey: step,
          updateNote: withUpdate ? updateNote : undefined,
          milestoneCount:
            step === "milestones" && msMode === "fixed" ? msNum : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setUpdateNote("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  }

  function copyRaw() {
    if (current?.content)
      navigator.clipboard.writeText(current.content).then(() => {
        setCopied("Copied");
        setTimeout(() => setCopied(""), 1500);
      });
  }

  // Optional control shown only on the milestones step.
  const milestoneOptions =
    step === "milestones" ? (
      <div className="mx-auto mb-4 max-w-md rounded-lg border border-slate-200 bg-slate-50 p-4 text-left">
        <p className="mb-2 text-sm font-medium">How many milestones?</p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="msmode"
              checked={msMode === "auto"}
              onChange={() => setMsMode("auto")}
              className="accent-[#4338ca]"
            />
            Auto (let the AI decide)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="msmode"
              checked={msMode === "fixed"}
              onChange={() => setMsMode("fixed")}
              className="accent-[#4338ca]"
            />
            Specify
          </label>
          <input
            type="number"
            min={1}
            max={20}
            value={msNum}
            disabled={msMode !== "fixed"}
            onChange={(e) =>
              setMsNum(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
            }
            className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100 disabled:text-slate-400"
          />
        </div>
        {msMode === "fixed" && (
          <p className="mt-2 text-xs text-slate-500">
            All scope will be fitted into exactly {msNum} milestone
            {msNum > 1 ? "s" : ""}, numbered in order.
          </p>
        )}
      </div>
    ) : null;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <a href={`/projects/${id}`} className="text-sm text-brand hover:underline">
        ← {project?.name || "Project"}
      </a>

      {/* Stepper */}
      <nav className="mb-6 mt-4 flex gap-2">
        {STEPS.map((s) => {
          const done = !!project?.steps.find((x) => x.stepKey === s.key)?.content;
          const active = s.key === step;
          return (
            <button
              key={s.key}
              onClick={() => router.push(`/projects/${id}/${s.key}`)}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                active
                  ? "border-brand bg-brand text-white"
                  : done
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              {s.n}. {s.label}
              {done && !active ? " ✓" : ""}
            </button>
          );
        })}
      </nav>

      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">{meta.label}</h1>
        {current && (
          <span className="text-xs text-slate-400">
            v{current.version} · {current.provider}/{current.model}
          </span>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        {!current?.content ? (
          <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center">
            <p className="mb-4 text-sm text-slate-500">Not generated yet.</p>
            {milestoneOptions}
            <button
              onClick={() => generate(false)}
              disabled={busy}
              className="rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {busy ? "Generating…" : `Generate ${meta.label}`}
            </button>
          </div>
        ) : (
          <>
            {milestoneOptions}
            <div className="mb-4 flex flex-wrap gap-2">
              <button
                onClick={copyRaw}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
              >
                Copy markdown
              </button>
              <a
                href={`/api/projects/${id}/export?step=${step}`}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
              >
                Download .docx
              </a>
              <button
                onClick={() => generate(false)}
                disabled={busy}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                {busy ? "Working…" : "Regenerate from scratch"}
              </button>
              <span className="self-center text-xs text-emerald-600">{copied}</span>
            </div>

            {step === "questions" ? (
              <QuestionsView content={current.content} />
            ) : (
              <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-5">
                <Markdown text={current.content} />
              </div>
            )}

            {/* Update / regenerate */}
            <div className="mt-6 rounded-lg border border-slate-200 p-4">
              <h3 className="mb-2 text-sm font-semibold">Got an update or change?</h3>
              <p className="mb-2 text-xs text-slate-500">
                Describe what changed. This step is regenerated as a new version,
                incorporating your update while keeping everything still valid.
              </p>
              <textarea
                className="mb-2 h-24 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                value={updateNote}
                onChange={(e) => setUpdateNote(e.target.value)}
                placeholder="e.g. Client confirmed TradingView access is invite-only, and added a 14-day trial…"
              />
              <button
                onClick={() => generate(true)}
                disabled={busy || !updateNote.trim()}
                className="rounded-md bg-ink px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "Updating…" : "Update and regenerate this step →"}
              </button>
            </div>
          </>
        )}

        {/* Navigation */}
        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            onClick={() =>
              idx === 0
                ? router.push(`/projects/${id}`)
                : router.push(`/projects/${id}/${STEPS[idx - 1].key}`)
            }
            className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            ← Back
          </button>
          {idx < STEPS.length - 1 ? (
            <button
              onClick={() => router.push(`/projects/${id}/${STEPS[idx + 1].key}`)}
              className="rounded-md bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Next step →
            </button>
          ) : (
            <a
              href={`/projects/${id}`}
              className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Finish ✓
            </a>
          )}
        </div>
      </section>
    </main>
  );
}
