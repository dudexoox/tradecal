import { ChartWorkspace } from "@/components/chart-workspace";
import { TV_DEFAULTS, type TvSettings } from "@/components/tradingview-chart";
import { getActiveAccount, getChartPreferences, getDistinctSymbols, getRecentSymbol } from "@/lib/data";

export const dynamic = "force-dynamic";

type Search = { symbol?: string };

/** Popular instruments shown until the trader saves a watchlist of their own. */
const POPULAR = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "US30", "NAS100", "BTCUSD"];
const SYMBOL_PATTERN = /^[A-Za-z0-9._:/-]{2,24}$/;

export default async function ChartPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const [{ account }, preferences] = await Promise.all([getActiveAccount(), getChartPreferences()]);

  const [traded, recent] = await Promise.all([
    account ? getDistinctSymbols(account.id) : Promise.resolve([]),
    account ? getRecentSymbol(account.id) : Promise.resolve(null),
  ]);

  /* The URL is the source of truth so "Open in Chart" from a trade lands on the
     same instrument. Anything that is not a plain instrument name falls back. */
  const requested = typeof sp.symbol === "string" ? sp.symbol.trim() : "";
  const fromUrl = requested && SYMBOL_PATTERN.test(requested) ? requested.toUpperCase() : "";
  const initialSymbol = fromUrl || recent || POPULAR[0];

  /* A saved watchlist wins; an empty one is treated as "not set yet" so older
     preference rows still get the seeded defaults. */
  const seededWatchlist = Array.from(new Set([initialSymbol, ...traded, ...POPULAR])).slice(0, 12);
  const initialWatchlist = preferences?.watchlist.length ? preferences.watchlist : seededWatchlist;

  const initialSettings: TvSettings = preferences
    ? {
        interval: preferences.interval,
        theme: preferences.theme,
        chartType: preferences.chartType,
        timezone: preferences.timezone,
      }
    : TV_DEFAULTS;

  return (
    <ChartWorkspace
      initialSymbol={initialSymbol}
      initialWatchlist={initialWatchlist}
      initialSettings={initialSettings}
    />
  );
}
