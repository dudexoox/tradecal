"use client";

import { fmtMoney, fmtSignedMoney } from "@/lib/format";

export type SymbolPnlRow = {
  symbol: string;
  pnl: number;
  trades: number;
  winRate: number;
};

/**
 * Net P&L by instrument: a horizontal bar chart, so the best and the worst
 * market are obvious at a glance.
 */
export function PnlBySymbolChart({
  rows,
  currency,
  limit = 8,
}: {
  rows: SymbolPnlRow[];
  currency: string;
  limit?: number;
}) {
  if (rows.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-xs text-muted">
        Your instruments will appear here once you log trades.
      </div>
    );
  }

  const shown = rows.slice(0, limit);
  const max = Math.max(...shown.map((row) => Math.abs(row.pnl)), 1);

  return (
    <ul className="mt-4 space-y-3">
      {shown.map((row) => {
        const width = (Math.abs(row.pnl) / max) * 100;
        const positive = row.pnl >= 0;
        return (
          <li key={row.symbol}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{row.symbol}</span>
                <span className="num text-[9px] text-dim">
                  {row.trades} {row.trades === 1 ? "trade" : "trades"} · {row.winRate.toFixed(0)}%
                </span>
              </span>
              <span className={`num shrink-0 font-medium ${positive ? "text-up" : "text-down"}`}>
                {fmtSignedMoney(row.pnl, currency, 0)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-panel-2">
              <div
                className={`h-full rounded-full ${positive ? "bg-up/75" : "bg-down/70"}`}
                style={{ width: `${Math.max(2, width)}%` }}
              />
            </div>
          </li>
        );
      })}
      {rows.length > limit && (
        <li className="pt-1 text-[10px] text-dim">
          {rows.length - limit} more instrument{rows.length - limit === 1 ? "" : "s"} in Reports.
        </li>
      )}
      <li className="pt-1 text-[10px] text-dim">Net across all shown: {fmtMoney(shown.reduce((sum, row) => sum + row.pnl, 0), currency, 0)}</li>
    </ul>
  );
}
