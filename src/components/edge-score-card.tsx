"use client";

import { useState } from "react";
import type { EdgePillar, EdgeScoreResult } from "@/lib/edge-score";
import { Icon } from "./icons";

const TONE: Record<string, string> = {
  elite: "text-[#b07d17]",
  strong: "text-up",
  developing: "text-brand",
  risk: "text-down",
};

const TONE_BAR: Record<string, string> = {
  elite: "bg-[#e0a72b]",
  strong: "bg-up",
  developing: "bg-brand",
  risk: "bg-down",
};

const PILLAR_ICON: Record<EdgePillar, "chart" | "target" | "layers"> = {
  performance: "chart",
  discipline: "target",
  consistency: "layers",
};

/**
 * The Edge Score card: the headline number, the three pillars it is made of,
 * and the explainer that says exactly how each number was reached.
 */
export function EdgeScoreCard({
  result,
  compact = false,
}: {
  result: EdgeScoreResult;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <section className="card p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.1em] text-dim">Edge score</p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className={`num text-[38px] font-semibold leading-none tracking-[-1.6px] ${TONE[result.tier.tone]}`}>
                {result.score}
              </span>
              <span className="num text-[13px] text-dim">/100</span>
            </div>
            <p className={`mt-2 text-[12px] font-medium ${TONE[result.tier.tone]}`}>
              {result.tier.label}
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-muted">{result.tier.tooltip}</p>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="icon-button h-8 w-8 shrink-0"
            aria-label="How the Edge Score is calculated"
            title="How this is calculated"
          >
            <Icon name="info" size={15} />
          </button>
        </div>

        {/* the three pillars */}
        <div className={`mt-5 space-y-3.5 ${compact ? "" : "border-t border-line pt-4"}`}>
          {result.pillars.map((pillar) => (
            <div key={pillar.key}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px]">
                <span className="flex items-center gap-1.5 text-muted">
                  <Icon name={PILLAR_ICON[pillar.key]} size={12} className="text-dim" />
                  {pillar.label}
                </span>
                <span className="num font-medium text-fg">{pillar.score}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div
                  className={`h-full rounded-full ${TONE_BAR[result.tier.tone]}`}
                  style={{ width: `${Math.min(100, pillar.score)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {result.thin && (
          <p className="mt-4 rounded-lg bg-panel-2 px-3 py-2 text-[10px] leading-relaxed text-muted">
            The sample is still small — {result.counters.sampleSize} trades. Treat the score as a direction, not a verdict.
          </p>
        )}
      </section>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0f2745]/45 p-4 backdrop-blur-sm sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Edge Score"
        >
          <div className="w-full max-w-[760px] rounded-2xl border border-line bg-panel shadow-[0_24px_70px_#0f27452e]">
            <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.4px]">Edge Score</h2>
                <p className="mt-1.5 text-xs text-muted">
                  Three pillars, each scored 0–100 and combined into one number.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="icon-button h-8 w-8"
                aria-label="Close"
              >
                <Icon name="plus" size={15} className="rotate-45" />
              </button>
            </header>

            <div className="space-y-6 px-6 py-6">
              {result.pillars.map((pillar) => (
                <section key={pillar.key}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[13px] font-semibold">{pillar.label}</h3>
                    <span className="num text-[13px] font-semibold text-fg">{pillar.score}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{pillar.description}</p>
                  <dl className="mt-3 divide-y divide-line rounded-xl border border-line">
                    {pillar.components.map((component) => (
                      <div key={component.key} className="flex items-start gap-4 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <dt className="text-[11px] font-medium">{component.label}</dt>
                          <dd className="mt-1 text-[10px] leading-relaxed text-muted">{component.detail}</dd>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num text-[11px] font-medium text-fg">{component.value}</p>
                          <p className="num mt-0.5 text-[9px] text-dim">{component.score}/100</p>
                        </div>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}

              <section className="rounded-xl border border-line bg-panel-2/50 p-4">
                <h3 className="text-[12px] font-semibold">The tiers</h3>
                <ul className="mt-3 space-y-2">
                  {[
                    { range: "90–100", label: "Elite Trader", text: "Professional-level consistency and discipline." },
                    { range: "70–89", label: "Consistent Trader", text: "Strong edge. Scaling becomes possible." },
                    { range: "50–69", label: "Developing Trader", text: "You are improving but still inconsistent." },
                    { range: "Below 50", label: "At Risk", text: "Trading behaviour is unstable or dangerous." },
                  ].map((tier) => (
                    <li key={tier.range} className="flex items-start gap-3 text-[11px]">
                      <span className="num w-[68px] shrink-0 text-dim">{tier.range}</span>
                      <span className="w-[132px] shrink-0 font-medium">{tier.label}</span>
                      <span className="text-muted">{tier.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
