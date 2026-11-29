import { db } from "@/db";
import { newsArticles, newsMacro } from "@/db/schema";
import {
  MACRO_SERIES,
  alphaVantageKey,
  fetchHeadlines,
  fetchMacroSeries,
  type MacroPoint,
} from "./alphavantage";
import { desc } from "drizzle-orm";

/**
 * The Alpha Vantage cache.
 *
 * Alpha Vantage's free key allows 25 requests a day, so the answers are
 * stored and reused. An indicator is only fetched again once its cached
 * value is older than the refresh window, and the calls stop the moment the
 * daily allowance is used up — the page then serves what is already cached.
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
  const cached = await db.select().from(newsMacro);
  const cachedByIndicator = new Map(cached.map((row) => [row.indicator, row]));

  for (const series of MACRO_SERIES) {
    const row = cachedByIndicator.get(series.indicator);
    const skip = row ? (force ? isTooSoon(row.fetchedAt, now) : isFresh(row.fetchedAt, now)) : false;
    if (skip) {
      result.skipped += 1;
      continue;
    }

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

  /* Headlines are a premium function, so a free key simply has none. */
  const lastHeadlineFetch = await db
    .select({ fetchedAt: newsArticles.fetchedAt })
    .from(newsArticles)
    .orderBy(desc(newsArticles.fetchedAt))
    .limit(1);

  const headlineRow = lastHeadlineFetch[0];
  const headlineTooSoon = headlineRow ? isTooSoon(headlineRow.fetchedAt, now) : false;
  const headlines = headlineTooSoon ? null : await fetchHeadlines(key, HEADLINE_LIMIT);
  if (headlines && headlines.length > 0) {
    /* The feed is replaced wholesale, so an article that fell out of the window goes too. */
    await db.delete(newsArticles);

    await db
      .insert(newsArticles)
      .values(
        headlines.map((headline) => ({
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

    result.headlines = headlines.length;
  } else if (headlines) {
    /* The call went out and the provider had nothing for this key. */
    result.headlinesUnavailable = true;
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
