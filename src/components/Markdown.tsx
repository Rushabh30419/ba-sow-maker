"use client";

import React from "react";

// Minimal, dependency-free Markdown renderer. Supports the subset our
// deliverables use: headings, bullet/numbered lists, tables, hr, bold,
// italic, inline code and paragraphs. Good enough for clean display;
// the raw Markdown is always available for copy/export.

function inline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Order matters: code first so ** inside code is left alone. The underscore
  // italic only fires at word boundaries (GFM intraword rule) so snake_case
  // identifiers like user_profiles / telegram_access_status stay literal.
  const regex =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|((?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9]))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("`")) {
      nodes.push(<code key={i++}>{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith("**")) {
      nodes.push(<strong key={i++}>{tok.slice(2, -2)}</strong>);
    } else {
      nodes.push(<em key={i++}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderTable(rows: string[], key: number): React.ReactNode {
  const cells = rows.map((r) =>
    r
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((c) => c.trim())
  );
  const isDivider = (r: string[]) => r.every((c) => /^:?-{2,}:?$/.test(c));
  const header = cells[0];
  const bodyStart = cells[1] && isDivider(cells[1]) ? 2 : 1;
  return (
    <table key={key}>
      {bodyStart === 2 && (
        <thead>
          <tr>
            {header.map((c, i) => (
              <th key={i}>{inline(c)}</th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {cells.slice(bodyStart).map((r, ri) => (
          <tr key={ri}>
            {r.map((c, ci) => (
              <td key={ci}>{inline(c)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Markdown({ text }: { text: string }) {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    // blank
    if (!line.trim()) {
      i++;
      continue;
    }

    // fenced code block (``` or ```lang) — render verbatim, no inline parsing
    if (/^\s*```/.test(line)) {
      i++; // skip opening fence
      const code: string[] = [];
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      blocks.push(
        <pre key={key++}>
          <code>{code.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={key++} />);
      i++;
      continue;
    }

    // headings
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const content = inline(h[2]);
      const Tag = `h${Math.min(level, 4)}` as keyof JSX.IntrinsicElements;
      blocks.push(<Tag key={key++}>{content}</Tag>);
      i++;
      continue;
    }

    // table
    if (line.includes("|") && line.trim().startsWith("|")) {
      const tbl: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tbl.push(lines[i]);
        i++;
      }
      blocks.push(renderTable(tbl, key++));
      continue;
    }

    // unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(
          <li key={items.length}>
            {inline(lines[i].replace(/^\s*[-*+]\s+/, ""))}
          </li>
        );
        i++;
      }
      blocks.push(<ul key={key++}>{items}</ul>);
      continue;
    }

    // ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(
          <li key={items.length}>
            {inline(lines[i].replace(/^\s*\d+[.)]\s+/, ""))}
          </li>
        );
        i++;
      }
      blocks.push(<ol key={key++}>{items}</ol>);
      continue;
    }

    // paragraph (collect consecutive non-blank, non-special lines)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6})\s/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith("|")
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(<p key={key++}>{inline(para.join(" "))}</p>);
  }

  return <div className="prose-doc">{blocks}</div>;
}
