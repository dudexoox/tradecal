"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import Link from "next/link";
import type { FormState } from "@/app/actions";
import { createNotebookTemplate } from "@/app/notebook-actions";
import type { NotebookNote } from "@/db/schema";
import { Icon } from "./icons";
import { MARKDOWN_MARKS, MarkdownLite } from "./markdown-lite";

export type FolderOption = { id: number; name: string; color: string };
export type TemplateOption = { id: number; name: string; content: string };

/**
 * The note editor: a plain-text surface with a small Markdown toolbar, a
 * preview, folders and templates.
 */
export function NotebookEditor({
  action,
  note,
  folders,
  templates,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  note?: NotebookNote | null;
  folders: FolderOption[];
  templates: TemplateOption[];
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, null);
  const [templateState, templateAction, templatePending] = useActionState<FormState, FormData>(
    createNotebookTemplate,
    null,
  );
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [folderId, setFolderId] = useState(note?.folderId ? String(note.folderId) : "");
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const applyMark = (before: string, after: string, placeholder: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setContent(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const applyTemplate = (template: TemplateOption) => {
    if (content.trim() && !window.confirm("Replace the draft with this template?")) return;
    setContent(template.content);
  };

  const words = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <form action={formAction} className="card overflow-hidden">
      {note && <input type="hidden" name="id" value={note.id} />}
      <input type="hidden" name="folderId" value={folderId} />
      <input type="hidden" name="pinned" value={pinned ? "on" : ""} />

      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <span className="flex items-center gap-2.5">
          <Icon name="notebook" size={17} className="text-brand" />
          <span className="text-sm font-semibold">{note ? "Edit note" : "New note"}</span>
        </span>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={folderId}
            onChange={(event) => setFolderId(event.target.value)}
            aria-label="Folder"
            className="field h-8 w-auto py-0 text-[11px]"
          >
            <option value="">No folder</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setPinned((current) => !current)}
            aria-pressed={pinned}
            title={pinned ? "Unpin" : "Pin to the top"}
            className={`icon-button h-8 w-8 ${pinned ? "text-brand" : ""}`}
          >
            <Icon name="pin" size={15} />
          </button>
          <button
            type="button"
            onClick={() => setPreview((current) => !current)}
            aria-pressed={preview}
            className={`btn-ghost h-8 px-3 text-[11px] ${preview ? "text-brand" : ""}`}
          >
            <Icon name="eye" size={13} />
            {preview ? "Write" : "Preview"}
          </button>
        </div>
      </div>

      <div className="p-5">
        <label className="sr-only" htmlFor="noteTitle">
          Title
        </label>
        <input
          id="noteTitle"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          placeholder="Title"
          className="w-full border-0 bg-transparent text-[17px] font-semibold tracking-[-0.4px] outline-none placeholder:text-dim"
        />

        {/* toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-1 border-y border-line py-2">
          {MARKDOWN_MARKS.map((mark) => (
            <button
              key={mark.key}
              type="button"
              onClick={() => applyMark(mark.before, mark.after, mark.placeholder)}
              title={mark.label}
              aria-label={mark.label}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-brand"
            >
              <Icon name={mark.icon} size={13} />
            </button>
          ))}

          {templates.length > 0 && (
            <select
              defaultValue=""
              onChange={(event) => {
                const template = templates.find((entry) => String(entry.id) === event.target.value);
                if (template) applyTemplate(template);
                event.target.value = "";
              }}
              aria-label="Insert a template"
              className="ml-auto h-7 rounded-md border border-line bg-white px-2 text-[10px] text-muted outline-none focus:border-brand"
            >
              <option value="">Templates…</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {preview ? (
          <div className="min-h-[280px] py-4">
            <MarkdownLite text={content} />
          </div>
        ) : (
          <>
            <label className="sr-only" htmlFor="noteContent">
              Note
            </label>
            <textarea
              id="noteContent"
              name="content"
              ref={textareaRef}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={14}
              maxLength={50_000}
              placeholder={"Write it down.\n\n## A heading\n- A bullet\n**bold** and *italic* work too."}
              className="mt-3 min-h-[280px] w-full resize-y border-0 bg-white text-[13px] leading-[1.9] text-fg outline-none placeholder:text-dim"
            />
          </>
        )}
        {/* The preview hides the textarea, so the content is carried in a hidden field. */}
        {preview && <input type="hidden" name="content" value={content} />}

        {state?.error && (
          <p role="alert" className="mt-3 rounded-lg bg-down/8 px-3 py-2 text-[11px] text-down">
            {state.error}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-panel-2/30 px-5 py-4">
        <span className="text-[10px] text-muted">
          {words} {words === 1 ? "word" : "words"}
          {content.length > 0 ? ` · ${content.length} characters` : ""}
        </span>
        <div className="flex items-center gap-2">
          {note && (
            <button
              type="button"
              onClick={() => setSavingTemplate((current) => !current)}
              className="btn-ghost mr-auto h-9 text-[11px]"
            >
              <Icon name="bookmark" size={13} />
              Save as template
            </button>
          )}
          <Link href={cancelHref} className="btn-ghost h-9">
            Cancel
          </Link>
          <button type="submit" disabled={pending} className="btn-primary h-9">
            <Icon name="check" size={14} />
            {pending ? "Saving…" : note ? "Save note" : "Create note"}
          </button>
        </div>
      </div>

      {savingTemplate && (
        <div className="border-t border-line px-5 py-4">
          {/*
            The panel sits inside the note's own form, so it dispatches the
            template action directly instead of nesting a second <form>.
          */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              maxLength={60}
              placeholder="Template name"
              aria-label="Template name"
              className="field h-9 flex-1 text-[12px]"
            />
            <button
              type="button"
              disabled={templatePending || !templateName.trim() || templateState?.ok === true}
              onClick={() => {
                const fd = new FormData();
                fd.set("name", templateName);
                fd.set("content", content);
                startTransition(() => templateAction(fd));
              }}
              className="btn-ghost h-9 text-[11px]"
            >
              {templatePending ? "Saving…" : "Save template"}
            </button>
            <button
              type="button"
              onClick={() => setSavingTemplate(false)}
              className="btn-ghost h-9 text-[11px]"
            >
              Cancel
            </button>
          </div>
          {templateState?.error && (
            <p role="alert" className="mt-2 text-[10px] text-down">
              {templateState.error}
            </p>
          )}
          {templateState?.ok && (
            <p role="status" className="mt-2 text-[10px] text-up">
              Template saved. It is in the toolbar now.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
