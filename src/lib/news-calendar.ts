import type { NewsImpact } from "@/db/schema";

/**
 * The economic calendar.
 *
 * Two sources feed it:
 *
 *   1. A provider — set NEWS_FEED_URL to a JSON endpoint and its events are
 *      pulled in. The endpoint may return an array, or an object with an
 *      `events` array.
 *   2. The bundled schedule below — the recurring release patterns every
 *      major currency follows. It is a planning aid, not an authoritative
 *      feed: release dates shift, and only the trader knows which ones they
 *      actually trade. Anything the provider supplies replaces it.
 */

export type CalendarEvent = {
  title: string;
  currency: string;
  impact: NewsImpact;
  eventAt: Date;
  forecast?: number | null;
  previous?: number | null;
  actual?: number | null;
  note?: string | null;
  /** Where the event came from — used to label indicative times. */
  source?: "provider" | "bundled" | "manual";
};

/** A recurring release pattern. */
type Rule = {
  title: string;
  currency: string;
  impact: NewsImpact;
  /** "13:30" in UTC. */
  timeUtc: string;
  /** Fixed day of the month. */
  dayOfMonth?: number;
  /** Day of the week, 0 = Sunday. */
  dayOfWeek?: number;
  /** Which occurrence of that weekday in the month, 1 = first. */
  weekOfMonth?: number;
  note?: string;
};

const RULES: Rule[] = [
  {
    title: "Non-Farm Payrolls",
    currency: "USD",
    impact: "high",
    timeUtc: "13:30",
    dayOfWeek: 5,
    weekOfMonth: 1,
    note: "The release that moves the dollar most.",
  },
  {
    title: "Consumer Price Index",
    currency: "USD",
    impact: "high",
    timeUtc: "13:30",
    dayOfMonth: 13,
    note: "Inflation — usually around the middle of the month.",
  },
  {
    title: "Initial Jobless Claims",
    currency: "USD",
    impact: "medium",
    timeUtc: "13:30",
    dayOfWeek: 4,
    note: "Every Thursday.",
  },
  {
    title: "FOMC Rate Decision",
    currency: "USD",
    impact: "high",
    timeUtc: "19:00",
    dayOfWeek: 3,
    weekOfMonth: 3,
    note: "Eight scheduled decisions a year — usually the third or fourth Wednesday.",
  },
  {
    title: "ISM Manufacturing PMI",
    currency: "USD",
    impact: "medium",
    timeUtc: "15:00",
    dayOfMonth: 1,
  },
  {
    title: "Retail Sales",
    currency: "USD",
    impact: "high",
    timeUtc: "13:30",
    dayOfMonth: 17,
  },
  {
    title: "ECB Interest Rate Decision",
    currency: "EUR",
    impact: "high",
    timeUtc: "13:15",
    dayOfWeek: 4,
    weekOfMonth: 2,
  },
  {
    title: "Eurozone Flash CPI",
    currency: "EUR",
    impact: "high",
    timeUtc: "10:00",
    dayOfMonth: 25,
  },
  {
    title: "Bank of England Rate Decision",
    currency: "GBP",
    impact: "high",
    timeUtc: "12:00",
    dayOfWeek: 4,
    weekOfMonth: 1,
  },
  {
    title: "UK Consumer Price Index",
    currency: "GBP",
    impact: "high",
    timeUtc: "07:00",
    dayOfMonth: 19,
  },
  {
    title: "Bank of Japan Rate Decision",
    currency: "JPY",
    impact: "high",
    timeUtc: "03:00",
    dayOfWeek: 5,
    weekOfMonth: 4,
  },
];

/** Moves a date that lands on a weekend to the next Monday. */
function toWeekday(date: Date): Date {
  const day = date.getUTCDay();
  if (day === 6) date.setUTCDate(date.getUTCDate() + 2);
  else if (day === 0) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

/** The nth occurrence of a weekday in a month (1 = first). */
function nthWeekday(year: number, month: number, weekday: number, nth: number): Date {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month, 1 + offset + (nth - 1) * 7));
}

/**
 * The bundled schedule for a window of days. Times are indicative — use the
 * provider, or add the exact events yourself, when precision matters.
 */
export function bundledEvents(from: Date, days: number): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + days);

  for (const rule of RULES) {
    const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    for (let monthOffset = 0; monthOffset < 4; monthOffset++) {
      const monthDate = new Date(
        Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + monthOffset, 1),
      );
      const year = monthDate.getUTCFullYear();
      const month = monthDate.getUTCMonth();

      let day: Date;
      if (rule.weekOfMonth && rule.dayOfWeek !== undefined) {
        day = nthWeekday(year, month, rule.dayOfWeek, rule.weekOfMonth);
      } else if (rule.dayOfMonth) {
        day = new Date(Date.UTC(year, month, rule.dayOfMonth));
        day = toWeekday(day);
      } else {
        continue;
      }

      const [hours, minutes] = rule.timeUtc.split(":").map(Number);
      day.setUTCHours(hours, minutes, 0, 0);

      if (day < start || day >= end) continue;
      events.push({
        title: rule.title,
        currency: rule.currency,
        impact: rule.impact,
        eventAt: day,
        note: rule.note ?? null,
        source: "bundled",
      });
    }
  }

  return events.sort((a, b) => a.eventAt.getTime() - b.eventAt.getTime());
}

/**
 * Pulls events from the configured provider. Returns null when no provider
 * is configured or the call fails, so the bundled schedule can take over.
 */
export async function providerEvents(from: Date, days: number): Promise<CalendarEvent[] | null> {
  const url = process.env.NEWS_FEED_URL;
  if (!url) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: process.env.NEWS_FEED_TOKEN ? { Authorization: `Bearer ${process.env.NEWS_FEED_TOKEN}` } : undefined,
      next: { revalidate: 900 },
    });
    clearTimeout(timer);
    if (!response.ok) return null;

    const payload = await response.json();
    const raw: unknown[] = Array.isArray(payload) ? payload : (payload?.events ?? []);
    if (!Array.isArray(raw)) return null;

    const events: CalendarEvent[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const when = record.time ?? record.date ?? record.eventAt ?? record.datetime;
      const whenDate = when ? new Date(String(when)) : null;
      if (!whenDate || Number.isNaN(whenDate.getTime())) continue;

      const title = String(record.title ?? record.name ?? "Event").slice(0, 120);
      const currency = String(record.currency ?? record.symbol ?? "USD").toUpperCase().slice(0, 6);
      const impactRaw = String(record.impact ?? record.importance ?? "medium").toLowerCase();
      const impact: NewsImpact =
        impactRaw === "high" ? "high" : impactRaw === "low" ? "low" : "medium";

      events.push({
        title,
        currency,
        impact,
        eventAt: whenDate,
        forecast: numberOrNull(record.forecast),
        previous: numberOrNull(record.previous),
        actual: numberOrNull(record.actual),
        note: typeof record.note === "string" ? record.note.slice(0, 300) : null,
        source: "provider",
      });
    }
    return events;
  } catch {
    return null;
  }
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** The key that identifies one release, no matter which source it came from. */
export function calendarKey(event: {
  currency: string;
  title: string;
  eventAt: Date | string;
}): string {
  const at =
    typeof event.eventAt === "string"
      ? new Date(event.eventAt)
      : event.eventAt;
  return `${event.currency}:${event.title}:${at.toISOString().slice(0, 16)}`;
}

/**
 * Merges the three sources into one calendar. The provider wins, the bundled
 * schedule fills the gaps, and the trader's own events are always kept.
 */
export function mergeCalendarEvents(
  provider: CalendarEvent[] | null,
  bundled: CalendarEvent[],
  stored: {
    title: string;
    currency: string;
    impact: NewsImpact;
    eventAt: Date;
    forecast?: number | null;
    previous?: number | null;
    actual?: number | null;
    note?: string | null;
  }[],
): CalendarEvent[] {
  const merged = new Map<string, CalendarEvent>();
  for (const event of provider ?? []) merged.set(calendarKey(event), event);
  for (const event of bundled) if (!merged.has(calendarKey(event))) merged.set(calendarKey(event), event);
  for (const event of stored) {
    merged.set(calendarKey(event), {
      title: event.title,
      currency: event.currency,
      impact: event.impact,
      eventAt: new Date(event.eventAt),
      forecast: event.forecast,
      previous: event.previous,
      actual: event.actual,
      note: event.note,
      source: "manual",
    });
  }
  return [...merged.values()].sort((a, b) => a.eventAt.getTime() - b.eventAt.getTime());
}

/** The currencies a currency pair implies, so a watchlist can be derived. */
export function currenciesForSymbol(symbol: string): string[] {
  const clean = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const known = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"];
  const found = known.filter((code) => clean.includes(code));
  return found.length ? found : ["USD"];
}

/** The watchlist a trader starts with, based on the symbols they trade. */
export function defaultWatchlist(symbols: string[]): string[] {
  const set = new Set<string>();
  for (const symbol of symbols) for (const code of currenciesForSymbol(symbol)) set.add(code);
  if (set.size === 0) set.add("USD");
  return [...set].sort();
}
