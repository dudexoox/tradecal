"use client";

import { useState } from "react";
import { Icon } from "./icons";

export type TradeLock = {
  locked: boolean;
  reasons: string[];
};

/**
 * The lock notice on the trade form. When a guardrail says no new trade may
 * be opened, the save button is disabled — with a way through for trades that
 * were taken before the lock.
 */
export function TradingLockNotice({
  lock,
  todayTrades,
  maxTradesPerDay,
  onOverride,
}: {
  lock: TradeLock;
  todayTrades: number;
  maxTradesPerDay: number | null;
  onOverride?: (value: boolean) => void;
}) {
  const [overridden, setOverridden] = useState(false);

  if (!lock.locked) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-up/15 bg-up/5 px-4 py-3 text-[11px] text-up">
        <Icon name="checkCircle" size={15} />
        Trading is open.
        <span className="text-muted">
          {todayTrades}
          {maxTradesPerDay !== null ? ` / ${maxTradesPerDay}` : ""} trades today.
        </span>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border border-down/25 bg-down/5 px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <Icon name="info" size={16} className="mt-0.5 shrink-0 text-down" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-down">Trading is locked right now</p>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
            {lock.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          {!overridden ? (
            <button
              type="button"
              onClick={() => {
                setOverridden(true);
                onOverride?.(true);
              }}
              className="mt-3 text-[11px] font-medium text-brand hover:underline"
            >
              I took this trade earlier — log it anyway
            </button>
          ) : (
            <p className="mt-3 text-[11px] text-muted">
              Lock overridden for this trade. The journal will keep the fact that you logged it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
