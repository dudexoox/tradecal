import type { Trade } from "@/db/schema";
import { effectiveTime, tradeR } from "./stats";

/**
 * The numbers behind a trade plan: how it performs, and — more importantly —
 * how often the trader actually stuck to it.
 */

export type PlanStats = {
  strategyId: number;
  /** Trades linked to this plan. */
  trades: number;
  wins: number;
  losses: number;
  /** 0–100. */
  winRate: number;
  netPnl: number;
  /** Average R-multiple, when the trades carry a risk amount. */
  avgR: number | null;
  totalR: number;
  /** Percentage of reviewed trades marked as following the plan. */
  followRate: number | null;
  /**
   * Plan compliance, 0–100. The share of reviewed trades that were marked as
   * following the plan, falling back to the share of trades with a review at
   * all when nothing has been judged yet.
   */
  compliance: number;
  /** The newest trade taken with this plan. */
  lastTradeAt: Date | null;
};

export function emptyPlanStats(strategyId: number): PlanStats {
  return {
    strategyId,
    trades: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    netPnl: 0,
    avgR: null,
    totalR: 0,
    followRate: null,
    compliance: 0,
    lastTradeAt: null,
  };
}

/** Stats for one plan, from the trades linked to it. */
export function computePlanStats(trades: Trade[], strategyId: number): PlanStats {
  const linked = trades.filter((trade) => trade.strategyId === strategyId);
  if (linked.length === 0) return emptyPlanStats(strategyId);

  const wins = linked.filter((t) => t.pnl > 0).length;
  const losses = linked.filter((t) => t.pnl < 0).length;
  const netPnl = linked.reduce((sum, t) => sum + t.pnl, 0);

  let totalR = 0;
  let rTrades = 0;
  for (const trade of linked) {
    const r = tradeR(trade);
    if (r !== null) {
      totalR += r;
      rTrades += 1;
    }
  }

  const judged = linked.filter((t) => t.planFollowed !== null);
  const followed = judged.filter((t) => t.planFollowed === true).length;
  const followRate = judged.length ? (followed / judged.length) * 100 : null;

  const reviewed = linked.filter((t) => t.planFollowed !== null || t.setupQuality !== null).length;
  const compliance = judged.length
    ? (followed / judged.length) * 100
    : reviewed
      ? (reviewed / linked.length) * 100
      : 0;

  const lastTradeAt = linked.reduce<Date | null>(
    (latest, trade) => {
      const when = effectiveTime(trade);
      return latest === null || when > latest ? when : latest;
    },
    null,
  );

  return {
    strategyId,
    trades: linked.length,
    wins,
    losses,
    winRate: linked.length ? (wins / linked.length) * 100 : 0,
    netPnl: Math.round(netPnl * 100) / 100,
    avgR: rTrades ? Math.round((totalR / rTrades) * 100) / 100 : null,
    totalR: Math.round(totalR * 100) / 100,
    followRate: followRate === null ? null : Math.round(followRate),
    compliance: Math.round(compliance),
    lastTradeAt,
  };
}

/** Stats for every plan in one pass. */
export function computeAllPlanStats(trades: Trade[]): Map<number, PlanStats> {
  const map = new Map<number, PlanStats>();
  for (const trade of trades) {
    if (trade.strategyId === null) continue;
    if (!map.has(trade.strategyId)) map.set(trade.strategyId, emptyPlanStats(trade.strategyId));
  }
  for (const [strategyId] of map) {
    map.set(strategyId, computePlanStats(trades, strategyId));
  }
  return map;
}

/** A plan split into its checklist lines — one checkable item per line. */
export function checklistItems(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*[-*\d.)\s]+/, "").trim())
    .filter(Boolean);
}

/** The sections of a trade plan, in the order they are shown. */
export const PLAN_SECTIONS = [
  {
    key: "chartingProcess",
    label: "Charting process",
    hint: "The steps you follow before the session.",
  },
  {
    key: "entryCriteria",
    label: "Entry criteria",
    hint: "What must be true for the trade to exist.",
  },
  {
    key: "managementRules",
    label: "Trade management rules",
    hint: "What you do while the trade is open.",
  },
  {
    key: "exitCriteria",
    label: "Exit criteria",
    hint: "What has to happen for the trade to close.",
  },
  {
    key: "tradingNotes",
    label: "Trading notes",
    hint: "Anything you want to carry into the next session.",
  },
] as const;

export type PlanSectionKey = (typeof PLAN_SECTIONS)[number]["key"];
