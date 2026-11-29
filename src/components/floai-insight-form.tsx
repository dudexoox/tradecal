"use client";

import { useActionState, useState } from "react";
import { saveFloaiInsight } from "@/app/floai-actions";
import type { FormState } from "@/app/actions";
import { Icon } from "./icons";

/** Saves one piece of coaching to the page so it stays visible. */
export function FloaiInsightForm({
  kind,
  title,
  body,
  severity,
  accountId,
}: {
  kind: string;
  title: string;
  body: string;
  severity: string;
  accountId: number | null;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveFloaiInsight, null);
  const [saved, setSaved] = useState(false);

  return (
    <form action={formAction} className="mt-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="body" value={body} />
      <input type="hidden" name="severity" value={severity} />
      {accountId !== null && <input type="hidden" name="accountId" value={accountId} />}

      {state?.ok ? (
        <span className="inline-flex items-center gap-1.5 text-[10px] text-up">
          <Icon name="checkCircle" size={12} />
          Saved
        </span>
      ) : (
        <button
          type="submit"
          disabled={pending}
          onClick={() => setSaved(true)}
          className="inline-flex items-center gap-1.5 text-[10px] text-muted transition-colors hover:text-brand"
        >
          <Icon name="bookmark" size={12} />
          {saved && pending ? "Saving…" : "Save this"}
        </button>
      )}
    </form>
  );
}
