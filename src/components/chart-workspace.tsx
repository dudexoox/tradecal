"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import type { TvChartType, TvInterval, TvTheme, TvTimezone } from "@/db/schema";
import { Icon } from "./icons";
import { SymbolLogo } from "./symbol-logo";
import { TradingViewChart, toTradingViewSymbol, type TvSettings } from "./tradingview-chart";

type Quote = {
  ticker: string;
  close: number | null;
  change: number | null;
  changeAbs: number | null;
  description: string | null;
};

type SaveState = "idle" | "saving" | "saved" | "error";

const MAX_WATCHLIST = 30;
const SYMBOL_PATTERN = /^[A-Z0-9.]{2,12}$/;
const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getDesktopSnapshot() {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/** The server cannot know the viewport; assume the docked desktop layout. */
function getDesktopServerSnapshot() {
  return true;
}

const INTERVALS: { value: TvInterval; label: string }[] = [
  { value: "1", label: "1m" },
  { value: "3", label: "3m" },
  { value: "5", label: "5m" },
  { value: "15", label: "15m" },
  { value: "30", label: "30m" },
  { value: "60", label: "1h" },
  { value: "120", label: "2h" },
  { value: "180", label: "3h" },
  { value: "240", label: "4h" },
  { value: "D", label: "1D" },
  { value: "W", label: "1W" },
];

const CHART_TYPES: { value: TvChartType; label: string }[] = [
  { value: "candles", label: "Candles" },
  { value: "hollow-candles", label: "Hollow" },
  { value: "heikin-ashi", label: "Heikin Ashi" },
  { value: "bars", label: "Bars" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
];

/** "FX_IDC:EURUSD" → "EURUSD"; watchlists and the URL carry plain tickers. */
function toTicker(symbol: string): string {
  const value = symbol.trim().toUpperCase();
  const colon = value.lastIndexOf(":");
  return colon >= 0 ? value.slice(colon + 1) : value;
}

/** Accepts "eur/usd", "OANDA:EURUSD" and "XAUUSD" as the same ticker. */
function normalizeInput(raw: string): string {
  const base = raw.trim().toUpperCase().split(":").pop() ?? "";
  return base.replace(/[^A-Z0-9.]/g, "");
}

function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 2 : abs >= 10 ? 3 : abs >= 1 ? 4 : 5;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function formatChange(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function toneFor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return "text-muted";
  return value > 0 ? "text-up" : "text-down";
}

/**
 * The Chart page shell. The TradingView widget supplies the analysis canvas and
 * autosaves drawings/indicators per browser; this component adds the trader's
 * own app-styled watchlist, live quotes, quick chart settings, fullscreen and
 * debounced preference saving.
 */
export function ChartWorkspace({
  initialSymbol,
  initialWatchlist,
  initialSettings,
}: {
  initialSymbol: string;
  initialWatchlist: string[];
  initialSettings: TvSettings;
}) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [settings, setSettings] = useState<TvSettings>(initialSettings);
  const [watchlist, setWatchlist] = useState<string[]>(initialWatchlist);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [draft, setDraft] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  /** null = follow the viewport: docked on desktop, closed on mobile. */
  const [panelOpen, setPanelOpen] = useState<boolean | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );
  const panelVisible = panelOpen ?? isDesktop;

  const shellRef = useRef<HTMLDivElement | null>(null);
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<Record<string, unknown>>({});
  const flushTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  const activeTicker = toTicker(symbol);
  const activeQuote = quotes[activeTicker];
  const chartSymbol = useMemo(() => toTradingViewSymbol(symbol), [symbol]);

  /* ------------------------------------------------------ autosave plumbing */

  const send = useCallback(async (patch: Record<string, unknown>) => {
    if (Object.keys(patch).length === 0) return;
    setSaveState("saving");
    try {
      const res = await fetch("/api/chart-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("save");
      setSaveState("saved");
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => setSaveState("idle"), 2000);
    } catch {
      setSaveState("error");
    }
  }, []);

  const persist = useCallback(
    (patch: Record<string, unknown>) => {
      pendingRef.current = { ...pendingRef.current, ...patch };
      if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = window.setTimeout(() => {
        const body = pendingRef.current;
        pendingRef.current = {};
        void send(body);
      }, 450);
    },
    [send],
  );

  /* A refresh or tab close inside the debounce window still saves. */
  useEffect(() => {
    const flush = () => {
      const body = pendingRef.current;
      if (Object.keys(body).length === 0) return;
      pendingRef.current = {};
      void fetch("/api/chart-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {});
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      flush();
    };
  }, []);

  /* ------------------------------------------------------------ navigation */

  const writeUrlSymbol = useCallback((ticker: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("symbol", ticker);
    window.history.replaceState(null, "", url);
  }, []);

  const selectSymbol = useCallback(
    (ticker: string) => {
      setSymbol(ticker);
      writeUrlSymbol(ticker);
      if (!window.matchMedia(DESKTOP_QUERY).matches) setPanelOpen(false);
    },
    [writeUrlSymbol],
  );

  const handleWidgetSymbol = useCallback(
    (raw: string) => {
      setSymbol(raw);
      writeUrlSymbol(toTicker(raw));
    },
    [writeUrlSymbol],
  );

  const handleWidgetSettings = useCallback(
    (next: Partial<TvSettings>) => {
      setSettings((current) => ({ ...current, ...next }));
      persist({ ...next });
    },
    [persist],
  );

  /* -------------------------------------------------------------- watchlist */

  const addSymbol = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ticker = normalizeInput(draft);
    if (!ticker) {
      setAddError("Enter a ticker, for example EURUSD or NAS100.");
      return;
    }
    if (!SYMBOL_PATTERN.test(ticker)) {
      setAddError("Use a ticker such as EURUSD, XAUUSD, NAS100 or BTCUSD.");
      return;
    }
    if (watchlist.includes(ticker)) {
      setDraft("");
      setAddError(null);
      return;
    }
    if (watchlist.length >= MAX_WATCHLIST) {
      setAddError(`The watchlist holds up to ${MAX_WATCHLIST} symbols.`);
      return;
    }
    const next = [...watchlist, ticker];
    setWatchlist(next);
    setDraft("");
    setAddError(null);
    persist({ watchlist: next });
  };

  const removeSymbol = (ticker: string) => {
    const next = watchlist.filter((item) => item !== ticker);
    setWatchlist(next);
    setAddError(null);
    persist({ watchlist: next });
    if (activeTicker === ticker && next[0]) selectSymbol(next[0]);
  };

  /* Quotes are fetched as one batch and refreshed while the tab is visible. */
  useEffect(() => {
    if (watchlist.length === 0) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch(`/api/chart/quotes?symbols=${encodeURIComponent(watchlist.join(","))}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { quotes?: Record<string, Quote> };
        if (!controller.signal.aborted) setQuotes(data.quotes ?? {});
      } catch {
        /* Quotes are decorative; the watchlist still works without them. */
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [watchlist]);

  /* --------------------------------------------------------------- layout */

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!settingsWrapRef.current?.contains(event.target as Node)) setSettingsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shellRef.current?.requestFullscreen();
    } catch {
      /* Some embedded browsers deny fullscreen; the page still works. */
    }
  };

  const updateSettings = (patch: Partial<TvSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    persist({ ...patch });
  };

  const saveLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "saved"
        ? "Saved"
        : saveState === "error"
          ? "Not saved"
          : "Autosave";

  return (
    <div
      ref={shellRef}
      className="chart-fullbleed relative flex flex-col overflow-hidden border-line bg-panel text-fg"
    >
      {/* ------------------------------------------------------------- header */}
      <header className="relative z-40 flex h-11 shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5 sm:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <SymbolLogo symbol={activeTicker} size={22} />
          <span className="num truncate text-[13px] font-semibold tracking-[-0.1px]">{activeTicker}</span>
          {activeQuote?.change !== null && activeQuote?.change !== undefined && (
            <span
              className={`num hidden shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium sm:inline-flex ${toneFor(
                activeQuote.change,
              )} bg-panel-2`}
            >
              {formatChange(activeQuote.change)}
            </span>
          )}
        </div>

        <span
          className={`ml-1 hidden items-center gap-1 text-[10px] font-medium sm:inline-flex ${
            saveState === "error" ? "text-down" : "text-dim"
          }`}
          title="Drawings, indicators and chart settings save automatically."
        >
          {saveState === "saving" ? (
            <span className="h-2.5 w-2.5 animate-spin rounded-full border border-line-2 border-t-brand" />
          ) : saveState === "error" ? (
            <Icon name="info" size={11} />
          ) : (
            <Icon name="checkCircle" size={11} />
          )}
          {saveLabel}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <div ref={settingsWrapRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-label="Chart settings"
              aria-expanded={settingsOpen}
              title="Chart settings"
              className={`icon-button h-8 w-8 ${settingsOpen ? "bg-panel-2 text-fg" : ""}`}
            >
              <Icon name="settings" size={15} />
            </button>

            {settingsOpen && (
              <div
                role="dialog"
                aria-label="Chart settings"
                className="absolute right-0 top-full z-50 mt-1.5 w-[268px] rounded-xl border border-line bg-panel p-3 shadow-[0_14px_38px_rgba(24,36,59,0.16)]"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] font-semibold tracking-[0.01em]">Chart settings</h2>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="icon-button h-6 w-6"
                    aria-label="Close chart settings"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.09em] text-dim">Interval</p>
                    <div className="grid grid-cols-4 gap-1">
                      {INTERVALS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => updateSettings({ interval: option.value })}
                          aria-pressed={settings.interval === option.value}
                          className={`num h-7 rounded-md text-[11px] font-semibold transition-colors ${
                            settings.interval === option.value
                              ? "bg-brand text-white"
                              : "bg-panel-2 text-muted hover:text-fg"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.09em] text-dim">Style</p>
                    <div className="grid grid-cols-3 gap-1">
                      {CHART_TYPES.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => updateSettings({ chartType: option.value })}
                          aria-pressed={settings.chartType === option.value}
                          className={`h-7 rounded-md px-1 text-[10.5px] font-medium transition-colors ${
                            settings.chartType === option.value
                              ? "bg-brand text-white"
                              : "bg-panel-2 text-muted hover:text-fg"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.09em] text-dim">Theme</p>
                      <div className="flex rounded-md bg-panel-2 p-0.5">
                        {(["light", "dark"] as TvTheme[]).map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => updateSettings({ theme: value })}
                            aria-pressed={settings.theme === value}
                            className={`h-6 flex-1 rounded text-[10.5px] font-medium capitalize transition-colors ${
                              settings.theme === value ? "bg-white text-fg shadow-sm" : "text-muted hover:text-fg"
                            }`}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.09em] text-dim">Time</p>
                      <div className="flex rounded-md bg-panel-2 p-0.5">
                        {(
                          [
                            { value: "Etc/UTC", label: "UTC" },
                            { value: "exchange", label: "Exch." },
                          ] as { value: TvTimezone; label: string }[]
                        ).map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => updateSettings({ timezone: option.value })}
                            aria-pressed={settings.timezone === option.value}
                            className={`h-6 flex-1 rounded text-[10.5px] font-medium transition-colors ${
                              settings.timezone === option.value
                                ? "bg-white text-fg shadow-sm"
                                : "text-muted hover:text-fg"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="mt-3 border-t border-line pt-2.5 text-[10px] leading-relaxed text-dim">
                  Drawings, indicators and chart changes save automatically for this account.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="icon-button h-8 w-8"
          >
            <Icon name={fullscreen ? "exitFullscreen" : "fit"} size={15} />
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen(!panelVisible)}
            aria-label={panelVisible ? "Hide watchlist" : "Show watchlist"}
            aria-expanded={panelVisible}
            title={panelVisible ? "Hide watchlist" : "Show watchlist"}
            className={`icon-button h-8 w-8 ${panelVisible ? "bg-brand/8 text-brand" : ""}`}
          >
            <Icon name="panel" size={15} />
          </button>
        </div>
      </header>

      {/* --------------------------------------------------------------- body */}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <TradingViewChart
            symbol={chartSymbol}
            settings={settings}
            onSymbolChange={handleWidgetSymbol}
            onSettingsChange={handleWidgetSettings}
            className="h-full w-full"
          />
        </div>

        {panelVisible && (
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Close watchlist"
            className="absolute inset-0 z-20 cursor-default bg-fg/20 lg:hidden"
          />
        )}

        <aside
          aria-label="Watchlist"
          className={`${
            panelVisible ? "flex" : "hidden"
          } absolute inset-y-0 right-0 z-30 w-[272px] shrink-0 flex-col border-l border-line bg-panel shadow-[-10px_0_30px_rgba(24,36,59,0.10)] lg:static lg:z-auto lg:shadow-none`}
        >
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3">
            <h2 className="text-[11px] font-semibold">Watchlist</h2>
            <span className="num text-[10px] text-dim">{watchlist.length}</span>
          </div>

          <form onSubmit={addSymbol} className="shrink-0 border-b border-line bg-panel-2/40 p-2">
            <div className="flex items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <Icon
                  name="search"
                  size={12}
                  className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-dim"
                />
                <input
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="Add symbol"
                  aria-label="Add a symbol to the watchlist"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-8 w-full rounded-lg border border-line-2 bg-white pl-7 pr-2 text-[11.5px] text-fg outline-none transition-colors placeholder:text-dim focus:border-brand/50"
                />
              </div>
              <button
                type="submit"
                aria-label="Add symbol"
                title="Add symbol"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white transition-colors hover:bg-brand-2"
              >
                <Icon name="plus" size={14} />
              </button>
            </div>
            {addError && <p className="mt-1.5 px-0.5 text-[9.5px] leading-snug text-down">{addError}</p>}
          </form>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {watchlist.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/7 text-brand">
                  <Icon name="chart" size={17} />
                </span>
                <p className="text-[11px] font-medium">No symbols yet</p>
                <p className="text-[10px] leading-relaxed text-muted">
                  Add the markets you follow to jump between them without leaving the chart.
                </p>
              </div>
            ) : (
              <ul>
                {watchlist.map((ticker) => {
                  const quote = quotes[ticker];
                  const active = ticker === activeTicker;
                  return (
                    <li
                      key={ticker}
                      className={`group flex items-center gap-1 border-b border-line/70 border-l-2 pr-1.5 transition-colors ${
                        active
                          ? "border-l-brand bg-brand/[0.055]"
                          : "border-l-transparent hover:bg-panel-2/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectSymbol(ticker)}
                        aria-current={active ? "true" : undefined}
                        className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-2 text-left"
                      >
                        <SymbolLogo symbol={ticker} size={22} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="num truncate text-[12px] font-semibold leading-tight">{ticker}</span>
                            {active && <span className="h-1 w-1 shrink-0 rounded-full bg-brand" />}
                          </span>
                          <span className="mt-0.5 block truncate text-[9.5px] leading-tight text-dim">
                            {quote?.description ?? "—"}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="num block text-[11px] font-medium leading-tight">
                            {formatPrice(quote?.close)}
                          </span>
                          <span className={`num mt-0.5 block text-[9.5px] font-medium leading-tight ${toneFor(quote?.change)}`}>
                            {formatChange(quote?.change)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSymbol(ticker)}
                        aria-label={`Remove ${ticker} from the watchlist`}
                        title={`Remove ${ticker}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-dim opacity-0 transition-colors hover:bg-down/10 hover:text-down focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <Icon name="close" size={11} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="shrink-0 border-t border-line bg-panel-2/30 px-3 py-2">
            <p className="text-[9.5px] leading-relaxed text-dim">
              Quotes refresh every 30 seconds. Click a symbol to load it on the chart.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
