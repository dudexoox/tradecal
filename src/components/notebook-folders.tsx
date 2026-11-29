"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createNotebookFolder, deleteNotebookFolder } from "@/app/notebook-actions";
import type { FormState } from "@/app/actions";
import { Icon } from "./icons";

export type FolderRow = {
  id: number;
  name: string;
  color: string;
  count: number;
};

const COLORS = ["#0781fe", "#199b78", "#e16a76", "#e0a72b", "#7a5af5", "#2699b9"];

/** The folder sidebar of the notebook: the folders, and a way to add one. */
export function NotebookFolders({
  folders,
  activeFolderId,
  totalCount,
  pinnedCount,
}: {
  folders: FolderRow[];
  activeFolderId: number | null;
  totalCount: number;
  pinnedCount: number;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createNotebookFolder, null);
  const [adding, setAdding] = useState(false);
  const [color, setColor] = useState(COLORS[0]);

  return (
    <div className="space-y-4">
      <nav className="space-y-0.5" aria-label="Notebook folders">
        <Link
          href="/journal?view=notes"
          className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs transition-colors ${
            activeFolderId === null ? "bg-brand/7 font-medium text-brand" : "text-muted hover:bg-white"
          }`}
        >
          <Icon name="notebook" size={15} />
          All notes
          <span className="num ml-auto text-[10px] opacity-65">{totalCount}</span>
        </Link>
        <Link
          href="/journal?view=notes&folder=pinned"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs text-muted transition-colors hover:bg-white"
        >
          <Icon name="pin" size={15} />
          Pinned
          <span className="num ml-auto text-[10px] opacity-65">{pinnedCount}</span>
        </Link>

        {folders.map((folder) => (
          <div key={folder.id} className="group flex items-center gap-1">
            <Link
              href={`/journal?view=notes&folder=${folder.id}`}
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs transition-colors ${
                activeFolderId === folder.id
                  ? "bg-brand/7 font-medium text-brand"
                  : "text-muted hover:bg-white"
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: folder.color }}
              />
              <span className="truncate">{folder.name}</span>
              <span className="num ml-auto text-[10px] opacity-65">{folder.count}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`Delete the folder “${folder.name}”? The notes inside are kept.`)) return;
                void deleteNotebookFolder(folder.id);
              }}
              aria-label={`Delete ${folder.name}`}
              className="shrink-0 px-1.5 text-dim opacity-0 transition-opacity hover:text-down group-hover:opacity-100 focus:opacity-100"
            >
              <Icon name="trash" size={12} />
            </button>
          </div>
        ))}
      </nav>

      {adding ? (
        <form action={formAction} className="rounded-xl border border-line bg-panel-2/50 p-3">
          <label className="sr-only" htmlFor="folderName">
            Folder name
          </label>
          <input
            id="folderName"
            name="name"
            required
            maxLength={60}
            autoFocus
            placeholder="Folder name"
            className="field h-8 text-[11px]"
          />
          <input type="hidden" name="color" value={color} />
          <div className="mt-2 flex items-center gap-1.5">
            {COLORS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setColor(option)}
                aria-label={`Colour ${option}`}
                aria-pressed={color === option}
                className={`h-4 w-4 rounded-full transition-transform ${
                  color === option ? "scale-110 ring-2 ring-offset-1" : ""
                }`}
                style={{ backgroundColor: option }}
              />
            ))}
          </div>
          {state?.error && (
            <p role="alert" className="mt-2 text-[10px] text-down">
              {state.error}
            </p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="btn-ghost h-8 px-3 text-[11px]"
            >
              Cancel
            </button>
            <button type="submit" disabled={pending} className="btn-primary h-8 px-3 text-[11px]">
              {pending ? "Adding…" : "Add folder"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex w-full items-center gap-2 rounded-lg border border-dashed border-line-2 px-3 py-2.5 text-[11px] text-muted transition-colors hover:border-brand/40 hover:text-brand"
        >
          <Icon name="plus" size={13} />
          New folder
        </button>
      )}
    </div>
  );
}
