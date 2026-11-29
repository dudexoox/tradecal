"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { Strategy } from "@/db/schema";
import type { FormState } from "@/app/actions";
import { CriteriaBuilder } from "./criteria-builder";
import { Icon } from "./icons";

/**
 * The trade-plan editor. The playbook keeps the long-form description of a
 * strategy; this form keeps the parts a trader works from every morning:
 * the process, the entry checklist, the management rules and the exit.
 */
export function EdgePlanForm({
  action,
  plan,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  plan: Strategy;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="id" value={plan.id} />

      <section className="card p-6">
        <h3 className="mb-4 text-sm font-semibold">The plan at a glance</h3>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">
              Plan name <span className="text-brand">*</span>
            </label>
            <input id="name" name="name" required maxLength={80} defaultValue={plan.name} className="field" />
          </div>
          <div>
            <label className="label" htmlFor="timeframe">Timeframe</label>
            <input id="timeframe" name="timeframe" maxLength={20} defaultValue={plan.timeframe ?? ""} placeholder="H1" className="field" />
          </div>
          <div>
            <label className="label" htmlFor="session">Session</label>
            <input id="session" name="session" maxLength={40} defaultValue={plan.session ?? ""} placeholder="London" className="field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="risk">Risk rule</label>
            <input id="risk" name="risk" maxLength={120} defaultValue={plan.risk ?? ""} placeholder="Fixed 1% per trade, two attempts a week maximum." className="field" />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h3 className="mb-4 text-sm font-semibold">The session</h3>
        <div className="space-y-5">
          <CriteriaBuilder
            name="chartingProcess"
            label="Charting process"
            hint="The steps you follow before the session. One step per line."
            placeholder="Add a step, press Enter"
            defaultText={plan.chartingProcess ?? ""}
          />
          <CriteriaBuilder
            name="entryCriteria"
            label="Entry criteria"
            hint="Everything that must be true before the trade exists."
            placeholder="Add a condition, press Enter"
            defaultText={plan.entryCriteria ?? ""}
          />
        </div>
      </section>

      <section className="card p-6">
        <h3 className="mb-4 text-sm font-semibold">While the trade is open</h3>
        <div className="space-y-5">
          <CriteriaBuilder
            name="managementRules"
            label="Trade management rules"
            hint="What you do while the position is live — including what you never do."
            placeholder="Add a rule, press Enter"
            defaultText={plan.managementRules ?? ""}
          />
          <CriteriaBuilder
            name="exitCriteria"
            label="Exit criteria"
            hint="What has to happen for the trade to close."
            placeholder="Add an exit rule, press Enter"
            defaultText={plan.exitCriteria ?? ""}
          />
        </div>
      </section>

      <section className="card p-6">
        <h3 className="mb-4 text-sm font-semibold">Trading notes</h3>
        <div>
          <label className="label" htmlFor="tradingNotes">What you want to carry into the next session</label>
          <textarea
            id="tradingNotes"
            name="tradingNotes"
            rows={5}
            defaultValue={plan.tradingNotes ?? ""}
            placeholder="What worked last week. What you want to change. What you almost did."
            className="field h-auto resize-y py-3 text-[13px] leading-relaxed"
          />
        </div>
      </section>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-down/8 px-3 py-2 text-xs text-down">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="btn-ghost">
          Cancel
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          <Icon name="check" size={15} />
          {pending ? "Saving…" : "Save plan"}
        </button>
      </div>
    </form>
  );
}
