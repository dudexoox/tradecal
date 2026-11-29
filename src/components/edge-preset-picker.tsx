"use client";

import { useState, useTransition } from "react";
import { createPlanFromPreset } from "@/app/edge-actions";
import { EDGE_PRESETS } from "@/lib/edge-presets";
import { Icon } from "./icons";

/**
 * The "Select Preset" panel: start a trade plan from one of the bundled
 * drafts instead of writing every section from scratch.
 */
export function EdgePresetPicker() {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
        <Icon name="layers" size={15} />
        Select preset
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0f2745]/45 p-4 backdrop-blur-sm sm:p-8">
      <div className="w-full max-w-[980px] rounded-2xl border border-line bg-panel shadow-[0_24px_70px_#0f27452e]">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.4px]">Select a preset</h2>
            <p className="mt-1.5 text-xs text-muted">
              A complete draft of a trade plan. Edit every part of it afterwards — nothing is locked in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="icon-button h-8 w-8"
            aria-label="Close the preset picker"
          >
            <Icon name="plus" size={15} className="rotate-45" />
          </button>
        </header>

        <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
          {EDGE_PRESETS.map((preset) => (
            <article
              key={preset.key}
              className="flex flex-col rounded-xl border border-line bg-white p-4 transition-colors hover:border-brand/35"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[14px] font-semibold tracking-[-0.25px]">{preset.name}</h3>
                <span className="shrink-0 rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-[9px] text-muted">
                  {preset.market}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{preset.tagline}</p>

              <ul className="mt-3 space-y-1 text-[10px] leading-relaxed text-muted">
                {preset.entryCriteria
                  .split("\n")
                  .filter(Boolean)
                  .slice(0, 4)
                  .map((line) => (
                    <li key={line} className="flex gap-1.5">
                      <Icon name="check" size={11} className="mt-0.5 shrink-0 text-up" />
                      <span className="line-clamp-1">{line}</span>
                    </li>
                  ))}
              </ul>

              <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[9px] text-dim">
                  {preset.timeframe} · {preset.session}
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => startTransition(() => createPlanFromPreset(preset.key))}
                  className="btn-ghost h-8 px-3 text-[11px]"
                >
                  Use this plan
                  <Icon name="arrow" size={12} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
