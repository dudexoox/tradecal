import type { Trade } from "@/db/schema";
import type { EdgeScoreResult } from "./edge-score";
import { dayKey } from "./format";
import { effectiveTime, tradeR } from "./stats";

/**
 * FloAI, the trading coach.
 *
 * Two modes, chosen by the environment:
 *
 *   1. A model — set OPENAI_API_KEY or ANTHROPIC_API_KEY and the coach is a
 *      real conversation with the trader's own numbers as context.
 *   2. The built-in analyst — with no key configured, FloAI still answers,
 *      by reading the question and reporting what the numbers actually say.
 *
 * The context sent to a provider contains only the trader's own trades,
 * goals and routine. No credentials, no other users, no account secrets.
 */

export type FloaiProvider = "openai" | "anthropic" | "builtin";

export function floaiProvider(): FloaiProvider {
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return "builtin";
}

/** True when a model provider is configured. */
export function hasModelProvider(): boolean {
  return floaiProvider() !== "builtin";
}

export type FloaiContext = {
  accountName: string;
  currency: string;
  startingBalance: number;
  balance: number;
  netPnl: number;
  returnPct: number;
  totalTrades: number;
  winRate: number;
  profitFactor: number | null;
  expectancyR: number | null;
  avgR: number | null;
  maxDrawdownPct: number;
  tradingDays: number;
  bestSetup: { setup: string; pnl: number; winRate: number; trades: number } | null;
  worstSetup: { setup: string; pnl: number; winRate: number; trades: number } | null;
  bestDay: { key: string; pnl: number } | null;
  worstDay: { key: string; pnl: number } | null;
  longs: { trades: number; pnl: number; winRate: number };
  shorts: { trades: number; pnl: number; winRate: number };
  ruleCompletionPct: number | null;
  planFollowRate: number | null;
  edgeScore: number;
  edgeTier: string;
  disciplineViolations: number;
  dailyLossLimit: number;
  maxDailyProfit: number | null;
  maxTradesPerDay: number | null;
  maxRiskPerTrade: number | null;
  recentTrades: {
    symbol: string;
    direction: string;
    pnl: number;
    r: number | null;
    day: string;
    setup: string | null;
    planFollowed: boolean | null;
    setupQuality: string | null;
  }[];
};

/** Builds the block of context a provider (or the built-in analyst) reads. */
export function buildContext(input: {
  accountName: string;
  currency: string;
  startingBalance: number;
  trades: Trade[];
  edge: EdgeScoreResult;
  ruleCompletionPct: number | null;
  limits: {
    dailyLossLimit: number;
    maxDailyProfit: number | null;
    maxTradesPerDay: number | null;
    maxRiskPerTrade: number | null;
  };
}): FloaiContext {
  const { trades, edge, limits } = input;

  const wins = trades.filter((t) => t.pnl > 0).length;
  const netPnl = trades.reduce((sum, t) => sum + t.pnl, 0);
  const grossProfit = trades.reduce((sum, t) => sum + (t.pnl > 0 ? t.pnl : 0), 0);
  const grossLoss = trades.reduce((sum, t) => sum + (t.pnl < 0 ? -t.pnl : 0), 0);
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : null;

  const rs = trades.map(tradeR).filter((r): r is number => r !== null);
  const expectancyR = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;

  /* drawdown, measured from the running equity */
  let equity = input.startingBalance;
  let peak = equity;
  let maxDdPct = 0;
  for (const trade of [...trades].sort((a, b) => effectiveTime(a).getTime() - effectiveTime(b).getTime())) {
    equity += trade.pnl;
    if (equity > peak) peak = equity;
    if (peak > 0) maxDdPct = Math.max(maxDdPct, ((peak - equity) / peak) * 100);
  }

  const dayMap = new Map<string, number>();
  for (const trade of trades) {
    const key = dayKey(effectiveTime(trade));
    dayMap.set(key, (dayMap.get(key) ?? 0) + trade.pnl);
  }
  const days = [...dayMap.entries()].map(([key, pnl]) => ({ key, pnl }));
  const bestDay = days.length ? days.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null;
  const worstDay = days.length ? days.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null;

  const setupMap = new Map<string, { pnl: number; trades: number; wins: number }>();
  for (const trade of trades) {
    const key = trade.setup?.trim();
    if (!key) continue;
    const group = setupMap.get(key) ?? { pnl: 0, trades: 0, wins: 0 };
    group.pnl += trade.pnl;
    group.trades += 1;
    if (trade.pnl > 0) group.wins += 1;
    setupMap.set(key, group);
  }
  const setupRows = [...setupMap.entries()].map(([setup, group]) => ({
    setup,
    pnl: Math.round(group.pnl * 100) / 100,
    winRate: group.trades ? (group.wins / group.trades) * 100 : 0,
    trades: group.trades,
  }));
  const bestSetup = setupRows.length
    ? setupRows.reduce((a, b) => (b.pnl > a.pnl ? b : a))
    : null;
  const worstSetup = setupRows.length
    ? setupRows.reduce((a, b) => (b.pnl < a.pnl ? b : a))
    : null;

  const side = (direction: "long" | "short") => {
    const sideTrades = trades.filter((t) => t.direction === direction);
    const sideWins = sideTrades.filter((t) => t.pnl > 0).length;
    return {
      trades: sideTrades.length,
      pnl: Math.round(sideTrades.reduce((sum, t) => sum + t.pnl, 0) * 100) / 100,
      winRate: sideTrades.length ? (sideWins / sideTrades.length) * 100 : 0,
    };
  };

  const recent = [...trades]
    .sort((a, b) => effectiveTime(b).getTime() - effectiveTime(a).getTime())
    .slice(0, 12)
    .map((trade) => ({
      symbol: trade.symbol,
      direction: trade.direction,
      pnl: trade.pnl,
      r: tradeR(trade),
      day: dayKey(effectiveTime(trade)),
      setup: trade.setup,
      planFollowed: trade.planFollowed,
      setupQuality: trade.setupQuality,
    }));

  const disciplineViolations =
    edge.counters.maxDailyLossViolation +
    edge.counters.profitTargetViolation +
    edge.counters.maxTradesPerDayViolation +
    edge.counters.riskPerTradeViolation;

  return {
    accountName: input.accountName,
    currency: input.currency,
    startingBalance: input.startingBalance,
    balance: Math.round((input.startingBalance + netPnl) * 100) / 100,
    netPnl: Math.round(netPnl * 100) / 100,
    returnPct: input.startingBalance > 0 ? (netPnl / input.startingBalance) * 100 : 0,
    totalTrades: trades.length,
    winRate: trades.length ? (wins / trades.length) * 100 : 0,
    profitFactor: profitFactor === null ? null : Math.round(profitFactor * 100) / 100,
    expectancyR: expectancyR === null ? null : Math.round(expectancyR * 100) / 100,
    avgR: rs.length ? Math.round((rs.reduce((a, b) => a + b, 0) / rs.length) * 100) / 100 : null,
    maxDrawdownPct: Math.round(maxDdPct * 10) / 10,
    tradingDays: dayMap.size,
    bestSetup,
    worstSetup,
    bestDay,
    worstDay,
    longs: side("long"),
    shorts: side("short"),
    ruleCompletionPct: input.ruleCompletionPct,
    planFollowRate: edge.counters.planFollowRate,
    edgeScore: edge.score,
    edgeTier: edge.tier.label,
    disciplineViolations,
    dailyLossLimit: limits.dailyLossLimit,
    maxDailyProfit: limits.maxDailyProfit,
    maxTradesPerDay: limits.maxTradesPerDay,
    maxRiskPerTrade: limits.maxRiskPerTrade,
    recentTrades: recent,
  };
}

/** The context as a compact block of text for the model. */
export function contextToPrompt(context: FloaiContext): string {
  const money = (value: number) => `${value.toFixed(2)} ${context.currency}`;
  const lines = [
    "TRADER CONTEXT (their own journal data — answer from this, never invent numbers):",
    `Account: ${context.accountName}. Balance ${money(context.balance)} (started at ${money(context.startingBalance)}).`,
    `Net P&L ${money(context.netPnl)} (${context.returnPct.toFixed(1)}%) over ${context.totalTrades} trades across ${context.tradingDays} trading days.`,
    `Win rate ${context.winRate.toFixed(1)}%. Profit factor ${context.profitFactor ?? "n/a"}. Expectancy ${context.expectancyR ?? "n/a"}R per trade. Avg ${context.avgR ?? "n/a"}R. Max drawdown ${context.maxDrawdownPct}%.`,
    `Edge Score ${context.edgeScore}/100 — ${context.edgeTier}. Discipline violations: ${context.disciplineViolations}.`,
    context.planFollowRate === null
      ? "Plan-follow rate: not measured yet."
      : `Plan-follow rate ${context.planFollowRate}%.`,
    context.ruleCompletionPct === null
      ? "Routine rule completion: not measured yet."
      : `Routine rule completion ${context.ruleCompletionPct}%.`,
    `Longs: ${context.longs.trades} trades, ${money(context.longs.pnl)}, ${context.longs.winRate.toFixed(0)}% win rate. Shorts: ${context.shorts.trades} trades, ${money(context.shorts.pnl)}, ${context.shorts.winRate.toFixed(0)}% win rate.`,
    context.bestSetup
      ? `Best setup: ${context.bestSetup.setup} (${money(context.bestSetup.pnl)}, ${context.bestSetup.winRate.toFixed(0)}% win rate). Worst setup: ${context.worstSetup?.setup ?? "n/a"} (${money(context.worstSetup?.pnl ?? 0)}).`
      : "No setups recorded yet.",
    `Guardrails: daily loss ${money(context.dailyLossLimit)}, daily profit cap ${context.maxDailyProfit === null ? "not set" : money(context.maxDailyProfit)}, max trades/day ${context.maxTradesPerDay ?? "not set"}, fixed risk ${context.maxRiskPerTrade === null ? "not set" : money(context.maxRiskPerTrade)}.`,
    "Recent trades:",
    ...context.recentTrades.map(
      (trade) =>
        `- ${trade.day} ${trade.symbol} ${trade.direction} ${money(trade.pnl)}${trade.r === null ? "" : ` (${trade.r.toFixed(2)}R)`}` +
        `${trade.setup ? ` setup=${trade.setup}` : ""}${trade.planFollowed === null ? "" : trade.planFollowed ? " followed-plan" : " broke-plan"}` +
        `${trade.setupQuality ? ` setup=${trade.setupQuality}` : ""}`,
    ),
  ];
  return lines.join("\n");
}

/* ------------------------------- the providers ------------------------------- */

export type FloaiMessage = { role: "user" | "assistant"; content: string };

const SYSTEM_PROMPT = `You are FloAI, a trading coach inside a journal app.

Rules:
- Answer only from the trader's context. If the context does not contain the answer, say so and tell them what to log instead.
- Be concrete and specific: use their numbers, their setups, their dates.
- Do not promise results, do not tell them to risk more, and do not suggest a trade they should take.
- Focus on behaviour: plans followed, rules kept, risk size, revenge trading, overtrading.
- Be brief. Three to six sentences, or a short list. No preamble, no filler encouragement.
- Speak plainly, like a coach who has read their journal and is telling them the truth.`;

/** Calls the configured model provider. Returns null when the call fails. */
export async function modelReply(messages: FloaiMessage[], context: FloaiContext): Promise<string | null> {
  const provider = floaiProvider();
  const prompt = contextToPrompt(context);
  const conversation = messages.map((message) => `${message.role === "user" ? "Trader" : "Coach"}: ${message.content}`);

  try {
    if (provider === "openai") {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.FLOAI_MODEL ?? "gpt-4o-mini",
          temperature: 0.4,
          max_tokens: 700,
          messages: [
            { role: "system", content: `${SYSTEM_PROMPT}\n\n${prompt}` },
            ...conversation.map((line) => ({
              role: line.startsWith("Trader:") ? "user" : "assistant",
              content: line.replace(/^(Trader|Coach):\s*/, ""),
            })),
          ],
        }),
      });
      if (!response.ok) return null;
      const payload = await response.json();
      const text = payload?.choices?.[0]?.message?.content;
      return typeof text === "string" && text.trim() ? text.trim() : null;
    }

    if (provider === "anthropic") {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.FLOAI_MODEL ?? "claude-3-5-haiku-latest",
          max_tokens: 700,
          system: `${SYSTEM_PROMPT}\n\n${prompt}`,
          messages: conversation.map((line) => ({
            role: line.startsWith("Trader:") ? "user" : "assistant",
            content: line.replace(/^(Trader|Coach):\s*/, ""),
          })),
        }),
      });
      if (!response.ok) return null;
      const payload = await response.json();
      const block = payload?.content?.find?.((part: { type?: string }) => part.type === "text");
      return typeof block?.text === "string" && block.text.trim() ? block.text.trim() : null;
    }
  } catch {
    return null;
  }

  return null;
}

/* ---------------------------- the built-in analyst --------------------------- */

function pct(value: number) {
  return `${value.toFixed(1)}%`;
}

function money(context: FloaiContext, value: number) {
  return `${value.toFixed(2)} ${context.currency}`;
}

/**
 * The answer when no model is configured: the coach reads the question and
 * reports what the numbers actually say.
 */
export function builtinReply(question: string, context: FloaiContext): string {
  const q = question.toLowerCase();

  if (/expectancy|expectancy|average|avg r|per trade/.test(q)) {
    if (context.expectancyR === null)
      return "I cannot measure expectancy yet — add a stop loss or a planned risk to your trades and R becomes available.";
    return `Your expectancy is ${context.expectancyR.toFixed(2)}R per trade across ${context.totalTrades} trades. ${
      context.expectancyR > 0.2
        ? "That is positive: the average trade pays for itself."
        : context.expectancyR > 0
          ? "That is positive but thin — a small change in win rate would erase it."
          : "That is negative: on average each trade loses more than it risks. The edge, not the size, is the problem."
    } With a win rate of ${pct(context.winRate)} and a profit factor of ${context.profitFactor ?? "n/a"}, ${
      context.expectancyR > 0 ? "the numbers work together." : "the numbers agree with each other — both point the same way."
    }`;
  }

  if (/risk|position|size|sizing|stop/.test(q)) {
    if (context.maxRiskPerTrade === null)
      return "You have not set a fixed risk per trade yet. Set it in Guardrails — it is the one number that makes every other decision easier, and the Edge Score measures how steadily you keep it.";
    const breaches = context.disciplineViolations;
    return `Your fixed risk is ${money(context, context.maxRiskPerTrade)} per trade. ${
      breaches === 0
        ? "You have respected the limits on every trade so far, which is rarer than it sounds."
        : `You have ${breaches} discipline ${breaches === 1 ? "violation" : "violations"} on record. Each one is a trade taken when the rules said not to — those usually cost more than the setup would have won.`
    } ${
      context.maxDrawdownPct > 0
        ? `Your largest drawdown so far is ${pct(context.maxDrawdownPct)}.`
        : ""
    }`;
  }

  if (/loss|losing|drawdown|down/.test(q)) {
    return `Your largest drawdown is ${pct(context.maxDrawdownPct)}, and your worst day is ${
      context.worstDay ? money(context, context.worstDay.pnl) : "not recorded yet"
    }. Your best day is ${context.bestDay ? money(context, context.bestDay.pnl) : "not recorded yet"}. ${
      context.worstSetup
        ? `The setup that costs you the most is “${context.worstSetup.setup}” at ${money(context, context.worstSetup.pnl)}.`
        : "No setups are recorded yet, so I cannot point at the pattern."
    } The thing to look for is not which trade lost — it is what was different in the ten minutes before it.`;
  }

  if (/plan|strategy|setup|edge/.test(q)) {
    const planNote =
      context.planFollowRate === null
        ? "You have not marked your trades as followed or not, so I cannot measure whether you stick to your plan. That is the single most useful thing you could add."
        : `You follow your plan on ${context.planFollowRate}% of the trades you have reviewed.`;
    return `${planNote} ${
      context.bestSetup
        ? `Your strongest setup is “${context.bestSetup.setup}” (${money(context, context.bestSetup.pnl)}, ${pct(context.bestSetup.winRate)} win rate); your weakest is “${context.worstSetup?.setup ?? "n/a"}” (${money(context, context.worstSetup?.pnl ?? 0)}).`
        : ""
    } Your Edge Score is ${context.edgeScore}/100 — ${context.edgeTier}. ${
      context.edgeScore >= 70
        ? "That is a strong score; the work now is protecting it, not chasing more."
        : context.edgeScore >= 50
          ? "That is a developing score. The fastest way up is consistency, not a new idea."
          : "That score says the behaviour is unstable. Fix the rules you already have before adding another one."
    }`;
  }

  if (/win rate|winrate|wins|losses/.test(q)) {
    return `Your win rate is ${pct(context.winRate)} across ${context.totalTrades} trades, with a profit factor of ${
      context.profitFactor ?? "n/a"
    } and an expectancy of ${context.expectancyR === null ? "n/a" : `${context.expectancyR.toFixed(2)}R`}. ${
      context.winRate >= 55
        ? "That is a healthy win rate. Protect it by not letting a good day make you take a worse trade."
        : context.winRate >= 40
          ? "That is a normal win rate for a trend or breakout approach — it only works with a payoff above 1:1. Check that your reward-to-risk really is what you planned."
          : "That is a low win rate. It is fine with a big payoff, and fatal without one. If the average R is under 1, the numbers do not work yet."
    }`;
  }

  if (/discipline|streak|consistent|consistency|routine|rule/.test(q)) {
    return `Your Edge Score is ${context.edgeScore}/100 — ${context.edgeTier}. ${
      context.disciplineViolations === 0
        ? "No discipline violations on record: every trade was taken inside your limits."
        : `${context.disciplineViolations} discipline ${context.disciplineViolations === 1 ? "violation" : "violations"} on record.`
    } ${
      context.ruleCompletionPct === null
        ? "Routine completion is not measured yet — tick the rules in Routine and I can tell you whether the checklist is the thing that is missing."
        : `You complete ${pct(context.ruleCompletionPct)} of your routine rules.`
    } ${
      context.planFollowRate === null
        ? "Marking trades as followed (or not) in the trade review would let me measure consistency properly."
        : `You follow your plan on ${context.planFollowRate}% of reviewed trades.`
    }`;
  }

  if (/news|calendar|event/.test(q)) {
    return "I do not have the economic calendar inside a conversation yet. Open the News tab for the releases on your watchlist, and set a news block in Guardrails if you want new trades stopped automatically around them.";
  }

  if (/account|balance|profit|p&l|pnl|money/.test(q)) {
    return `Your balance is ${money(context, context.balance)}, up ${money(context, context.netPnl)} (${pct(
      context.returnPct,
    )}) from ${money(context, context.startingBalance)}. That is ${context.totalTrades} trades over ${
      context.tradingDays
    } trading days. ${
      context.bestSetup
        ? `The best contributor is “${context.bestSetup.setup}” at ${money(context, context.bestSetup.pnl)}.`
        : ""
    } ${
      context.worstSetup && context.worstSetup.pnl < 0
        ? `The worst is “${context.worstSetup.setup}” at ${money(context, context.worstSetup.pnl)}.`
        : ""
    }`;
  }

  /* The general answer: a short, honest summary. */
  return `Here is where you actually are.

${context.totalTrades} trades, ${money(context, context.netPnl)} net (${pct(context.returnPct)}), ${pct(
    context.winRate,
  )} win rate, expectancy ${
    context.expectancyR === null ? "not measurable yet" : `${context.expectancyR.toFixed(2)}R`
  }. Edge Score ${context.edgeScore}/100 — ${context.edgeTier}.

${
  context.disciplineViolations > 0
    ? `The clearest thing to fix is discipline: ${context.disciplineViolations} ${
        context.disciplineViolations === 1 ? "trade was" : "trades were"
      } taken outside your limits. That is worth more than any new setup.`
    : "Your limits are being respected, which is the foundation everything else is built on."
} ${
  context.planFollowRate !== null && context.planFollowRate < 70
    ? `You only follow your plan on ${context.planFollowRate}% of reviewed trades — that is where the next improvement is.`
    : "Keep the routine, keep the risk fixed, and let the sample grow."
}`;
}

/** The answer, from whichever provider is available. */
export async function coachReply(question: string, messages: FloaiMessage[], context: FloaiContext) {
  const model = await modelReply(messages, context);
  if (model) return { reply: model, source: floaiProvider() as "openai" | "anthropic" };
  return { reply: builtinReply(question, context), source: "builtin" as const };
}

/* --------------------------------- insights -------------------------------- */

export type Insight = {
  key: string;
  title: string;
  body: string;
  severity: "good" | "watch" | "fix";
};

/**
 * The insights panel: the same analysis the coach uses, written as a short
 * list. It always works, with or without a model provider.
 */
export function buildInsights(context: FloaiContext, edge: EdgeScoreResult): Insight[] {
  const insights: Insight[] = [];

  if (context.disciplineViolations > 0) {
    insights.push({
      key: "discipline",
      title: `${context.disciplineViolations} ${context.disciplineViolations === 1 ? "trade broke" : "trades broke"} your rules`,
      body: `Each of those was opened after a limit had already been reached. They are the cheapest thing on this list to stop — and the most expensive to keep.`,
      severity: "fix",
    });
  } else if (context.totalTrades > 0) {
    insights.push({
      key: "discipline-clean",
      title: "Every trade respected your limits",
      body: "No trade was opened past a loss limit, after a daily profit target, or over your trade count. This is the single strongest predictor of survival.",
      severity: "good",
    });
  }

  if (context.expectancyR !== null && context.expectancyR <= 0 && context.totalTrades >= 10) {
    insights.push({
      key: "expectancy",
      title: `Expectancy is ${context.expectancyR.toFixed(2)}R`,
      body: "The average trade does not pay for itself. Before changing the setup, check whether the loss is bigger than you planned or the win is being cut early.",
      severity: "fix",
    });
  } else if (context.expectancyR !== null && context.expectancyR > 0.2) {
    insights.push({
      key: "expectancy-good",
      title: `Expectancy is +${context.expectancyR.toFixed(2)}R per trade`,
      body: "The edge is real. The next job is protecting it — a lower size and a smaller daily target will do more for this account than a new idea.",
      severity: "good",
    });
  }

  if (context.planFollowRate === null) {
    insights.push({
      key: "plan-rate-missing",
      title: "You are not measuring plan compliance",
      body: "Mark each trade as followed (or not) in its review and the Edge Score can tell you whether the plan is the thing holding you back.",
      severity: "watch",
    });
  } else if (context.planFollowRate < 70) {
    insights.push({
      key: "plan-rate",
      title: `You follow your plan on ${context.planFollowRate}% of reviewed trades`,
      body: "The gap between the trades you take and the trades you planned is usually where the money leaks. Re-read the entry criteria before the session, not during it.",
      severity: "watch",
    });
  } else if (context.planFollowRate >= 85) {
    insights.push({
      key: "plan-rate-good",
      title: `You follow your plan on ${context.planFollowRate}% of trades`,
      body: "This is what consistency looks like. Keep the same checklist and the same risk while the sample grows.",
      severity: "good",
    });
  }

  if (context.worstSetup && context.worstSetup.pnl < 0 && context.worstSetup.trades >= 3) {
    insights.push({
      key: "worst-setup",
      title: `“${context.worstSetup.setup}” is costing you ${money(context, context.worstSetup.pnl)}`,
      body: `It has a ${pct(context.worstSetup.winRate)} win rate. Either it needs a condition it does not have yet, or it should stop being traded until it does.`,
      severity: "watch",
    });
  }

  if (context.bestSetup && context.bestSetup.pnl > 0 && context.bestSetup.trades >= 3) {
    insights.push({
      key: "best-setup",
      title: `“${context.bestSetup.setup}” is your strongest setup`,
      body: `${money(context, context.bestSetup.pnl)} at a ${pct(context.bestSetup.winRate)} win rate. Make sure you are taking it as often as it appears — most accounts under-trade their best setup and over-trade their worst.`,
      severity: "good",
    });
  }

  const longestSide = context.longs.trades >= context.shorts.trades ? "long" : "short";
  const weakestSide = context.longs.trades >= context.shorts.trades ? "short" : "long";
  const weakest = weakestSide === "long" ? context.longs : context.shorts;
  const strongest = longestSide === "long" ? context.longs : context.shorts;
  if (weakest.trades >= 5 && strongest.trades >= 5 && weakest.winRate < strongest.winRate - 10) {
    insights.push({
      key: "side-bias",
      title: `Your ${weakestSide} trades are much weaker`,
      body: `${weakestSide} trades win ${pct(weakest.winRate)} of the time against ${pct(
        strongest.winRate,
      )} for ${longestSide}. That is often a bias rather than a strategy — it is worth naming it before the next session.`,
      severity: "watch",
    });
  }

  if (edge.thin) {
    insights.push({
      key: "sample",
      title: "Your sample is still small",
      body: `Only ${context.totalTrades} trades so far. The score is honest about that — keep the risk small until the numbers mean something.`,
      severity: "watch",
    });
  }

  return insights.slice(0, 6);
}
