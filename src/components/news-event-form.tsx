"use client";

import { useActionState } from "react";
import { addNewsEvent } from "@/app/news-actions";
import type { FormState } from "@/app/actions";
import { Icon } from "./icons";

/** Adds an event the trader wants on the calendar. */
export function NewsEventForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(addNewsEvent, null);

  return (
    <form action={formAction} className="card p-5">
      <h2 className="mb-3 text-xs font-semibold">Add an event</h2>
      <p className="-mt-1 mb-3 text-[10px] leading-relaxed text-muted">
        Put the releases you actually trade on the calendar, with the time your broker uses.
      </p>

      <div className="space-y-3">
        <div>
          <label className="label" htmlFor="title">
            Event
          </label>
          <input id="title" name="title" required maxLength={120} placeholder="FOMC Rate Decision" className="field" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="currency">
              Currency
            </label>
            <input id="currency" name="currency" maxLength={6} defaultValue="USD" placeholder="USD" className="field uppercase" />
          </div>
          <div>
            <label className="label" htmlFor="impact">
              Impact
            </label>
            <select id="impact" name="impact" defaultValue="high" className="field">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="eventAt">
            When <span className="text-[10px] text-dim">(UTC)</span>
          </label>
          <input id="eventAt" name="eventAt" type="datetime-local" required className="field" />
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
            Use the release time your broker shows — release times are the same everywhere, so this is UTC.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="note">
            Note
          </label>
          <input id="note" name="note" maxLength={300} placeholder="Optional — what you expect from it" className="field" />
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="mt-3 rounded-lg bg-down/8 px-3 py-2 text-[11px] text-down">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="mt-3 flex items-center gap-2 rounded-lg bg-up/8 px-3 py-2 text-[11px] text-up">
          <Icon name="checkCircle" size={14} />
          Event added.
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary mt-4 h-9 w-full">
        <Icon name="plus" size={14} />
        {pending ? "Adding…" : "Add to calendar"}
      </button>
    </form>
  );
}
