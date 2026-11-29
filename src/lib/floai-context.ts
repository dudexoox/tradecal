import type { EdgeScoreResult } from "./edge-score";
import { computeEdgeScore } from "./edge-score";
import { buildContext, type FloaiContext } from "./floai";
import { dayKey } from "./format";
import { resolveGoals } from "./goals";
import { routineConsistency } from "./routine";
import { getActiveAccount, getActiveRuleCount, getGoals, getRoutineHistory, getTrades } from "./data";

/**
 * Assembles the block of context the coach reads: the trader's own trades,
 * goals, routine and Edge Score. Nothing else — no other users, no account
 * credentials.
 */
export type FloaiAccountContext = {
  context: FloaiContext;
  edge: EdgeScoreResult;
  accountId: number;
};

/** Builds the context for the active account. Null when there is no account. */
export async function buildFloaiContext(): Promise<FloaiAccountContext | null> {
  const { account } = await getActiveAccount();
  if (!account) return null;

  const [trades, goalRow, ruleCount] = await Promise.all([
    getTrades(account.id),
    getGoals(account.id),
    getActiveRuleCount(),
  ]);

  const goals = resolveGoals(account, goalRow);

  /* rule completion over the last 30 days */
  let ruleCompletionPct: number | null = null;
  if (ruleCount > 0) {
    const from = new Date();
    from.setDate(from.getDate() - 30);
    const history = await getRoutineHistory(dayKey(from));
    ruleCompletionPct = Math.round(routineConsistency(history, ruleCount, 30).pct * 10) / 10;
  }

  const edge = computeEdgeScore({
    startingBalance: account.startingBalance,
    trades,
    limits: {
      maxLossLimit: goals.maxLossLimit,
      maxDailyProfit: goalRow?.maxDailyProfit ?? null,
      maxTradesPerDay: goals.maxTradesPerDay,
      maxRiskPerTrade: goals.maxRiskPerTrade,
    },
  });

  const context = buildContext({
    accountName: account.name,
    currency: account.currency,
    startingBalance: account.startingBalance,
    trades,
    edge,
    ruleCompletionPct,
    limits: {
      dailyLossLimit: goals.dailyLossLimit,
      maxDailyProfit: goalRow?.maxDailyProfit ?? null,
      maxTradesPerDay: goals.maxTradesPerDay,
      maxRiskPerTrade: goals.maxRiskPerTrade,
    },
  });

  return { context, edge, accountId: account.id };
}
