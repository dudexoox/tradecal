import { db } from "@/db";
import { newsArticles, newsMacro, newsProviderState } from "@/db/schema";
import {
  MACRO_SERIES,
  alphaVantageKey,
  fetchHeadlines,
  fetchMacroSeries,
  type MacroPoint,
} from "./alphavantage";
import { desc, eq } from "drizzle-orm";

/**
 * The Alpha Vantage cache.
 *
 * Alpha Vantage's free key allows 25 requests a day, so the answers are
 * stored and reused and the calls are counted. An indicator is only fetched
 * again once its cached value is older than the refresh window, and the
 * provider is not asked at all once the daily allowance is used up — the page
 * then serves what is already cached.
 */

/** How long a cached value is good for, in minutes. */
const MAX_AGE_MINUTES = Number(process.env.NEWS_FEED_MAX_AGE_MINUTES ?? 720);

/**
 * The shortest gap between two fetches of the same value, in minutes.
 *
 * It stops a burst of page views — or an impatient click on "Refresh" — from
 * spending the daily allowance.
 */
const MIN_GAP_MINUTES = 15;

/**
 * The requests allowed in one day.
 *
 * The free key allows 25, so the default leaves a little room. A key on a
 * paid plan is given a much larger allowance once the provider has shown it
 * can deliver headlines.
 */
const FREE_DAILY_BUDGET = Number(process.env.NEWS_FEED_DAILY_BUDGET ?? 24);
const PREMIUM_DAILY_BUDGET = Number(process.env.NEWS_FEED_DAILY_BUDGET_PREMIUM ?? 480);

/** How long to wait before asking again after the allowance ran out, in minutes. */
const RATE_LIMIT_BACKOFF_MINUTES = 60;

/** How many values are kept for each indicator. */
const HISTORY_POINTS = 12;

/** How many headlines are kept. */
const HEADLINE_LIMIT = 20;

export type MacroSnapshot = {
  indicator: string;
  title: string;
  currency: string;
  impact: string;
  unit: string | null;
  latestDate: string | null;
  latestValue: number | null;
  previousDate: string | null;
  previousValue: number | null;
  history: MacroPoint[];
  /** When the provider was last asked. */
  fetchedAt: Date;
};

export type HeadlineSnapshot = {
  id: number;
  title: string;
  summary: string;
  url: string;
  source: string;
  publishedAt: Date;
  sentiment: number | null;
  sentimentLabel: string | null;
  tickers: string[];
  topics: string[];
  /** When the provider was last asked. */
  fetchedAt: Date;
};

/** What the provider answered the last time it was asked for headlines. */
export type HeadlineStatus = {
  /** "ok" when the provider delivers headlines, "unavailable" on the free plan. */
  state: "unknown" | "ok" | "unavailable" | "rate_limited";
  /** When the provider was last asked. */
  at: Date | null;
};

export type RefreshResult = {
  /** The indicators that were fetched. */
  refreshed: number;
  /** The indicators that were already fresh enough. */
  skipped: number;
  /** True when the daily allowance ran out. */
  limited: boolean;
  /** True when the key is on the free tier and cannot deliver headlines. */
  headlinesUnavailable: boolean;
  /** The headlines that were stored. */
  headlines: number;
};

/* ----------------------------- provider state ------------------------------ */

/** How much of the daily allowance has been used. */
type DailyState = {
  /** The day the count belongs to, as YYYY-MM-DD in UTC. */
  day: string;
  /** The requests made so far. */
  used: number;
};

/** What the provider said the last time it was asked for headlines. */
type HeadlineState = {
  state: HeadlineStatus["state"];
  /** When it was asked, as an ISO timestamp. */
  at: string;
};

/** Reads one of the provider's own entries. */
async function readState<T>(key: string): Promise<T | null> {
  const rows = await db
    .select()
    .from(newsProviderState)
    .where(eq(newsProviderState.key, key))
    .limit(1);
  const raw = rows[0]?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Writes one of the provider's own entries. */
async function writeState(key: string, value: unknown): Promise<void> {
  const json = JSON.stringify(value);
  await db
    .insert(newsProviderState)
    .values({ key, value: json, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: newsProviderState.key,
      set: { value: json, updatedAt: new Date() },
    });
}

/** Today, as YYYY-MM-DD in UTC. */
function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/* ------------------------------- the cache --------------------------------- */

/** The cached indicators, in the order they are shown. */
export async function getMacroSnapshot(): Promise<MacroSnapshot[]> {
  const rows = await db.select().from(newsMacro);
  const byIndicator = new Map(rows.map((row) => [row.indicator, row]));

  return MACRO_SERIES.flatMap((series) => {
    const row = byIndicator.get(series.indicator);
    if (!row) return [];
    return [
      {
        indicator: row.indicator,
        title: row.title,
        currency: row.currency,
        impact: row.impact,
        unit: row.unit,
        latestDate: row.latestDate,
        latestValue: row.latestValue,
        previousDate: row.previousDate,
        previousValue: row.previousValue,
        history: Array.isArray(row.history) ? row.history : [],
        fetchedAt: row.fetchedAt,
      },
    ];
  });
}

/** The cached headlines, newest first. */
export async function getHeadlines(limit = HEADLINE_LIMIT): Promise<HeadlineSnapshot[]> {
  const rows = await db
    .select()
    .from(newsArticles)
    .orderBy(desc(newsArticles.publishedAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    summary: row.summary ?? "",
    url: row.url,
    source: row.source ?? "Alpha Vantage",
    publishedAt: row.publishedAt,
    sentiment: row.sentiment,
    sentimentLabel: row.sentimentLabel,
    tickers: Array.isArray(row.tickers) ? row.tickers : [],
    topics: Array.isArray(row.topics) ? row.topics : [],
    fetchedAt: row.fetchedAt,
  }));
}

/** What the provider said the last time it was asked for headlines. */
export async function getHeadlineStatus(): Promise<HeadlineStatus> {
  const state = await readState<HeadlineState>("headlines");
  if (!state) return { state: "unknown", at: null };
  const at = state.at ? new Date(state.at) : null;
  return {
    state: state.state ?? "unknown",
    at: at && !Number.isNaN(at.getTime()) ? at : null,
  };
}

/** True when the cached value is still within the refresh window. */
function isFresh(fetchedAt: Date, now: Date): boolean {
  const ageMinutes = (now.getTime() - fetchedAt.getTime()) / 60_000;
  return ageMinutes < MAX_AGE_MINUTES;
}

/** True when the value was fetched so recently that it should be left alone. */
function isTooSoon(fetchedAt: Date, now: Date): boolean {
  const ageMinutes = (now.getTime() - fetchedAt.getTime()) / 60_000;
  return ageMinutes < MIN_GAP_MINUTES;
}

/** Only one refresh runs at a time, so a burst of views cannot double-fetch. */
let running: Promise<RefreshResult> | null = null;

/**
 * Fetches whatever is stale from Alpha Vantage and stores it.
 *
 * Nothing is fetched when the key is missing or when everything is still
 * fresh, so the page can call this on every visit without spending the
 * daily allowance.
 */
export function refreshAlphaVantage(force = false): Promise<RefreshResult> {
  if (running) return running;
  running = doRefresh(force).finally(() => {
    running = null;
  });
  return running;
}

async function doRefresh(force: boolean): Promise<RefreshResult> {
  const result: RefreshResult = {
    refreshed: 0,
    skipped: 0,
    limited: false,
    headlinesUnavailable: false,
    headlines: 0,
  };

  const key = alphaVantageKey();
  if (!key) return result;

  const now = new Date();

  /* The allowance belongs to the key, so it is counted for everyone at once. */
  const daily = (await readState<DailyState>("daily")) ?? { day: utcDay(now), used: 0 };
  if (daily.day !== utcDay(now)) {
    daily.day = utcDay(now);
    daily.used = 0;
    await writeState("daily", daily);
  }

  const headlineState = await readState<HeadlineState>("headlines");
  const tier = headlineState?.state === "ok" ? "premium" : "free";
  const budget = tier === "premium" ? PREMIUM_DAILY_BUDGET : FREE_DAILY_BUDGET;

  /** True when another request may go out. */
  const hasAllowance = () => daily.used < budget;

  /** Counts one request against the allowance. */
  const spend = async () => {
    daily.used += 1;
    await writeState("daily", daily);
  };

  const cached = await db.select().from(newsMacro);
  const cachedByIndicator = new Map(cached.map((row) => [row.indicator, row]));

  for (const series of MACRO_SERIES) {
    const row = cachedByIndicator.get(series.indicator);
    const skip = row ? (force ? isTooSoon(row.fetchedAt, now) : isFresh(row.fetchedAt, now)) : false;
    if (skip) {
      result.skipped += 1;
      continue;
    }

    if (!hasAllowance()) {
      result.limited = true;
      break;
    }

    await spend();
    const response = await fetchMacroSeries(series, key);
    if (!response.ok || !response.points || response.points.length === 0) {
      if (response.failure === "rate_limit") {
        result.limited = true;
        break;
      }
      if (response.failure === "premium") continue;
      continue;
    }

    const [latest, previous] = response.points;
    await db
      .insert(newsMacro)
      .values({
        indicator: series.indicator,
        title: series.title,
        currency: series.currency,
        impact: series.impact,
        unit: response.unit ?? null,
        latestDate: latest.date,
        latestValue: latest.value,
        previousDate: previous?.date ?? null,
        previousValue: previous?.value ?? null,
        history: response.points.slice(0, HISTORY_POINTS),
        fetchedAt: now,
      })
      .onConflictDoUpdate({
        target: newsMacro.indicator,
        set: {
          title: series.title,
          currency: series.currency,
          impact: series.impact,
          unit: response.unit ?? null,
          latestDate: latest.date,
          latestValue: latest.value,
          previousDate: previous?.date ?? null,
          previousValue: previous?.value ?? null,
          history: response.points.slice(0, HISTORY_POINTS),
          fetchedAt: now,
        },
      });

    result.refreshed += 1;
  }

  /*
   * Headlines are a premium function, so a free key has none.
   *
   * The answer is remembered so the provider is not asked again on every page
   * view — a free key would spend its whole allowance on one request each.
   */
  const headlineAge = headlineState?.at
    ? (now.getTime() - new Date(headlineState.at).getTime()) / 60_000
    : Infinity;
  const headlineDue = !headlineState
    ? true
    : headlineState.state === "ok"
      ? headlineAge >= MIN_GAP_MINUTES
      : headlineState.state === "rate_limited"
        ? headlineAge >= RATE_LIMIT_BACKOFF_MINUTES
        : headlineAge >= MAX_AGE_MINUTES;

  if (!headlineDue) {
    result.headlinesUnavailable = headlineState?.state === "unavailable";
    return result;
  }

  if (!hasAllowance()) {
    result.limited = true;
    return result;
  }

  await spend();
  const answer = await fetchHeadlines(key, HEADLINE_LIMIT);
  const at = now.toISOString();

  if (answer.failure === "rate_limit") {
    await writeState("headlines", { state: "rate_limited", at } satisfies HeadlineState);
    result.limited = true;
    return result;
  }

  if (answer.failure) {
    /* The free plan cannot deliver headlines; there is no point asking again soon. */
    await writeState("headlines", { state: "unavailable", at } satisfies HeadlineState);
    result.headlinesUnavailable = true;
    return result;
  }

  await writeState("headlines", { state: "ok", at } satisfies HeadlineState);

  if (answer.headlines.length > 0) {
    /* The feed is replaced wholesale, so an article that fell out of the window goes too. */
    await db.delete(newsArticles);

    await db
      .insert(newsArticles)
      .values(
        answer.headlines.map((headline) => ({
          url: headline.url,
          title: headline.title,
          summary: headline.summary || null,
          source: headline.source,
          publishedAt: headline.publishedAt,
          sentiment: headline.sentiment,
          sentimentLabel: headline.sentimentLabel,
          tickers: headline.tickers,
          topics: headline.topics,
          fetchedAt: now,
        })),
      )
      .onConflictDoNothing();

    result.headlines = answer.headlines.length;
  }

  return result;
}

/** True when the provider is configured at all. */
export function providerConfigured(): boolean {
  return alphaVantageKey() !== null;
}

/** The name of the provider shown in the UI. */
export function providerName(): string {
  return "Alpha Vantage";
}
