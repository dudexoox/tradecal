import { ChartWorkspace } from "@/components/chart-workspace";
import type { TvSettings } from "@/components/tradingview-chart";
import { getActiveAccount, getChartPreferences, getDistinctSymbols, getRecentSymbol } from "@/lib/data";

export const dynamic = "force-dynamic";

type Search = { symbol?: string };

/** Popular instruments shown until the trader's own symbols fill the chip row. */
const POPULAR = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "US30", "NAS100", "BTCUSD"];
const SYMBOL_PATTERN = /^[A-Za-z0-9._:/-]{2,24}$/;

export default async function ChartPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { account } = await getActiveAccount();

  const [traded, recent, prefs] = await Promise.all([
    account ? getDistinctSymbols(account.id) : Promise.resolve([]),
    account ? getRecentSymbol(account.id) : Promise.resolve(null),
    getChartPreferences(),
  ]);

  /* The URL is the source of truth so "Open in Chart" from a trade lands on the
     same instrument. Anything that is not a plain instrument name falls back. */
  const requested = typeof sp.symbol === "string" ? sp.symbol.trim() : "";
  const fromUrl = requested && SYMBOL_PATTERN.test(requested) ? requested.toUpperCase() : "";
  const initialSymbol = fromUrl || recent || POPULAR[0];

  const symbols = Array.from(new Set([initialSymbol, ...(traded.length ? traded : POPULAR)])).slice(0, 24);

  const initialSettings: TvSettings = {
    interval: prefs?.interval ?? "15",
    theme: prefs?.theme ?? "light",
    chartType: prefs?.chartType ?? "candles",
    timezone: prefs?.timezone ?? "Etc/UTC",
    showDrawingToolbar: prefs?.showDrawingToolbar ?? true,
  };

  return (
    <ChartWorkspace
      symbols={symbols}
      initialSymbol={initialSymbol}
      accountName={account?.name ?? null}
      initialSettings={initialSettings}
      hasSaved={Boolean(prefs)}
    />
  );
}
