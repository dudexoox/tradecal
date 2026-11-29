import type { NewsImpact } from "@/db/schema";

/**
 * The Alpha Vantage provider.
 *
 * Alpha Vantage publishes the US macro indicators as JSON:
 *
 *   https://www.alphavantage.co/query?function=CPI&apikey=...
 *
 * The response always has the same shape:
 *
 *   {
 *     "name": "Consumer Price Index for all Urban Consumers",
 *     "interval": "monthly",
 *     "unit": "index 1982-1984=100",
 *     "data": [ { "date": "2026-10-01", "value": "337.511" }, ... ]
 *   }
 *
 * Two things to keep in mind:
 *
 *   - The date is the *period* the value belongs to, not the day it was
 *     published. The series is US-only and always trails the latest release.
 *   - The free key allows 25 requests a day and one request a second, so the
 *     calls are paced and the answers cached — see news-sync.ts.
 */

/** One indicator Alpha Vantage publishes. */
export type MacroSeries = {
  /** The key the value is cached under. */
  indicator: string;
  /** The Alpha Vantage function that returns it. */
  fn: string;
  /** The name shown on the calendar. */
  title: string;
  currency: string;
  impact: NewsImpact;
  /** Extra query parameters the function needs. */
  params?: Record<string, string>;
};

/** The macro indicators a forex trader actually watches. */
export const MACRO_SERIES: MacroSeries[] = [
  {
    indicator: "cpi",
    fn: "CPI",
    title: "Consumer Price Index",
    currency: "USD",
    impact: "high",
  },
  {
    indicator: "nfp",
    fn: "NONFARM_PAYROLL",
    title: "Nonfarm Payrolls",
    currency: "USD",
    impact: "high",
  },
  {
    indicator: "unemployment",
    fn: "UNEMPLOYMENT",
    title: "Unemployment Rate",
    currency: "USD",
    impact: "medium",
  },
  {
    indicator: "retail_sales",
    fn: "RETAIL_SALES",
    title: "Retail Sales",
    currency: "USD",
    impact: "medium",
  },
  {
    indicator: "fed_funds",
    fn: "FEDERAL_FUNDS_RATE",
    title: "Effective Federal Funds Rate",
    currency: "USD",
    impact: "high",
  },
  {
    indicator: "treasury_10y",
    fn: "TREASURY_YIELD",
    title: "10-Year Treasury Yield",
    currency: "USD",
    impact: "medium",
    params: { interval: "daily", maturity: "10year" },
  },
];

/** One published value. */
export type MacroPoint = {
  /** The period the value belongs to, as YYYY-MM-DD. */
  date: string;
  value: number;
};

/** Why a call did not return data. */
export type AvFailure = "premium" | "rate_limit" | "unavailable";

export type AvSeriesResult = {
  ok: boolean;
  /** Set when the call failed. */
  failure?: AvFailure;
  /** The name Alpha Vantage gives the series. */
  name?: string;
  /** The unit the values are in. */
  unit?: string | null;
  /** The values, newest first. */
  points?: MacroPoint[];
};

/** A news headline. Only available on a premium key. */
export type AvHeadline = {
  title: string;
  summary: string;
  url: string;
  source: string;
  publishedAt: Date;
  /** -1 (negative) to 1 (positive). */
  sentiment: number | null;
  sentimentLabel: string | null;
  tickers: string[];
  topics: string[];
};

/** The configured key, or null when Alpha Vantage is not set up. */
export function alphaVantageKey(): string | null {
  const key = process.env.ALPHAVANTAGE_API_KEY?.trim();
  return key ? key : null;
}

/** True when Alpha Vantage is configured. */
export function alphaVantageConfigured(): boolean {
  return alphaVantageKey() !== null;
}

const BASE_URL = "https://www.alphavantage.co/query";

/** The free key allows one request a second. */
const REQUEST_SPACING_MS = 1200;

let lastCallAt = 0;

/** Waits until the next request may go out, so the free tier stays happy. */
async function pace(): Promise<void> {
  const wait = lastCallAt + REQUEST_SPACING_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCallAt = Date.now();
}

/**
 * Reads the reason a response has no data.
 *
 * Alpha Vantage answers with 200 and a note when a function is premium or
 * when the daily allowance is used up, so the body is the only clue.
 */
function readFailure(payload: Record<string, unknown>): AvFailure | null {
  const message = [payload.Note, payload.Information, payload["Error Message"]].find(
    (value): value is string => typeof value === "string",
  );
  if (!message) return null;

  /* The rate-limit note also mentions premium plans, so it is checked first. */
  if (/rate limit|requests per day|per second|standard api rate/i.test(message)) return "rate_limit";
  if (/premium/i.test(message)) return "premium";
  return "unavailable";
}

/** Pulls the series out of an Alpha Vantage response. */
function readSeries(payload: Record<string, unknown>): AvSeriesResult {
  const failure = readFailure(payload);
  if (failure) return { ok: false, failure };

  const raw = payload.data;
  if (!Array.isArray(raw)) return { ok: false, failure: "unavailable" };

  const points: MacroPoint[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const date = typeof record.date === "string" ? record.date.slice(0, 10) : "";
    const value = Number(record.value);
    /* FRED writes "." for a period with no value. */
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(value)) continue;
    points.push({ date, value });
  }

  /* Alpha Vantage returns the newest period first, but the order is not promised. */
  points.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    ok: true,
    name: typeof payload.name === "string" ? payload.name : undefined,
    unit: typeof payload.unit === "string" ? payload.unit : null,
    points,
  };
}

/** Fetches one indicator. */
export async function fetchMacroSeries(series: MacroSeries, key: string): Promise<AvSeriesResult> {
  const url = new URL(BASE_URL);
  url.searchParams.set("function", series.fn);
  url.searchParams.set("apikey", key);
  for (const [name, value] of Object.entries(series.params ?? {})) {
    url.searchParams.set(name, value);
  }

  await pace();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!response.ok) return { ok: false, failure: "unavailable" };

    const payload = (await response.json()) as Record<string, unknown>;
    return readSeries(payload);
  } catch {
    return { ok: false, failure: "unavailable" };
  }
}

/** "20261129T120000" → the moment it names, in UTC. */
function parseAvTimestamp(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?$/.exec(raw.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second ?? "0"),
    ),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The headlines the provider published, and why a call came back empty. */
export type AvHeadlineResult = {
  ok: boolean;
  /** Set when the call failed. */
  failure?: AvFailure;
  headlines: AvHeadline[];
};

/**
 * Fetches the latest headlines.
 *
 * The news and sentiment endpoint is a premium function, so this comes back
 * empty on a free key — the macro data above still works there. The reason is
 * reported back so the caller can stop asking.
 */
export async function fetchHeadlines(key: string, limit = 20): Promise<AvHeadlineResult> {
  const url = new URL(BASE_URL);
  url.searchParams.set("function", "NEWS_SENTIMENT");
  url.searchParams.set("sort", "LATEST");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("apikey", key);

  await pace();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!response.ok) return { ok: false, failure: "unavailable", headlines: [] };
    const payload = (await response.json()) as Record<string, unknown>;
    const failure = readFailure(payload);
    if (failure) return { ok: false, failure, headlines: [] };

    const feed = payload.feed;
    if (!Array.isArray(feed)) return { ok: true, headlines: [] };

    const headlines: AvHeadline[] = [];
    for (const item of feed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title.trim() : "";
      const link = typeof record.url === "string" ? record.url.trim() : "";
      const publishedAt = parseAvTimestamp(record.time_published);
      if (!title || !link || !publishedAt) continue;

      const overall =
        record.overall_sentiment && typeof record.overall_sentiment === "object"
          ? (record.overall_sentiment as Record<string, unknown>)
          : {};
      const score = Number(overall.score);

      const tickers: string[] = [];
      const tickerSentiment = record.ticker_sentiment;
      if (Array.isArray(tickerSentiment)) {
        for (const entry of tickerSentiment) {
          if (entry && typeof entry === "object") {
            const ticker = (entry as Record<string, unknown>).ticker;
            if (typeof ticker === "string") tickers.push(ticker);
          }
        }
      }

      const topics: string[] = [];
      if (Array.isArray(record.topics)) {
        for (const topic of record.topics) if (typeof topic === "string") topics.push(topic);
      }

      headlines.push({
        title: title.slice(0, 300),
        summary: typeof record.summary === "string" ? record.summary.trim().slice(0, 1000) : "",
        url: link,
        source: typeof record.source === "string" ? record.source : "Alpha Vantage",
        publishedAt,
        sentiment: Number.isFinite(score) ? score : null,
        sentimentLabel: typeof overall.label === "string" ? overall.label : null,
        tickers,
        topics,
      });
    }

    return { ok: true, headlines };
  } catch {
    return { ok: false, failure: "unavailable", headlines: [] };
  }
}
