import type { Trade } from "@/db/schema";
import { dayKey } from "./format";
import { effectiveTime } from "./stats";

/**
 * The Edge Score, modelled on EdgeFlo's: three pillars, each scored 0–100,
 * combined into one number with a tier label.
 *
 *   Performance  — expectancy (R-based), profit factor, sample size confidence
 *   Discipline   — penalties for trades taken past a risk limit
 *   Consistency  — how steady the risk taken is from trade to trade
 */

export const EDGE_PILLARS = ["performance", "discipline", "consistency"] as const;
export type EdgePillar = (typeof EDGE_PILLARS)[number];

/** How much each pillar contributes to the overall score. */
const PILLAR_WEIGHTS: Record<EdgePillar, number> = {
  performance: 0.4,
  discipline: 0.35,
  consistency: 0.25,
};

/** Trades needed before the sample-size component is fully confident. */
const CONFIDENT_SAMPLE = 30;

export type EdgeComponent = {
  key: string;
  label: string;
  /** 0–100. */
  score: number;
  /** Share of the pillar this component takes. */
  weight: number;
  /** The raw number, ready to show. */
  value: string;
  /** One sentence explaining the number. */
  detail: string;
};

export type EdgePillarResult = {
  key: EdgePillar;
  label: string;
  description: string;
  score: number;
  components: EdgeComponent[];
};

export type EdgeTier = {
  label: string;
  tooltip: string;
  scoreLabel: string;
  /** Tailwind-friendly tone used by the UI. */
  tone: "elite" | "strong" | "developing" | "risk";
};

export type EdgeScoreResult = {
  /** 0–100 overall. */
  score: number;
  tier: EdgeTier;
  pillars: EdgePillarResult[];
  counters: {
    expectancyR: number | null;
    profitFactor: number | null;
    sampleSize: number;
    maxDailyLossViolation: number;
    profitTargetViolation: number;
    maxTradesPerDayViolation: number;
    riskPerTradeViolation: number;
    avgRiskDeviation: number | null;
    extremeRiskEvents: number;
    planFollowRate: number | null;
  };
  /** True when there is not enough data to say anything meaningful yet. */
  thin: boolean;
};

const TIERS: (EdgeTier & { min: number })[] = [
  {
    min: 90,
    label: "Elite Trader",
    tooltip: "Professional-level consistency and discipline.",
    scoreLabel: "90-100",
    tone: "elite",
  },
  {
    min: 70,
    label: "Consistent Trader",
    tooltip: "Strong edge. Scaling becomes possible.",
    scoreLabel: "70-89",
    tone: "strong",
  },
  {
    min: 50,
    label: "Developing Trader",
    tooltip: "You're improving but still inconsistent.",
    scoreLabel: "50-69",
    tone: "developing",
  },
  {
    min: 0,
    label: "At Risk",
    tooltip: "Trading behaviour is unstable or dangerous.",
    scoreLabel: "<50",
    tone: "risk",
  },
];

export function edgeTier(score: number): EdgeTier {
  const found = TIERS.find((tier) => score >= tier.min) ?? TIERS[TIERS.length - 1];
  return { label: found.label, tooltip: found.tooltip, scoreLabel: found.scoreLabel, tone: found.tone };
}

function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** The limits the discipline pillar measures against. */
export type EdgeLimits = {
  /** Maximum total loss from the starting balance, in account currency. */
  maxLossLimit: number;
  /** Maximum profit allowed in one day. Null when the trader did not set one. */
  maxDailyProfit: number | null;
  /** Maximum trades allowed in one day. Null when not set. */
  maxTradesPerDay: number | null;
  /** Fixed risk per trade. Null when the trader did not set one. */
  maxRiskPerTrade: number | null;
};

export type EdgeScoreInput = {
  startingBalance: number;
  trades: Trade[];
  limits: EdgeLimits;
};

/** Realised R-multiple, mirroring the rule used everywhere else in the app. */
function tradeR(trade: Trade): number | null {
  if (trade.riskAmount !== null && trade.riskAmount > 0) return trade.pnl / trade.riskAmount;
  const { entryPrice: entry, stopLoss: stop, exitPrice: exit } = trade;
  if (entry === null || stop === null || exit === null) return null;
  const risk = Math.abs(entry - stop);
  if (risk <= 0) return null;
  const move = trade.direction === "long" ? exit - entry : entry - exit;
  return move / risk;
}

/**
 * Walks the trades in order and counts the trades that were taken *after* a
 * limit had already been reached. This is what makes the discipline pillar
 * different from a simple end-of-day check: the first trade of the day is
 * fine, the fourth one over the limit is not.
 */
export function countLimitViolations(trades: Trade[], limits: EdgeLimits, startingBalance: number) {
  const ordered = [...trades].sort((a, b) => effectiveTime(a).getTime() - effectiveTime(b).getTime());

  let equity = startingBalance;
  let dayKeyCurrent = "";
  let dayPnl = 0;
  let dayTrades = 0;

  let maxDailyLossViolation = 0;
  let profitTargetViolation = 0;
  let maxTradesPerDayViolation = 0;
  let riskPerTradeViolation = 0;

  const lossFloor = startingBalance - limits.maxLossLimit;

  for (const trade of ordered) {
    const key = dayKey(effectiveTime(trade));
    if (key !== dayKeyCurrent) {
      dayKeyCurrent = key;
      dayPnl = 0;
      dayTrades = 0;
    }

    // The state of the account *before* this trade was opened.
    if (limits.maxLossLimit > 0 && equity < lossFloor) maxDailyLossViolation += 1;
    if (limits.maxDailyProfit !== null && limits.maxDailyProfit > 0 && dayPnl >= limits.maxDailyProfit) {
      profitTargetViolation += 1;
    }
    if (limits.maxTradesPerDay !== null && limits.maxTradesPerDay > 0 && dayTrades >= limits.maxTradesPerDay) {
      maxTradesPerDayViolation += 1;
    }
    if (
      limits.maxRiskPerTrade !== null &&
      limits.maxRiskPerTrade > 0 &&
      trade.riskAmount !== null &&
      trade.riskAmount > limits.maxRiskPerTrade
    ) {
      riskPerTradeViolation += 1;
    }

    equity += trade.pnl;
    dayPnl += trade.pnl;
    dayTrades += 1;
  }

  return {
    maxDailyLossViolation,
    profitTargetViolation,
    maxTradesPerDayViolation,
    riskPerTradeViolation,
  };
}

/** The performance pillar: is the edge real, and is the sample big enough? */
function performancePillar(trades: Trade[]) {
  const rs = trades.map(tradeR).filter((r): r is number => r !== null);
  const expectancyR = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;

  const grossProfit = trades.reduce((sum, t) => sum + (t.pnl > 0 ? t.pnl : 0), 0);
  const grossLoss = trades.reduce((sum, t) => sum + (t.pnl < 0 ? -t.pnl : 0), 0);
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

  const components: EdgeComponent[] = [
    {
      key: "expectancy",
      label: "Expectancy (R-based)",
      score: expectancyR === null ? 0 : clamp(50 + expectancyR * 50),
      weight: 0.45,
      value: expectancyR === null ? "N/A" : `${expectancyR >= 0 ? "+" : ""}${round(expectancyR)}R`,
      detail:
        expectancyR === null
          ? "Add a stop loss or a planned risk so R can be measured."
          : expectancyR > 0
            ? "Each trade earns more than it risks, on average."
            : expectancyR === 0
              ? "Break-even: the wins exactly cancel the losses."
              : "On average each trade loses more than it risks.",
    },
    {
      key: "profitFactor",
      label: "Profit Factor",
      score: clamp(profitFactor * 50),
      weight: 0.35,
      value: grossLoss > 0 ? round(profitFactor).toFixed(2) : grossProfit > 0 ? "∞" : "0.00",
      detail:
        grossLoss === 0
          ? grossProfit > 0
            ? "No losing trades at all."
            : "No trades to measure yet."
          : profitFactor >= 1.5
            ? "Gross profit is well above gross loss."
            : profitFactor >= 1
              ? "Gross profit covers gross loss, but only just."
              : "Gross loss is bigger than gross profit.",
    },
    {
      key: "sampleConfidence",
      label: "Sample Size Confidence",
      score: clamp((trades.length / CONFIDENT_SAMPLE) * 100),
      weight: 0.2,
      value: `${trades.length} ${trades.length === 1 ? "trade" : "trades"}`,
      detail:
        trades.length >= CONFIDENT_SAMPLE
          ? "Enough trades for the numbers to mean something."
          : `Keep going — ${CONFIDENT_SAMPLE - trades.length} more to be fully confident.`,
    },
  ];

  return { components, expectancyR, profitFactor };
}

/** The discipline pillar: were the limits respected when the trade was taken? */
function disciplinePillar(
  trades: Trade[],
  limits: EdgeLimits,
  startingBalance: number,
): { components: EdgeComponent[]; violations: ReturnType<typeof countLimitViolations> } {
  const violations = countLimitViolations(trades, limits, startingBalance);
  const total =
    violations.maxDailyLossViolation +
    violations.profitTargetViolation +
    violations.maxTradesPerDayViolation +
    violations.riskPerTradeViolation;

  // Every violation costs 12 points, capped at 60 per category.
  const penalty = (count: number) => Math.min(60, count * 12);

  const components: EdgeComponent[] = [
    {
      key: "maxDailyLossViolation",
      label: "Max Daily Loss Violation",
      score: clamp(100 - penalty(violations.maxDailyLossViolation)),
      weight: 0.3,
      value: `${violations.maxDailyLossViolation} ${violations.maxDailyLossViolation === 1 ? "trade" : "trades"}`,
      detail:
        violations.maxDailyLossViolation === 0
          ? "No trade was taken after the loss limit was breached."
          : "Trades were taken after the loss limit had already been hit.",
    },
    {
      key: "profitTargetViolation",
      label: "Max Daily Profit Violation",
      score: clamp(100 - penalty(violations.profitTargetViolation)),
      weight: 0.25,
      value: `${violations.profitTargetViolation} ${violations.profitTargetViolation === 1 ? "trade" : "trades"}`,
      detail:
        violations.profitTargetViolation === 0
          ? "You stopped taking trades once the day's target was reached."
          : "Trades were taken after the daily profit target was reached.",
    },
    {
      key: "maxTradesPerDayViolation",
      label: "Max Trades/Day Violation",
      score: clamp(100 - penalty(violations.maxTradesPerDayViolation)),
      weight: 0.25,
      value: `${violations.maxTradesPerDayViolation} ${violations.maxTradesPerDayViolation === 1 ? "trade" : "trades"}`,
      detail:
        violations.maxTradesPerDayViolation === 0
          ? "The daily trade limit was never exceeded."
          : "The daily trade limit was exceeded.",
    },
    {
      key: "riskPerTradeViolation",
      label: "Fixed Risk Violation",
      score: clamp(100 - penalty(violations.riskPerTradeViolation)),
      weight: 0.2,
      value: `${violations.riskPerTradeViolation} ${violations.riskPerTradeViolation === 1 ? "trade" : "trades"}`,
      detail:
        violations.riskPerTradeViolation === 0
          ? "Every trade respected the fixed risk."
          : "Trades were sized above the fixed risk.",
    },
  ];

  return { components, violations };
}

/**
 * The consistency pillar. When a fixed risk is set we measure how steady the
 * risk taken is. When it is not, we fall back to two behavioural signals the
 * journal already records: following the plan and the setup quality grade.
 */
function consistencyPillar(trades: Trade[], limits: EdgeLimits) {
  const risks = trades.map((t) => t.riskAmount).filter((r): r is number => r !== null && r > 0);
  const baseline = limits.maxRiskPerTrade;
  const deviations = baseline && baseline > 0 ? risks.map((r) => Math.abs(r - baseline) / baseline) : [];
  const avgRiskDeviation = deviations.length ? deviations.reduce((a, b) => a + b, 0) / deviations.length : null;
  const extremeRiskEvents =
    baseline && baseline > 0 ? risks.filter((r) => r > baseline * 2).length : 0;

  const followed = trades.filter((t) => t.planFollowed === true).length;
  const judged = trades.filter((t) => t.planFollowed !== null).length;
  const planFollowRate = judged ? (followed / judged) * 100 : null;

  const qualityPoints: Record<string, number> = { A: 100, B: 80, C: 60, D: 40, F: 20 };
  const grades = trades
    .map((t) => t.setupQuality)
    .filter((g): g is Exclude<typeof g, null> => Boolean(g && qualityPoints[g]));
  const avgQuality = grades.length
    ? grades.reduce((sum, g) => sum + qualityPoints[g], 0) / grades.length
    : null;

  const components: EdgeComponent[] = [];

  if (baseline && baseline > 0) {
    components.push({
      key: "riskDeviation",
      label: "Avg Risk Deviation",
      score: avgRiskDeviation === null ? 0 : clamp(100 - avgRiskDeviation * 100),
      weight: 0.6,
      value: avgRiskDeviation === null ? "N/A" : `${round(avgRiskDeviation * 100, 1)}%`,
      detail:
        avgRiskDeviation === null
          ? "No trades carry a planned risk yet."
          : avgRiskDeviation <= 0.1
            ? "Risk taken is very close to the fixed amount every time."
            : "The risk you take drifts away from the fixed amount.",
    });
    components.push({
      key: "extremeRiskEvents",
      label: "Extreme Risk Events",
      score: clamp(100 - extremeRiskEvents * 15),
      weight: 0.4,
      value: `${extremeRiskEvents} ${extremeRiskEvents === 1 ? "trade" : "trades"}`,
      detail:
        extremeRiskEvents === 0
          ? "No trade was more than twice the fixed risk."
          : "Some trades were more than twice the fixed risk.",
    });
  } else {
    components.push({
      key: "planFollowRate",
      label: "Plan Follow Rate",
      score: planFollowRate === null ? 0 : clamp(planFollowRate),
      weight: 0.6,
      value: planFollowRate === null ? "N/A" : `${round(planFollowRate, 0)}%`,
      detail:
        planFollowRate === null
          ? "Mark trades as followed (or not) in the trade review to measure this."
          : planFollowRate >= 80
            ? "You stick to your plan most of the time."
            : "Many trades drifted away from the plan.",
    });
    components.push({
      key: "setupQuality",
      label: "Setup Quality",
      score: avgQuality === null ? 0 : clamp(avgQuality),
      weight: 0.4,
      value: avgQuality === null ? "N/A" : `${round(avgQuality, 0)} / 100`,
      detail:
        avgQuality === null
          ? "Grade the setup on each trade review to measure this."
          : avgQuality >= 75
            ? "The setups you take are strong."
            : "The setups you take could be sharper.",
    });
  }

  return { components, avgRiskDeviation, extremeRiskEvents, planFollowRate };
}

/** Combines the components of a pillar into one 0–100 number. */
function pillarScore(components: EdgeComponent[]) {
  const totalWeight = components.reduce((sum, c) => sum + c.weight, 0);
  if (totalWeight <= 0) return 0;
  const weighted = components.reduce((sum, c) => sum + c.score * c.weight, 0);
  return round(weighted / totalWeight, 0);
}

/**
 * The full Edge Score for one account.
 */
export function computeEdgeScore({ startingBalance, trades, limits }: EdgeScoreInput): EdgeScoreResult {
  const performance = performancePillar(trades);
  const discipline = disciplinePillar(trades, limits, startingBalance);
  const consistency = consistencyPillar(trades, limits);

  const pillars: EdgePillarResult[] = [
    {
      key: "performance",
      label: "Performance",
      description:
        "Reflects the quality of your results. Scored using expectancy (R-based), profit factor and sample size.",
      score: pillarScore(performance.components),
      components: performance.components,
    },
    {
      key: "discipline",
      label: "Discipline",
      description:
        "Measures how well you respect your risk rules. Penalties apply for every trade entered past your max loss, after reaching your max daily profit, or over your trade limit.",
      score: pillarScore(discipline.components),
      components: discipline.components,
    },
    {
      key: "consistency",
      label: "Consistency",
      description:
        "Reflects how steady your behaviour is: the risk you take from trade to trade, and how often you follow your own plan.",
      score: pillarScore(consistency.components),
      components: consistency.components,
    },
  ];

  const score = round(
    pillars.reduce((sum, pillar) => sum + pillar.score * PILLAR_WEIGHTS[pillar.key], 0),
    0,
  );

  return {
    score,
    tier: edgeTier(score),
    pillars,
    counters: {
      expectancyR: performance.expectancyR === null ? null : round(performance.expectancyR),
      profitFactor:
        performance.profitFactor === Infinity ? null : performance.profitFactor === 0 ? null : round(performance.profitFactor),
      sampleSize: trades.length,
      maxDailyLossViolation: discipline.violations.maxDailyLossViolation,
      profitTargetViolation: discipline.violations.profitTargetViolation,
      maxTradesPerDayViolation: discipline.violations.maxTradesPerDayViolation,
      riskPerTradeViolation: discipline.violations.riskPerTradeViolation,
      avgRiskDeviation: consistency.avgRiskDeviation === null ? null : round(consistency.avgRiskDeviation * 100, 1),
      extremeRiskEvents: consistency.extremeRiskEvents,
      planFollowRate: consistency.planFollowRate === null ? null : round(consistency.planFollowRate, 0),
    },
    thin: trades.length < 10,
  };
}
