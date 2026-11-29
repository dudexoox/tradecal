import Link from "next/link";
import { after } from "next/server";
import { deleteNewsEvent, syncNewsCalendar } from "@/app/news-actions";
import { DeleteButton } from "@/components/delete-button";
import { Icon } from "@/components/icons";
import { NewsEventForm } from "@/components/news-event-form";
import { NewsMacroPanel } from "@/components/news-macro-panel";
import { NewsWatchlist } from "@/components/news-watchlist";
import { Empty, PageTitle } from "@/components/ui";
import { getActiveAccount, getNewsEvents, getNewsWatchlist, getTrades } from "@/lib/data";
import {
  bundledEvents,
  defaultWatchlist,
  mergeCalendarEvents,
  providerEvents,
  type CalendarEvent,
} from "@/lib/news-calendar";
import {
  getHeadlineStatus,
  getHeadlines,
  getMacroSnapshot,
  providerConfigured,
  providerName,
  refreshAlphaVantage,
} from "@/lib/news-sync";
import { fmtDateUtc, fmtTimeUtc, utcDayKey } from "@/lib/format";

export const dynamic = "force-dynamic";

type Search = {
  view?: string;
  scope?: string;
  synced?: string;
  syncError?: string;
  refreshed?: string;
  refreshError?: string;
  refreshSkipped?: string;
};

const DAY = 24 * 60 * 60 * 1000;

const IMPACT_STYLE: Record<string, string> = {
  high: "border-down/25 bg-down/7 text-down",
  medium: "border-[#e8c98a] bg-[#fdf8ec] text-[#b07d17]",
  low: "border-line bg-panel-2 text-muted",
};

const IMPACT_LABEL: Record<string, string> = { high: "High impact", medium: "Medium", low: "Low" };

export default async function NewsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const now = new Date();
  /* The calendar runs on UTC days, so the window does too. */
  const from = new Date(now);
  from.setUTCHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 42 * DAY);

  const { account } = await getActiveAccount();
  const [stored, watchlist, trades] = await Promise.all([
    getNewsEvents(from, to),
    getNewsWatchlist(),
    account ? getTrades(account.id) : Promise.resolve([]),
  ]);

  // Suggest a watchlist from the currencies the trader actually trades.
  const symbols = watchlist.length
    ? watchlist
    : defaultWatchlist(trades.map((trade) => trade.symbol));
  const watching = new Set(symbols);

  const provider = await providerEvents(from, 42);
  const bundled = bundledEvents(from, 42);

  /* Merge the three sources, keeping the first version of each event. */
  const all = mergeCalendarEvents(provider, bundled, stored);
  const onlyWatchlist = sp.scope !== "all";
  const events = onlyWatchlist && watching.size ? all.filter((event) => watching.has(event.currency)) : all;

  const upcoming = events.filter((event) => event.eventAt.getTime() >= now.getTime());
  const alerts = upcoming.filter((event) => event.impact === "high").slice(0, 4);
  const view = sp.view === "calendar" ? "calendar" : "list";

  /* The provider's own data, cached so its daily allowance is not spent. */
  const [macro, headlines, headlineStatus] = await Promise.all([
    getMacroSnapshot(),
    getHeadlines(),
    getHeadlineStatus(),
  ]);

  /* The panel is as fresh as its oldest row. */
  const providerFetchedAt =
    macro.length > 0
      ? macro.reduce((oldest, item) => (item.fetchedAt < oldest ? item.fetchedAt : oldest), macro[0].fetchedAt)
      : (headlines[0]?.fetchedAt ?? null);

  /*
   * The refresh runs after the page is sent, so a slow provider never holds
   * the page up. Only the stale values are fetched.
   */
  if (providerConfigured()) {
    after(async () => {
      try {
        await refreshAlphaVantage(false);
      } catch {
        /* A failed refresh leaves the cached values in place. */
      }
    });
  }

  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of upcoming) {
    const key = utcDayKey(event.eventAt);
    byDay.set(key, [...(byDay.get(key) ?? []), event]);
  }

  return (
    <>
      <PageTitle
        title="News"
        subtitle="The economic calendar. Know what is coming before it moves."
        action={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-line-2 bg-white p-0.5">
              <Link
                href="/news?view=list"
                className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  view === "list" ? "bg-brand/8 text-brand" : "text-muted hover:text-fg"
                }`}
              >
                List
              </Link>
              <Link
                href="/news?view=calendar"
                className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  view === "calendar" ? "bg-brand/8 text-brand" : "text-muted hover:text-fg"
                }`}
              >
                Calendar
              </Link>
            </div>
            {process.env.NEWS_FEED_URL && (
              <form action={syncNewsCalendar}>
                <button type="submit" className="btn-ghost">
                  <Icon name="refresh" size={15} />
                  Sync
                </button>
              </form>
            )}
          </div>
        }
      />

      {sp.synced && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-lg border border-up/15 bg-up/5 px-4 py-3 text-xs text-up">
          <Icon name="checkCircle" size={15} />
          Calendar updated.
        </div>
      )}
      {sp.refreshed && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-lg border border-up/15 bg-up/5 px-4 py-3 text-xs text-up">
          <Icon name="checkCircle" size={15} />
          {providerName()} updated.
        </div>
      )}
      {sp.refreshError && (
        <div role="alert" className="mb-5 flex items-center gap-2 rounded-lg border border-[#e8c98a] bg-[#fdf8ec] px-4 py-3 text-xs text-[#b07d17]">
          <Icon name="info" size={15} />
          {providerName()} was not asked again — the daily request allowance is used up. The data on the page is the last that was fetched.
        </div>
      )}
      {sp.refreshSkipped && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-4 py-3 text-xs text-muted">
          <Icon name="info" size={15} />
          {providerName()} was asked a few minutes ago, so nothing was fetched. The data on the page is current.
        </div>
      )}
      {sp.syncError && (
        <div role="alert" className="mb-5 flex items-center gap-2 rounded-lg border border-[#e8c98a] bg-[#fdf8ec] px-4 py-3 text-xs text-[#b07d17]">
          <Icon name="info" size={15} />
          No live feed is configured, so the bundled schedule is being used.
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[290px_minmax(0,1fr)]">
        {/* --------------------------------- sidebar --------------------------------- */}
        <div className="space-y-5">
          <NewsWatchlist symbols={watchlist} />
          <NewsEventForm />
          <section className="card p-5">
            <h2 className="text-xs font-semibold">Where the events come from</h2>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {provider
                ? "A live feed is connected, so the times below are the provider's. Your own events sit alongside them."
                : "The forward calendar follows the usual release pattern for each currency. Treat the times as indicative and add the exact events you trade."}
            </p>
            {providerConfigured() ? (
              <p className="mt-2 text-[10px] text-up">
                {providerName()} is connected — the published US macro data and the headlines are above.
              </p>
            ) : (
              <p className="mt-2 text-[10px] text-dim">Set ALPHAVANTAGE_API_KEY to connect one.</p>
            )}
          </section>
        </div>

        {/* ---------------------------------- events --------------------------------- */}
        <div className="space-y-5">
          {/* what the provider published */}
          <NewsMacroPanel
            macro={macro}
            headlines={headlines}
            providerName={providerName()}
            headlineState={headlineStatus.state}
            fetchedAt={providerFetchedAt}
          />
          {/* high impact alerts */}
          {alerts.length > 0 && (
            <section className="card overflow-hidden border-down/20">
              <div className="flex items-center gap-2.5 border-b border-line bg-down/4 px-5 py-3.5">
                <Icon name="info" size={15} className="text-down" />
                <h2 className="text-xs font-semibold">High-impact releases ahead</h2>
              </div>
              <ul className="divide-y divide-line">
                {alerts.map((event) => {
                  const minutesAway = Math.round((event.eventAt.getTime() - now.getTime()) / 60_000);
                  return (
                    <li key={`${event.title}-${event.eventAt.toISOString()}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-6 w-9 shrink-0 items-center justify-center rounded-md bg-panel-2 text-[9px] font-semibold text-muted">
                          {event.currency}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-medium">{event.title}</span>
                          <span className="mt-0.5 block text-[10px] text-muted">
                            {fmtDateUtc(event.eventAt)} · {fmtTimeUtc(event.eventAt)} UTC
                          </span>
                        </span>
                      </span>
                      <span className="num shrink-0 rounded-md border border-down/20 bg-down/7 px-2 py-0.5 text-[10px] font-medium text-down">
                        {minutesAway < 60 ? `in ${minutesAway} min` : `in ${Math.round(minutesAway / 60)} h`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* list */}
          {view === "list" && (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <h2 className="text-xs font-semibold">Upcoming events</h2>
                <Link
                  href={onlyWatchlist ? "/news?scope=all" : "/news"}
                  className="text-[10px] text-brand hover:underline"
                >
                  {onlyWatchlist ? "Show every currency" : "Only my watchlist"}
                </Link>
              </div>

              {byDay.size === 0 ? (
                <p className="px-5 py-10 text-center text-[11px] text-muted">
                  No events in the next six weeks for the currencies you watch.
                </p>
              ) : (
                <div>
                  {[...byDay.entries()].map(([day, dayEvents]) => (
                    <div key={day} className="border-b border-line last:border-b-0">
                      <p className="bg-panel-2/50 px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                        {fmtDateUtc(new Date(`${day}T12:00:00Z`))}
                      </p>
                      <ul className="divide-y divide-line">
                        {dayEvents.map((event) => {
                          const storedEvent = stored.find(
                            (row) => row.title === event.title && new Date(row.eventAt).getTime() === event.eventAt.getTime(),
                          );
                          return (
                            <li key={`${event.title}-${event.eventAt.toISOString()}`} className="flex flex-wrap items-center gap-3 px-5 py-3">
                              <span className="num w-12 shrink-0 text-[11px] text-muted">{fmtTimeUtc(event.eventAt)}</span>
                              <span className="inline-flex h-6 w-11 shrink-0 items-center justify-center rounded-md bg-panel-2 text-[9px] font-semibold text-muted">
                                {event.currency}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[11px] font-medium">{event.title}</span>
                                {event.note && <span className="mt-0.5 block truncate text-[10px] text-muted">{event.note}</span>}
                              </span>
                              {event.source === "bundled" && (
                                <span className="shrink-0 text-[9px] text-dim" title="Indicative time from the bundled release pattern">
                                  indicative
                                </span>
                              )}
                              <span
                                className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[9px] font-medium ${
                                  IMPACT_STYLE[event.impact] ?? IMPACT_STYLE.medium
                                }`}
                              >
                                {IMPACT_LABEL[event.impact] ?? "Medium"}
                              </span>
                              {storedEvent && (
                                <DeleteButton
                                  action={deleteNewsEvent.bind(null, storedEvent.id)}
                                  label="Remove"
                                  confirmText={`Remove “${storedEvent.title}” from the calendar?`}
                                  className="shrink-0 px-1 text-[10px] text-dim transition-colors hover:text-down"
                                />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* calendar */}
          {view === "calendar" && (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <h2 className="text-xs font-semibold">Six weeks ahead</h2>
                <Link
                  href={onlyWatchlist ? "/news?scope=all&view=calendar" : "/news?view=calendar"}
                  className="text-[10px] text-brand hover:underline"
                >
                  {onlyWatchlist ? "Show every currency" : "Only my watchlist"}
                </Link>
              </div>
              <div className="grid grid-cols-7 border-b border-line bg-panel-2/50">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => (
                  <span key={label} className="px-2 py-2 text-center text-[9px] font-semibold uppercase tracking-[0.06em] text-dim">
                    {label}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarCells(upcoming).map((cell, index) => (
                  <div
                    key={index}
                    className={`min-h-[92px] border-b border-r border-line p-1.5 ${
                      cell.inMonth ? "" : "bg-panel-2/30"
                    }`}
                  >
                    <span
                      className={`num block text-[10px] ${
                        cell.isToday ? "font-semibold text-brand" : cell.inMonth ? "text-muted" : "text-dim"
                      }`}
                    >
                      {cell.day}
                    </span>
                    <div className="mt-1 space-y-1">
                      {cell.events.slice(0, 3).map((event) => (
                        <span
                          key={`${event.title}-${event.eventAt.toISOString()}`}
                          className={`block truncate rounded px-1 py-0.5 text-[8px] font-medium ${
                            event.impact === "high"
                              ? "bg-down/10 text-down"
                              : event.impact === "medium"
                                ? "bg-[#fdf3dc] text-[#b07d17]"
                                : "bg-panel-2 text-muted"
                          }`}
                          title={`${fmtTimeUtc(event.eventAt)} UTC ${event.title}`}
                        >
                          {event.currency} {event.title}
                        </span>
                      ))}
                      {cell.events.length > 3 && (
                        <span className="block px-1 text-[8px] text-dim">+{cell.events.length - 3} more</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {events.length === 0 && (
            <Empty
              title="Nothing on the calendar"
              body="Add the releases you trade and they will show up here — and block new trades around them if you set a news block."
              action={{ href: "/news", label: "Add an event" }}
            />
          )}
        </div>
      </div>
    </>
  );
}

type CalendarCell = {
  day: number;
  inMonth: boolean;
  isToday: boolean;
  events: CalendarEvent[];
};

/** Six weeks of days, starting on Monday. All in UTC, like the events. */
function calendarCells(events: CalendarEvent[]): CalendarCell[] {
  const now = new Date();
  const todayKey = utcDayKey(now);

  /* The grid is anchored to the UTC day, so it never shifts with the server's timezone. */
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = (today.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(today.getTime() - weekday * DAY);

  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const key = utcDayKey(event.eventAt);
    byDay.set(key, [...(byDay.get(key) ?? []), event]);
  }

  const month = now.getUTCMonth();
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(start.getTime() + i * DAY);
    const key = utcDayKey(date);
    cells.push({
      day: date.getUTCDate(),
      inMonth: date.getUTCMonth() === month,
      isToday: key === todayKey,
      events: byDay.get(key) ?? [],
    });
  }
  return cells;
}
