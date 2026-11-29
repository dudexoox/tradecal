import Link from "next/link";
import { Icon } from "./icons";
import { fmtDateShort, fmtMoney, fmtPct } from "@/lib/format";

export type PlanPerformanceRow = {
  id: number;
  name: string;
  trades: number;
  winRate: number;
  netPnl: number;
  avgR: number | null;
  compliance: number;
  lastTradeAt: Date | null;
};

/**
 * How each trade plan actually performed: the numbers a trader needs to
 * decide which plan to keep, which to fix, and which to drop.
 */
export function PlanPerformanceTable({
  rows,
  currency,
}: {
  rows: PlanPerformanceRow[];
  currency: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="text-[12px] text-muted">
          No trade plans yet. Write one in Edge and attach it to your trades.
        </p>
        <Link href="/edge" className="btn-ghost mt-4 h-9">
          <Icon name="edge" size={14} />
          Open Edge
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left">
        <thead>
          <tr className="border-b border-line text-[9px] uppercase tracking-[0.08em] text-dim">
            <th className="px-5 py-2.5 font-medium">Plan</th>
            <th className="px-3 py-2.5 text-right font-medium">Trades</th>
            <th className="px-3 py-2.5 text-right font-medium">Win rate</th>
            <th className="px-3 py-2.5 text-right font-medium">Net P&L</th>
            <th className="px-3 py-2.5 text-right font-medium">Avg R</th>
            <th className="px-5 py-2.5 text-right font-medium">Compliance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.id} className="transition-colors hover:bg-panel-2/60">
              <td className="px-5 py-3">
                <Link href={`/edge/${row.id}`} className="block min-w-0">
                  <span className="block truncate text-[12px] font-medium hover:text-brand">
                    {row.name}
                  </span>
                  <span className="mt-0.5 block text-[9px] text-dim">
                    {row.lastTradeAt ? `Last trade ${fmtDateShort(row.lastTradeAt)}` : "Not traded yet"}
                  </span>
                </Link>
              </td>
              <td className="num px-3 py-3 text-right text-[12px] text-fg">{row.trades}</td>
              <td className="num px-3 py-3 text-right text-[12px] text-fg">
                {row.trades ? fmtPct(row.winRate, 0) : "—"}
              </td>
              <td
                className={`num px-3 py-3 text-right text-[12px] font-medium ${
                  row.netPnl > 0 ? "text-up" : row.netPnl < 0 ? "text-down" : "text-fg"
                }`}
              >
                {row.trades ? fmtMoney(row.netPnl, currency, 0) : "—"}
              </td>
              <td className="num px-3 py-3 text-right text-[12px] text-fg">
                {row.avgR === null ? "—" : `${row.avgR}R`}
              </td>
              <td className="px-5 py-3 text-right">
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-panel-2">
                    <span
                      className={`block h-full rounded-full ${
                        row.compliance >= 80
                          ? "bg-up"
                          : row.compliance >= 50
                            ? "bg-brand"
                            : "bg-down"
                      }`}
                      style={{ width: `${Math.min(100, row.compliance)}%` }}
                    />
                  </span>
                  <span className="num text-[11px] text-fg">{row.compliance}%</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
