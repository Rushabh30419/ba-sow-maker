"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect } from "react";

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
}

function Btn({
  editor,
  cmd,
  active,
  icon,
  label,
}: {
  editor: Editor;
  cmd: () => void;
  active: boolean;
  icon: string;
  label: string;
}) {
  return (
    <button
      type="button"
      title={label}
      onMouseDown={(e) => {
        e.preventDefault();
        cmd();
      }}
      className={`h-8 w-8 rounded-md text-sm transition ${
        active ? "bg-[color:var(--brand-primary)] text-white" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      <i className={`fa-solid ${icon}`}></i>
    </button>
  );
}

// A small WYSIWYG editor (TipTap) that emits HTML via onChange. Used for every
// long-form description field (brief, update notes, AI instructions, etc.).
export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Start typing...",
  className = "",
  minHeight = "10rem",
}: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || "",
    editorProps: {
      attributes: { class: "tiptap", style: `min-height:${minHeight}` },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  // Sync external value changes (e.g. when switching projects / loading data).
  // Never re-set content while the user is actively typing: setContent resets the
  // cursor to the start, which made the field feel like "can't write properly".
  useEffect(() => {
    if (editor && !editor.isFocused && value !== editor.getHTML()) {
      editor.commands.setContent(value || "", false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, editor]);

  if (!editor) {
    return (
      <div
        className={`rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-400 ${className}`}
        style={{ minHeight }}
      >
        Loading editor...
      </div>
    );
  }

  return (
    <div className={`rounded-lg border border-slate-300 bg-white focus-within:border-[color:var(--brand-primary)] ${className}`}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 px-2 py-1.5">
        <Btn editor={editor} label="Bold" icon="fa-bold" active={editor.isActive("bold")} cmd={() => editor.chain().focus().toggleBold().run()} />
        <Btn editor={editor} label="Italic" icon="fa-italic" active={editor.isActive("italic")} cmd={() => editor.chain().focus().toggleItalic().run()} />
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <Btn editor={editor} label="Heading" icon="fa-heading" active={editor.isActive("heading", { level: 2 })} cmd={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
        <Btn editor={editor} label="Bullet list" icon="fa-list-ul" active={editor.isActive("bulletList")} cmd={() => editor.chain().focus().toggleBulletList().run()} />
        <Btn editor={editor} label="Numbered list" icon="fa-list-ol" active={editor.isActive("orderedList")} cmd={() => editor.chain().focus().toggleOrderedList().run()} />
        <Btn editor={editor} label="Quote" icon="fa-quote-left" active={editor.isActive("blockquote")} cmd={() => editor.chain().focus().toggleBlockquote().run()} />
        <Btn editor={editor} label="Code" icon="fa-code" active={editor.isActive("codeBlock")} cmd={() => editor.chain().focus().toggleCodeBlock().run()} />
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <Btn editor={editor} label="Undo" icon="fa-rotate-left" active={false} cmd={() => editor.chain().focus().undo().run()} />
        <Btn editor={editor} label="Redo" icon="fa-rotate-right" active={false} cmd={() => editor.chain().focus().redo().run()} />
      </div>
      <div className="px-3 py-2">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
