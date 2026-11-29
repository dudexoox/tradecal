import type { NewsBlockState, TradingLock, WindowState } from "./guardrails";
import { computeTradingLock, evaluateNewsBlock, evaluateTradingWindow } from "./guardrails";
import { getActiveAccount, getGoals, getTrades } from "./data";
import { resolveGoals } from "./goals";
import { dayKey } from "./format";
import { effectiveTime } from "./stats";
import { getCalendarWindow, newsBlockWindowDays } from "./news-calendar-window";

/**
 * The lock state of the active account: may a new trade be opened right now?
 *
 * It combines the limits the trader set (loss, profit, trade count) with the
 * trading window and the news block, so one place answers the question.
 */
export type TradingLockState = {
  lock: TradingLock;
  window: WindowState;
  news: NewsBlockState;
  /** Trades taken today. */
  todayTrades: number;
  /** The daily trade limit, when one is set. */
  maxTradesPerDay: number | null;
  /** Net P&L today. */
  todayPnl: number;
};

/** Computes the lock state. Null when there is no account. */
export async function getTradingLockState(now: Date = new Date()): Promise<TradingLockState | null> {
  const { account } = await getActiveAccount();
  if (!account) return null;

  const [trades, goalRow] = await Promise.all([getTrades(account.id), getGoals(account.id)]);

  const blockMinutes = goalRow?.newsBlockMinutes ?? 0;

  /*
   * The calendar only needs a short window: today and the days around it.
   * It reaches back as far as the block does, so a release that happened
   * before midnight is still counted while its block is running.
   */
  const calendar = await getCalendarWindow(
    newsBlockWindowDays(blockMinutes),
    trades.map((trade) => trade.symbol),
    new Date(now.getTime() - blockMinutes * 60_000),
  );

  const goals = resolveGoals(account, goalRow);
  const todayKey = dayKey(now);
  const todayTrades = trades.filter((trade) => dayKey(effectiveTime(trade)) === todayKey);
  const todayPnl = todayTrades.reduce((sum, trade) => sum + trade.pnl, 0);

  const restrictions = {
    tradingWindowEnabled: goalRow?.tradingWindowEnabled ?? false,
    tradingWindowStart: goalRow?.tradingWindowStart ?? null,
    tradingWindowEnd: goalRow?.tradingWindowEnd ?? null,
    tradingWindowTz: goalRow?.tradingWindowTz ?? null,
    newsBlockEnabled: goalRow?.newsBlockEnabled ?? false,
    newsBlockMinutes: goalRow?.newsBlockMinutes ?? null,
  };

  const window = evaluateTradingWindow(restrictions, now);
  const newsBlock = evaluateNewsBlock(restrictions, calendar.events, now);

  const lock = computeTradingLock({
    window,
    news: newsBlock,
    lossLimitHit: goals.dailyLossLimit > 0 && -todayPnl >= goals.dailyLossLimit,
    profitTargetHit:
      goalRow?.maxDailyProfit != null && goalRow.maxDailyProfit > 0 && todayPnl >= goalRow.maxDailyProfit,
    tradesLimitHit:
      goals.maxTradesPerDay !== null && todayTrades.length >= goals.maxTradesPerDay,
  });

  return {
    lock,
    window,
    news: newsBlock,
    todayTrades: todayTrades.length,
    maxTradesPerDay: goals.maxTradesPerDay,
    todayPnl,
  };
}
