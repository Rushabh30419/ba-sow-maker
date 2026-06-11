"use client";

import { useRef } from "react";

interface Props {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  minHeight?: string;
}

function Btn({
  icon,
  label,
  onClick,
}: {
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      // Keep textarea focus/selection when clicking the toolbar.
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className="h-8 w-8 rounded-md text-sm text-slate-600 transition hover:bg-slate-100"
    >
      <i className={`fa-solid ${icon}`}></i>
    </button>
  );
}

// Markdown editor built on a native <textarea>: keyboard input always works.
// The toolbar inserts plain markdown around the current selection. The brief is
// stored as markdown, which the generator and renderer already understand.
export default function RichEditor({
  value,
  onChange,
  placeholder = "Start typing...",
  minHeight = "10rem",
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Wrap the current selection, e.g. **bold**.
  function wrap(token: string) {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    const sel = value.slice(s, e) || "text";
    const next = value.slice(0, s) + token + sel + token + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(s + token.length, s + token.length + sel.length);
    });
  }

  // Prefix each selected line, e.g. "- " or "## ".
  function prefixLines(prefix: string) {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    const lineStart = value.lastIndexOf("\n", s - 1) + 1;
    const block = value.slice(lineStart, e);
    const replaced = block
      .split("\n")
      .map((l) => (l.startsWith(prefix) ? l : prefix + l))
      .join("\n");
    const next = value.slice(0, lineStart) + replaced + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(lineStart, lineStart + replaced.length);
    });
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-white focus-within:border-[color:var(--brand-primary)]">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 px-2 py-1.5">
        <Btn icon="fa-bold" label="Bold" onClick={() => wrap("**")} />
        <Btn icon="fa-italic" label="Italic" onClick={() => wrap("*")} />
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <Btn icon="fa-heading" label="Heading" onClick={() => prefixLines("## ")} />
        <Btn icon="fa-list-ul" label="Bullet list" onClick={() => prefixLines("- ")} />
        <Btn icon="fa-list-ol" label="Numbered list" onClick={() => prefixLines("1. ")} />
        <Btn icon="fa-quote-left" label="Quote" onClick={() => prefixLines("> ")} />
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="block w-full resize-y rounded-b-lg px-3 py-2 text-sm leading-relaxed text-slate-700 outline-none"
        style={{ minHeight }}
      />
    </div>
  );
}
