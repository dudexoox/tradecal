"use client";

import { useActionState, useState } from "react";
import { logSanctuarySession } from "@/app/sanctuary-actions";
import type { FormState } from "@/app/actions";
import type { SanctuarySession } from "@/lib/sanctuary";
import { Icon } from "./icons";
import { SanctuaryTimer } from "./sanctuary-timer";

const MOODS = ["calm", "focused", "confident", "anxious", "frustrated", "tired"] as const;

/**
 * One session: the timer, and the short note that is saved once it is done.
 */
export function SanctuarySessionPanel({ session }: { session: SanctuarySession }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(logSanctuarySession, null);
  const [moodBefore, setMoodBefore] = useState("");
  const [moodAfter, setMoodAfter] = useState("");
  const [finished, setFinished] = useState(false);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <SanctuaryTimer
          sessionKey={session.key}
          minutes={session.minutes}
          pattern={session.pattern}
          steps={session.steps}
          onFinished={() => setFinished(true)}
        />

        <section className="card p-5">
          <h2 className="text-xs font-semibold">How this session works</h2>
          <ol className="mt-3 space-y-2">
            {session.steps.map((step, index) => (
              <li key={step} className="flex gap-2.5">
                <span className="num mt-0.5 text-[10px] font-semibold text-brand">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-xs leading-relaxed text-fg/90">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <form action={formAction} className="card p-5">
        <h2 className="text-xs font-semibold">Log the session</h2>
        <p className="-mt-1 mb-4 text-[10px] leading-relaxed text-muted">
          A line about how you felt before and after is worth more than the minutes themselves.
        </p>

        <input type="hidden" name="sessionKey" value={session.key} />
        <input type="hidden" name="minutes" value={session.minutes} />
        <input type="hidden" name="moodBefore" value={moodBefore} />
        <input type="hidden" name="moodAfter" value={moodAfter} />

        <fieldset className="mb-4">
          <legend className="label">Before</legend>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => setMoodBefore(mood)}
                aria-pressed={moodBefore === mood}
                className={`rounded-lg border px-2.5 py-1 text-[10px] capitalize transition-colors ${
                  moodBefore === mood ? "border-brand/30 bg-brand/8 text-brand" : "border-line-2 bg-white text-muted hover:border-brand/25"
                }`}
              >
                {mood}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mb-4">
          <legend className="label">After</legend>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => setMoodAfter(mood)}
                aria-pressed={moodAfter === mood}
                className={`rounded-lg border px-2.5 py-1 text-[10px] capitalize transition-colors ${
                  moodAfter === mood ? "border-brand/30 bg-brand/8 text-brand" : "border-line-2 bg-white text-muted hover:border-brand/25"
                }`}
              >
                {mood}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mb-4">
          <label className="label" htmlFor="note">
            Note
          </label>
          <textarea
            id="note"
            name="note"
            rows={3}
            maxLength={1000}
            placeholder="What shifted?"
            className="field h-auto resize-y py-2.5 text-xs leading-relaxed"
          />
        </div>

        {state?.error && (
          <p role="alert" className="mb-3 rounded-lg bg-down/8 px-3 py-2 text-[11px] text-down">
            {state.error}
          </p>
        )}
        {state?.ok && (
          <p role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-up/8 px-3 py-2 text-[11px] text-up">
            <Icon name="checkCircle" size={14} />
            Session logged.
          </p>
        )}

        <button type="submit" disabled={pending} className="btn-primary w-full">
          <Icon name="check" size={15} />
          {pending ? "Saving…" : finished ? "Save session" : "Save session"}
        </button>
      </form>
    </div>
  );
}
