import Link from "next/link";
import { Icon } from "./icons";

export type TradeLockBannerData = {
  locked: boolean;
  reasons: string[];
  todayTrades: number;
  maxTradesPerDay: number | null;
};

/**
 * The lock notice on the trade log. While a guardrail says no new trade may
 * be opened, the "Add trade" button is disabled — with a way through for the
 * trades that were taken before the lock.
 */
export function TradingLockBanner({ lock }: { lock: TradeLockBannerData }) {
  if (!lock.locked) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-up/15 bg-up/5 px-4 py-3 text-[11px] text-up">
        <Icon name="checkCircle" size={15} />
        Trading is open.
        <span className="text-muted">
          {lock.todayTrades}
          {lock.maxTradesPerDay !== null ? ` / ${lock.maxTradesPerDay}` : ""} trades today.
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-down/25 bg-down/5 px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <Icon name="info" size={16} className="mt-0.5 shrink-0 text-down" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-down">Trading is locked right now</p>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
            {lock.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <Link
            href="/trades/new?override=1"
            className="mt-3 inline-block text-[11px] font-medium text-brand hover:underline"
          >
            I took this trade earlier — log it anyway
          </Link>
        </div>
      </div>
    </div>
  );
}
