import type { Trade } from "@/db/schema";
import { dayKey } from "./format";
import { effectiveTime } from "./stats";
import type { EdgeLimits } from "./edge-score";

/**
 * The discipline streak: how many trading days in a row the trader stayed
 * inside every limit.
 *
 * A day is clean when no trade on it was opened after a limit had already
 * been reached — the same rule the Edge Score's discipline pillar uses.
 */

export type DisciplineDay = {
  key: string;
  date: Date;
  trades: number;
  pnl: number;
  violations: number;
};

export type DisciplineStreak = {
  /** Consecutive clean trading days, counting back from the latest one. */
  streak: number;
  /** The days that carried a violation, newest first. */
  brokenDays: DisciplineDay[];
  /** The most recent clean day, when there is one. */
  lastCleanDay: DisciplineDay | null;
};

/** Walks the trades in order and marks the days that broke a rule. */
export function disciplineDays(
  trades: Trade[],
  limits: EdgeLimits,
  startingBalance: number,
): DisciplineDay[] {
  const ordered = [...trades].sort((a, b) => effectiveTime(a).getTime() - effectiveTime(b).getTime());

  let equity = startingBalance;
  let currentKey = "";
  let dayPnl = 0;
  let dayTrades = 0;
  let dayViolations = 0;
  let currentDate = new Date();

  const days: DisciplineDay[] = [];

  const closeDay = () => {
    if (!currentKey) return;
    days.push({
      key: currentKey,
      date: currentDate,
      trades: dayTrades,
      pnl: Math.round(dayPnl * 100) / 100,
      violations: dayViolations,
    });
  };

  for (const trade of ordered) {
    const when = effectiveTime(trade);
    const key = dayKey(when);
    if (key !== currentKey) {
      closeDay();
      currentKey = key;
      currentDate = when;
      dayPnl = 0;
      dayTrades = 0;
      dayViolations = 0;
    }

    const lossFloor = startingBalance - limits.maxLossLimit;
    if (limits.maxLossLimit > 0 && equity < lossFloor) dayViolations += 1;
    if (
      limits.maxDailyProfit !== null &&
      limits.maxDailyProfit > 0 &&
      dayPnl >= limits.maxDailyProfit
    ) {
      dayViolations += 1;
    }
    if (
      limits.maxTradesPerDay !== null &&
      limits.maxTradesPerDay > 0 &&
      dayTrades >= limits.maxTradesPerDay
    ) {
      dayViolations += 1;
    }
    if (
      limits.maxRiskPerTrade !== null &&
      limits.maxRiskPerTrade > 0 &&
      trade.riskAmount !== null &&
      trade.riskAmount > limits.maxRiskPerTrade
    ) {
      dayViolations += 1;
    }

    equity += trade.pnl;
    dayPnl += trade.pnl;
    dayTrades += 1;
  }

  closeDay();
  return days;
}

/** The streak of clean trading days. */
export function disciplineStreak(
  trades: Trade[],
  limits: EdgeLimits,
  startingBalance: number,
): DisciplineStreak {
  const days = disciplineDays(trades, limits, startingBalance);
  if (days.length === 0) {
    return { streak: 0, brokenDays: [], lastCleanDay: null };
  }

  const brokenDays = days.filter((day) => day.violations > 0).reverse();
  const lastBrokenIndex = [...days].reverse().findIndex((day) => day.violations > 0);

  let streak = 0;
  const clean = [...days].reverse();
  for (let index = 0; index < clean.length; index++) {
    if (clean[index].violations > 0) break;
    streak += 1;
  }

  return {
    streak,
    brokenDays,
    lastCleanDay: clean[0]?.violations === 0 ? clean[0] : null,
    ...(lastBrokenIndex >= 0 ? {} : {}),
  };
}
