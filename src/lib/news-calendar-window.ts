import type { NewsEvent } from "@/db/schema";
import { getNewsEvents, getNewsWatchlist } from "./data";
import {
  bundledEvents,
  defaultWatchlist,
  mergeCalendarEvents,
  providerEvents,
  type CalendarEvent,
} from "./news-calendar";

/**
 * The full economic calendar for a window: the provider's events, the
 * bundled release pattern, and the trader's own events — merged, and
 * filtered to the currencies they watch.
 */
export type CalendarWindow = {
  /** Every event in the window. */
  events: CalendarEvent[];
  /** Only the events for the currencies the trader watches. */
  watched: CalendarEvent[];
  /** The currencies the trader watches. */
  watchlist: string[];
  /** True when a provider is configured and answered. */
  hasProvider: boolean;
};

/**
 * The number of days the calendar must cover for a news block of this
 * length: the block reaches back as far as it reaches forward.
 */
export function newsBlockWindowDays(minutes: number | null): number {
  const span = Math.ceil((minutes ?? 0) / (24 * 60)) + 1;
  return Math.max(3, span);
}

/**
 * Builds the calendar for the next `days` days.
 *
 * `symbols` are the instruments the trader trades, used only to suggest a
 * watchlist when they have not set one themselves. `from` moves the start of
 * the window back — the news block still applies to a release that happened
 * before midnight.
 */
export async function getCalendarWindow(
  days: number,
  symbols: string[] = [],
  from?: Date,
): Promise<CalendarWindow> {
  const start = from ? new Date(from) : new Date();
  /* The calendar runs on UTC days, so the window does too. */
  start.setUTCHours(0, 0, 0, 0);
  const to = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);

  const [stored, watchlist] = await Promise.all([
    getNewsEvents(start, to),
    getNewsWatchlist(),
  ]);

  const symbolsToWatch = watchlist.length ? watchlist : defaultWatchlist(symbols);

  const [provider, bundled] = await Promise.all([
    providerEvents(start, days),
    Promise.resolve(bundledEvents(start, days)),
  ]);

  const events = mergeCalendarEvents(provider, bundled, stored as NewsEvent[]);
  const watching = new Set(symbolsToWatch);

  return {
    events,
    watched: watching.size ? events.filter((event) => watching.has(event.currency)) : events,
    watchlist: symbolsToWatch,
    hasProvider: provider !== null,
  };
}
