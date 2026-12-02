"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import {
  TV_CHART_TYPES,
  TV_INTERVALS,
  TV_THEMES,
  TV_TIMEZONES,
  type TvChartType,
  type TvInterval,
  type TvTheme,
  type TvTimezone,
} from "@/db/schema";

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
  if (/^(NAS|US100|NDX)/.test(s)) return "CAPITALCOM:NAS100";
  if (/^(US500|SP500|SPX)/.test(s)) return "SP:SPX";
  if (/^(US30|DOW|DJI)/.test(s)) return "OANDA:US30USD";
  if (/^(GER40|DAX)/.test(s)) return "OANDA:DE30EUR";
  if (s.startsWith("BTC")) return "BITSTAMP:BTCUSD";
  if (s.startsWith("ETH")) return "BITSTAMP:ETHUSD";
  if (/^(SOL|XRP|ADA|DOGE|DOT|LTC|LINK)/.test(s)) return `COINBASE:${s}`;

  for (const pair of [
    "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD",
    "AUDUSD", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP",
  ]) {
    if (s.startsWith(pair)) return `OANDA:${pair}`;
  }
  return /^[A-Z]{6}$/.test(s) ? `OANDA:${s}` : s;
}

function setBoolAttribute(el: HTMLElement, name: string, value: boolean) {
  if (value) {
    if (!el.hasAttribute(name)) el.setAttribute(name, "");
  } else {
    el.removeAttribute(name);
  }
}

function setAttribute(el: HTMLElement, name: string, value: string) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/**
 * The widget reads kebab-case attributes (chartType → chart-type) and treats
 * booleans as presence flags. This is the full analysis layout from the
 * TradingView chart: symbol search, every drawing tool, date ranges, the
 * native right-hand watchlist and the symbol-details panel below it. The
 * default volume indicator is removed and chart state is autosaved by the
 * widget. The snapshot button is hidden so the app's own compact controls can
 * sit in the same toolbar strip.
 */
function applyWidgetAttributes(
  el: HTMLElement,
  symbol: string,
  settings: TvSettings,
  watchlist: string[],
) {
  setAttribute(el, "symbol", symbol);
  setAttribute(el, "interval", settings.interval);
  setAttribute(el, "theme", settings.theme);
  setAttribute(el, "chart-type", settings.chartType);
  setAttribute(el, "timezone", settings.timezone);

  /* All drawing tools are always available. */
  setBoolAttribute(el, "show-drawing-toolbar", true);
  setBoolAttribute(el, "allow-symbol-change", true);
  setBoolAttribute(el, "show-date-ranges", true);
  setBoolAttribute(el, "hide-top-toolbar", false);
  setBoolAttribute(el, "hide-legend", false);
  /* The native snapshot button from TradingView's top toolbar stays visible
     so traders can capture the chart (UI elements → Snapshots). */
  setBoolAttribute(el, "hide-snapshot-button", false);
  /* No default indicator (volume) — a clean price chart. */
  setBoolAttribute(el, "hide-volume", true);
  /* The native watchlist and the symbol-details panel from the screenshot. */
  setBoolAttribute(el, "show-details", true);
  setBoolAttribute(el, "show-hotlist", true);

  /* The native watchlist wants exchange-qualified symbols. */
  const nextWatchlist = watchlist.map(toTradingViewSymbol).join(",");
  if (nextWatchlist) setAttribute(el, "watchlist", nextWatchlist);
  else el.removeAttribute("watchlist");

  /* Autosave drawings, indicators and chart properties per browser. */
  setBoolAttribute(el, "store-settings", true);
}

/**
 * The TradingView Advanced Chart web component, mounted once and updated in
 * place. `symbol`, `settings` and `watchlist` are live attributes, so switching
 * a symbol or adding a watchlist row never remounts the chart.
 *
 * The widget also writes its own changes (interval, symbol, …) back onto the
 * element. `onSymbolChange` / `onSettingsChange` report those so the workspace
 * can persist them and keep the URL in step.
 */
export function TradingViewChart({
  symbol,
  settings,
  watchlist,
  onSymbolChange,
  onSettingsChange,
  className,
}: {
  symbol: string;
  settings: TvSettings;
  watchlist: string[];
  onSymbolChange?: (symbol: string) => void;
  onSettingsChange?: (settings: Partial<TvSettings>) => void;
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
  const callbacksRef = useRef({ onSymbolChange, onSettingsChange });
  /** The values we last wrote, so the widget echoing them back is not a change. */
  const writtenRef = useRef<{ symbol: string; settings: TvSettings }>({
    symbol,
    settings: { ...settings },
  });

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    symbolRef.current = symbol;
  }, [symbol]);
  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);
  useEffect(() => {
    callbacksRef.current = { onSymbolChange, onSettingsChange };
  }, [onSymbolChange, onSettingsChange]);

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
    writtenRef.current = { symbol: symbolRef.current, settings: { ...settingsRef.current } };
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
    writtenRef.current = { symbol, settings: { ...settings } };
  }, [settings, symbol, watchlist, scriptReady]);

  /* The widget writes user-driven changes back onto the host element. Watch
     those attributes and report only values we did not write ourselves. */
  useEffect(() => {
    const el = widgetRef.current;
    if (!el || !scriptReady) return;

    const observer = new MutationObserver(() => {
      const written = writtenRef.current;
      const symbolValue = el.getAttribute("symbol") ?? "";
      if (symbolValue && symbolValue !== written.symbol) {
        written.symbol = symbolValue;
        callbacksRef.current.onSymbolChange?.(symbolValue);
      }

      const next: Partial<TvSettings> = {};
      const interval = el.getAttribute("interval") ?? "";
      const theme = el.getAttribute("theme") ?? "";
      const chartType = el.getAttribute("chart-type") ?? "";
      const timezone = el.getAttribute("timezone") ?? "";

      if (
        (TV_INTERVALS as readonly string[]).includes(interval) &&
        interval !== written.settings.interval
      ) {
        next.interval = interval as TvInterval;
      }
      if ((TV_THEMES as readonly string[]).includes(theme) && theme !== written.settings.theme) {
        next.theme = theme as TvTheme;
      }
      if (
        (TV_CHART_TYPES as readonly string[]).includes(chartType) &&
        chartType !== written.settings.chartType
      ) {
        next.chartType = chartType as TvChartType;
      }
      if (
        (TV_TIMEZONES as readonly string[]).includes(timezone) &&
        timezone !== written.settings.timezone
      ) {
        next.timezone = timezone as TvTimezone;
      }

      if (Object.keys(next).length > 0) {
        written.settings = { ...written.settings, ...next };
        callbacksRef.current.onSettingsChange?.(next);
      }
    });

    observer.observe(el, {
      attributes: true,
      attributeFilter: ["symbol", "interval", "theme", "chart-type", "timezone"],
    });
    return () => observer.disconnect();
  }, [scriptReady]);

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
