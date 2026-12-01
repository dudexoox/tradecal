"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { TvChartType, TvInterval, TvTheme, TvTimezone } from "@/db/schema";

/** Wrapper options TradingView exposes as live attributes on the widget. */
export type TvSettings = {
  interval: TvInterval;
  theme: TvTheme;
  chartType: TvChartType;
  timezone: TvTimezone;
};

export const TV_DEFAULTS: TvSettings = {
  interval: "15",
  theme: "light",
  chartType: "candles",
  timezone: "Etc/UTC",
};

export const TV_WIDGET_SCRIPT = "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js";
const WIDGET_TAG = "tv-advanced-chart";

/** Broker symbols differ from TradingView's; keep the chart on the same market. */
export function toTradingViewSymbol(symbol: string): string {
  const s = symbol.trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return s;
  if (s.includes(":")) return s;

  if (s.startsWith("XAUUSD")) return "OANDA:XAUUSD";
  if (s.startsWith("XAGUSD")) return "OANDA:XAGUSD";
  if (/^(NAS|US100|NDX)/.test(s)) return "OANDA:NAS100USD";
  if (/^(US500|SP500|SPX)/.test(s)) return "SP:SPX";
  if (/^(US30|DOW|DJI)/.test(s)) return "OANDA:US30USD";
  if (/^(BTC|ETH|SOL)/.test(s)) return `OANDA:${s}`;

  for (const pair of [
    "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD",
    "AUDUSD", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP",
  ]) {
    if (s.startsWith(pair)) return `OANDA:${pair}`;
  }
  return /^[A-Z]{6}$/.test(s) ? `OANDA:${s}` : s;
}

function setBoolAttribute(el: HTMLElement, name: string, value: boolean) {
  if (value) el.setAttribute(name, "");
  else el.removeAttribute(name);
}

/**
 * The widget reads kebab-case attributes (chartType → chart-type) and treats
 * booleans as presence flags. This is the full analysis layout: symbol search,
 * every drawing tool, details, date ranges, snapshots and its own watchlist.
 * The default volume indicator is removed so the chart opens clean.
 */
function applyWidgetAttributes(
  el: HTMLElement,
  symbol: string,
  settings: TvSettings,
  watchlist: string[],
) {
  el.setAttribute("symbol", symbol);
  el.setAttribute("interval", settings.interval);
  el.setAttribute("theme", settings.theme);
  el.setAttribute("chart-type", settings.chartType);
  el.setAttribute("timezone", settings.timezone);

  /* All drawing tools are always available. */
  setBoolAttribute(el, "show-drawing-toolbar", true);
  setBoolAttribute(el, "allow-symbol-change", true);
  setBoolAttribute(el, "show-details", true);
  setBoolAttribute(el, "show-date-ranges", true);
  setBoolAttribute(el, "hide-top-toolbar", false);
  setBoolAttribute(el, "hide-legend", false);
  setBoolAttribute(el, "hide-snapshot-button", false);
  /* No default indicator (volume) — a clean price chart. */
  setBoolAttribute(el, "hide-volume", true);

  const watched = Array.from(new Set(watchlist.map(toTradingViewSymbol).filter(Boolean)));
  if (watched.length > 0) el.setAttribute("watchlist", watched.join(","));
  else el.removeAttribute("watchlist");

  /* The page passes the symbol on every visit; a stored widget symbol must not
     override it. Wrapper preferences live in chart_preferences instead. */
  setBoolAttribute(el, "store-settings", false);
}

/**
 * The TradingView Advanced Chart web component, mounted once and updated in
 * place. `symbol` and `settings` are live attributes, so switching a symbol
 * never remounts the chart.
 */
export function TradingViewChart({
  symbol,
  settings,
  watchlist = [],
  className,
}: {
  symbol: string;
  settings: TvSettings;
  watchlist?: string[];
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<HTMLElement | null>(null);
  const [scriptReady, setScriptReady] = useState(
    () => typeof customElements !== "undefined" && Boolean(customElements.get(WIDGET_TAG)),
  );

  const settingsRef = useRef(settings);
  const symbolRef = useRef(symbol);
  const watchlistRef = useRef(watchlist);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    symbolRef.current = symbol;
  }, [symbol]);
  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);

  /* The widget script is a module; wait for the custom element definition
     whether Script loaded it now or it was already cached on the page. */
  useEffect(() => {
    if (customElements.get(WIDGET_TAG)) return;
    let cancelled = false;
    void customElements.whenDefined(WIDGET_TAG).then(() => {
      if (!cancelled) setScriptReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!scriptReady || !container) return;
    const el = document.createElement(WIDGET_TAG);
    applyWidgetAttributes(el, symbolRef.current, settingsRef.current, watchlistRef.current);
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    container.appendChild(el);
    widgetRef.current = el;
    return () => {
      el.remove();
      widgetRef.current = null;
    };
    // Recreate only when the script arrives; attribute changes are applied below.
  }, [scriptReady]);

  useEffect(() => {
    const el = widgetRef.current;
    if (!el) return;
    applyWidgetAttributes(el, symbol, settings, watchlist);
  }, [settings, symbol, watchlist, scriptReady]);

  return (
    <div className={className ?? "relative h-full w-full"}>
      <Script id="tv-advanced-chart-script" src={TV_WIDGET_SCRIPT} strategy="afterInteractive" type="module" />
      <div ref={containerRef} className="absolute inset-0" />
      {!scriptReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-line-2 border-t-brand" />
          <span className="text-xs font-medium text-muted">Loading TradingView…</span>
        </div>
      )}
    </div>
  );
}
