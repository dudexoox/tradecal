import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Quote = {
  close: number | null;
  change: number | null;
  changeAbs: number | null;
  description: string | null;
  ticker: string;
};

type CacheEntry = { at: number; quotes: Record<string, Quote> };

const CACHE = new Map<string, CacheEntry>();
const CACHE_MS = 20_000;
const MAX_SYMBOLS = 30;
const TICKER = /^[A-Z0-9.]{2,12}$/;

/**
 * The exchange that actually quotes an instrument. Forex and metals resolve on
 * FX_IDC, indices on OANDA/other CFDs, crypto on spot exchanges; the scanner
 * simply omits anything it cannot price, so each symbol gets a few fallbacks.
 */
function candidates(symbol: string): string[] {
  if (symbol.includes(":")) return [symbol];
  if (/^(NAS|US100|NDX)/.test(symbol)) {
    return [
      "CAPITALCOM:NAS100",
      "NASDAQ:NDX",
      "CME_MINI:NQ1!",
      "FOREXCOM:NAS100",
      "PEPPERSTONE:NAS100",
    ];
  }
  if (/^(US30|DOW|DJI)/.test(symbol)) return ["OANDA:US30USD", "FOREXCOM:US30", "CAPITALCOM:US30"];
  if (/^(US500|SP500|SPX)/.test(symbol)) return ["OANDA:SPX500USD", "FOREXCOM:SPX500", "SP:SPX"];
  if (/^(GER40|DAX)/.test(symbol)) return ["OANDA:DE30EUR", "FOREXCOM:GER40", "CAPITALCOM:GER40"];
  if (/^(BTC|ETH|SOL|XRP|LTC|ADA|DOGE|DOT|LINK)/.test(symbol)) {
    return [`BITSTAMP:${symbol}`, `COINBASE:${symbol}`, `OANDA:${symbol}`];
  }
  if (/^(XAU|XAG|XPT|XPD)/.test(symbol)) return [`OANDA:${symbol}`, `FX_IDC:${symbol}`];
  if (/^[A-Z]{6}$/.test(symbol)) return [`FX_IDC:${symbol}`, `OANDA:${symbol}`];
  return [`OANDA:${symbol}`, `FX_IDC:${symbol}`, `NASDAQ:${symbol}`];
}

async function fetchQuotes(symbols: string[]): Promise<Record<string, Quote>> {
  const tickerToSymbol = new Map<string, string>();
  const tickers: string[] = [];

  for (const symbol of symbols) {
    for (const ticker of candidates(symbol)) {
      if (!tickerToSymbol.has(ticker)) {
        tickerToSymbol.set(ticker, symbol);
        tickers.push(ticker);
      }
    }
  }

  const response = await fetch("https://scanner.tradingview.com/global/scan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
      Origin: "https://www.tradingview.com",
    },
    body: JSON.stringify({
      symbols: { tickers, query: { types: [] } },
      columns: ["name", "close", "change", "change_abs", "description"],
    }),
    signal: AbortSignal.timeout(7000),
    cache: "no-store",
  });

  if (!response.ok) throw new Error(`scanner ${response.status}`);

  const body = (await response.json()) as { data?: { s: string; d: unknown[] }[] };
  const quotes: Record<string, Quote> = {};

  for (const row of body.data ?? []) {
    const symbol = tickerToSymbol.get(row.s);
    if (!symbol || quotes[symbol]) continue;
    const [name, close, change, changeAbs, description] = row.d;
    quotes[symbol] = {
      close: typeof close === "number" ? close : null,
      change: typeof change === "number" ? change : null,
      changeAbs: typeof changeAbs === "number" ? changeAbs : null,
      description: typeof description === "string" ? description : typeof name === "string" ? name : null,
      ticker: row.s,
    };
  }

  return quotes;
}

/**
 * Live watchlist quotes. Signed-in only; results are cached briefly server-side
 * so a page of symbols is one upstream request, not one per row.
 */
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });

  const raw = new URL(request.url).searchParams.get("symbols") ?? "";
  const symbols = Array.from(
    new Set(
      raw
        .split(",")
        .map((value) => value.trim().toUpperCase())
        .filter((value) => TICKER.test(value)),
    ),
  ).slice(0, MAX_SYMBOLS);

  if (symbols.length === 0) return Response.json({ quotes: {} });

  const key = symbols.join(",");
  const cached = CACHE.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return Response.json({ quotes: cached.quotes, cached: true });
  }

  try {
    const quotes = await fetchQuotes(symbols);
    CACHE.set(key, { at: Date.now(), quotes });
    return Response.json({ quotes });
  } catch {
    /* A quote outage must never break the watchlist. */
    return Response.json({ quotes: cached?.quotes ?? {} });
  }
}
