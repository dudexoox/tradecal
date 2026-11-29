"use server";

import { db } from "@/db";
import { newsEvents, newsWatchlist, type NewsImpact } from "@/db/schema";
import type { FormState } from "./actions";
import { requireUser } from "@/lib/auth";
import { providerEvents } from "@/lib/news-calendar";
import { refreshAlphaVantage } from "@/lib/news-sync";
import { parseUtcDateTime } from "@/lib/format";
import { and, eq, gte, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function str(fd: FormData, key: string) {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Adds a currency to the watchlist. */
export async function addWatchlistSymbol(symbol: string) {
  const userId = await requireUser();
  const clean = symbol.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6);
  if (clean.length < 2) return { ok: false, error: "Use a currency code, e.g. USD." };

  await db.insert(newsWatchlist).values({ userId, symbol: clean }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes a currency from the watchlist. */
export async function removeWatchlistSymbol(symbol: string) {
  const userId = await requireUser();
  await db
    .delete(newsWatchlist)
    .where(and(eq(newsWatchlist.userId, userId), eq(newsWatchlist.symbol, symbol)));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Adds an event the trader wants on the calendar. */
export async function addNewsEvent(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const title = str(fd, "title").slice(0, 120);
  if (!title) return { error: "Give the event a name." };

  const currency = (str(fd, "currency") || "USD").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6);
  if (currency.length < 2) return { error: "Use a currency code, e.g. USD." };

  const impactRaw = str(fd, "impact");
  const impact: NewsImpact = impactRaw === "high" ? "high" : impactRaw === "low" ? "low" : "medium";

  const when = parseUtcDateTime(str(fd, "eventAt"));
  if (!when) return { error: "Pick a valid date and time." };

  const note = str(fd, "note").slice(0, 300) || null;

  await db
    .insert(newsEvents)
    .values({ userId, title, currency, impact, eventAt: when, source: "manual", note })
    .onConflictDoUpdate({
      target: [newsEvents.userId, newsEvents.eventAt, newsEvents.title],
      set: { currency, impact, note },
    });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes an event from the calendar. */
export async function deleteNewsEvent(id: number) {
  const userId = await requireUser();
  await db.delete(newsEvents).where(and(eq(newsEvents.id, id), eq(newsEvents.userId, userId)));
  revalidatePath("/", "layout");
}

/**
 * Pulls the latest events from the configured provider and caches them for
 * the next few weeks. Without a provider this does nothing — the bundled
 * schedule is computed on the fly instead.
 */
export async function syncNewsCalendar() {
  const userId = await requireUser();
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 42);

  const events = await providerEvents(from, 42);
  if (!events) redirect("/news?syncError=1");

  // Replace the cached provider events for the window.
  await db
    .delete(newsEvents)
    .where(
      and(
        eq(newsEvents.userId, userId),
        eq(newsEvents.source, "provider"),
        gte(newsEvents.eventAt, from),
        lt(newsEvents.eventAt, to),
      ),
    );

  if (events.length > 0) {
    await db
      .insert(newsEvents)
      .values(
        events.map((event) => ({
          userId,
          title: event.title,
          currency: event.currency,
          impact: event.impact,
          eventAt: event.eventAt,
          forecast: event.forecast ?? null,
          previous: event.previous ?? null,
          actual: event.actual ?? null,
          source: "provider" as const,
          note: event.note ?? null,
        })),
      )
      .onConflictDoNothing();
  }

  revalidatePath("/", "layout");
  redirect("/news?synced=1");
}

/**
 * Asks the provider for the latest published data.
 *
 * The free tier allows only a handful of requests a day, so the cached
 * values are kept and only the stale ones are fetched again. When the
 * provider was asked very recently, nothing is spent and the page says so.
 */
export async function refreshNewsData() {
  await requireUser();
  const result = await refreshAlphaVantage(true);

  revalidatePath("/", "layout");
  if (result.limited) redirect("/news?refreshError=1");
  if (result.refreshed === 0 && result.headlines === 0) redirect("/news?refreshSkipped=1");
  redirect("/news?refreshed=1");
}
