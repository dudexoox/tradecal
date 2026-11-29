"use client";

import { useTransition } from "react";
import { toggleNotebookPin } from "@/app/notebook-actions";
import { Icon } from "./icons";

/** Pins or unpins a note. */
export function NotebookPinButton({ id, pinned }: { id: number; pinned: boolean }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => toggleNotebookPin(id))}
      aria-pressed={pinned}
      aria-label={pinned ? "Unpin note" : "Pin note"}
      title={pinned ? "Unpin" : "Pin to the top"}
      className={`shrink-0 rounded-md p-1 transition-colors ${
        pinned ? "text-brand" : "text-dim opacity-0 group-hover:opacity-100 hover:text-brand focus:opacity-100"
      }`}
    >
      <Icon name="pin" size={13} />
    </button>
  );
}
