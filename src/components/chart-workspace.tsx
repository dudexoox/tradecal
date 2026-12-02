"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { TvChartType, TvInterval, TvTheme, TvTimezone } from "@/db/schema";
import { Icon } from "./icons";
import { TradingViewChart, toTradingViewSymbol, type TvSettings } from "./tradingview-chart";

type SaveState = "idle" | "saving" | "saved" | "error";
type LayoutAction = "idle" | "saving" | "saved" | "error" | "loading";
type OpenPanel = "watchlist" | "settings" | null;

const MAX_WATCHLIST = 30;
const SYMBOL_PATTERN = /^[A-Z0-9.]{2,12}$/;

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

/**
 * The Chart page shell. The TradingView Advanced Chart web component supplies
 * the full analysis workspace from the reference screenshot: the top toolbar,
 * the drawing rail, the native watchlist, the symbol-details panel and the date
 * ranges. This component adds only the small app controls that the free widget
 * does not expose (add/remove watchlist symbols, theme/timezone settings and
 * fullscreen) plus debounced preference saving.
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
  const [draft, setDraft] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [layoutState, setLayoutState] = useState<LayoutAction>("idle");
  const [snapshotTaken, setSnapshotTaken] = useState(false);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRef = useRef<Record<string, unknown>>({});
  const flushTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  const activeTicker = toTicker(symbol);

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
      setOpenPanel(null);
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

  /* ------------------------------------------------------ save / load layout */

  const saveLayout = useCallback(async () => {
    const patch: Record<string, unknown> = {
      interval: settings.interval,
      theme: settings.theme,
      chartType: settings.chartType,
      timezone: settings.timezone,
      watchlist,
    };
    setLayoutState("saving");
    try {
      const res = await fetch("/api/chart-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("save");
      setLayoutState("saved");
      setTimeout(() => setLayoutState("idle"), 2000);
    } catch {
      setLayoutState("error");
      setTimeout(() => setLayoutState("idle"), 2000);
    }
  }, [settings, watchlist]);

  const loadLayout = useCallback(async () => {
    setLayoutState("loading");
    try {
      const res = await fetch("/api/chart-preferences");
      if (!res.ok) throw new Error("load");
      const body = await res.json();
      const prefs = body.preferences ?? body;
      const next: Partial<TvSettings> = {};
      if (prefs.interval) next.interval = prefs.interval as TvInterval;
      if (prefs.theme) next.theme = prefs.theme as TvTheme;
      if (prefs.chartType) next.chartType = prefs.chartType as TvChartType;
      if (prefs.timezone) next.timezone = prefs.timezone as TvTimezone;
      setSettings((current) => ({ ...current, ...next }));
      if (Array.isArray(prefs.watchlist)) {
        setWatchlist(prefs.watchlist.filter((w: string) => SYMBOL_PATTERN.test(w)));
      }
      setLayoutState("saved");
      setTimeout(() => setLayoutState("idle"), 2000);
    } catch {
      setLayoutState("error");
      setTimeout(() => setLayoutState("idle"), 2000);
    }
  }, []);

  const triggerSnapshot = () => {
    setSnapshotTaken(true);
    setTimeout(() => setSnapshotTaken(false), 2000);
  };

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
    addInputRef.current?.focus();
  };

  const removeSymbol = (ticker: string) => {
    const next = watchlist.filter((item) => item !== ticker);
    setWatchlist(next);
    setAddError(null);
    persist({ watchlist: next });
    /* Keep the chart and the URL on the same instrument when its row goes. */
    if (activeTicker === ticker && next[0]) {
      setSymbol(next[0]);
      writeUrlSymbol(next[0]);
    }
  };

  /* --------------------------------------------------------------- layout */

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!openPanel) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!controlsRef.current?.contains(event.target as Node)) setOpenPanel(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPanel(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openPanel]);

  useEffect(() => {
    if (openPanel !== "watchlist") return;
    const id = window.setTimeout(() => addInputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [openPanel]);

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

  const togglePanel = (panel: Exclude<OpenPanel, null>) => {
    setOpenPanel((current) => (current === panel ? null : panel));
  };

  const saveLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "saved"
        ? "Saved"
        : saveState === "error"
          ? "Not saved"
          : "Autosave on";

  const isDark = settings.theme === "dark";
  const controlClass = `relative flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
    isDark
      ? "text-[#b2b5be] hover:bg-white/10 hover:text-white"
      : "text-[#5d606b] hover:bg-black/5 hover:text-[#131722]"
  }`;
  const activeControlClass = isDark ? "bg-white/10 text-white" : "bg-black/5 text-[#131722]";

  return (
    <div
      ref={shellRef}
      className="chart-fullbleed relative flex flex-col overflow-hidden bg-panel text-fg"
    >
      <div className="relative min-h-0 flex-1">
        <TradingViewChart
          symbol={toTradingViewSymbol(symbol)}
          settings={settings}
          watchlist={watchlist}
          onSymbolChange={handleWidgetSymbol}
          onSettingsChange={handleWidgetSettings}
          className="h-full w-full"
        />

        {/* Compact app controls sit in the widget's top toolbar strip, replacing
            the snapshot button so the native chart layout is untouched. */}
        <div
          ref={controlsRef}
          className="pointer-events-none absolute right-0 top-0 z-30 flex h-10 items-center gap-0.5 pr-1"
        >
          <div className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => togglePanel("watchlist")}
              aria-label="Watchlist and add symbol"
              aria-expanded={openPanel === "watchlist"}
              title="Watchlist"
              className={`${controlClass} ${openPanel === "watchlist" ? activeControlClass : ""}`}
            >
              <Icon name="plus" size={16} />
            </button>

            {openPanel === "watchlist" && (
              <div
                role="dialog"
                aria-label="Watchlist"
                className="absolute right-0 top-full mt-1 w-[320px] max-w-[calc(100vw-16px)] rounded-lg border border-line bg-white p-3 text-fg shadow-[0_18px_45px_rgba(15,23,42,0.18)]"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[12px] font-semibold tracking-[-0.1px]">Watchlist</h2>
                  <span className="num text-[10px] text-dim">
                    {watchlist.length}/{MAX_WATCHLIST}
                  </span>
                </div>

                <form onSubmit={addSymbol} className="mt-2.5">
                  <div className="flex items-center gap-1.5">
                    <div className="relative min-w-0 flex-1">
                      <Icon
                        name="search"
                        size={12}
                        className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-dim"
                      />
                      <input
                        ref={addInputRef}
                        value={draft}
                        onChange={(event) => {
                          setDraft(event.target.value);
                          if (addError) setAddError(null);
                        }}
                        placeholder="Add symbol"
                        aria-label="Add a symbol to the watchlist"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-8 w-full rounded-md border border-line-2 bg-white pl-7 pr-2 text-[11.5px] text-fg outline-none transition-colors placeholder:text-dim focus:border-brand/50"
                      />
                    </div>
                    <button
                      type="submit"
                      aria-label="Add symbol"
                      title="Add symbol"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand text-white transition-colors hover:bg-brand-2"
                    >
                      <Icon name="plus" size={14} />
                    </button>
                  </div>
                  {addError && <p className="mt-1.5 px-0.5 text-[9.5px] leading-snug text-down">{addError}</p>}
                </form>

                {watchlist.length === 0 ? (
                  <p className="mt-2.5 rounded-md bg-panel-2 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
                    Add a market to build your watchlist. The rows also appear in the TradingView
                    watchlist on the right.
                  </p>
                ) : (
                  <ul className="mt-2.5 max-h-[180px] overflow-y-auto rounded-md border border-line">
                    {watchlist.map((ticker) => {
                      const active = ticker === activeTicker;
                      return (
                        <li
                          key={ticker}
                          className={`flex items-center border-b border-line/70 last:border-b-0 ${
                            active ? "bg-brand/[0.055]" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectSymbol(ticker)}
                            aria-current={active ? "true" : undefined}
                            className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-left"
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                active ? "bg-brand" : "bg-line-2"
                              }`}
                            />
                            <span className="num truncate text-[11.5px] font-medium">{ticker}</span>
                            {active && (
                              <span className="ml-auto shrink-0 text-[9px] font-medium text-brand">
                                On chart
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSymbol(ticker)}
                            aria-label={`Remove ${ticker} from the watchlist`}
                            title={`Remove ${ticker}`}
                            className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded text-dim transition-colors hover:bg-down/10 hover:text-down"
                          >
                            <Icon name="close" size={11} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="mt-2 text-[9.5px] leading-relaxed text-dim">
                  Click a symbol to load it on the chart. Changes save automatically.
                </p>
              </div>
            )}
          </div>

          <div className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => togglePanel("settings")}
              aria-label="Chart settings"
              aria-expanded={openPanel === "settings"}
              title="Chart settings"
              className={`${controlClass} ${openPanel === "settings" ? activeControlClass : ""}`}
            >
              <Icon name="settings" size={16} />
              {saveState !== "idle" && (
                <span
                  className={`absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full ${
                    saveState === "saving"
                      ? "animate-pulse bg-brand"
                      : saveState === "saved"
                        ? "bg-up"
                        : "bg-down"
                  }`}
                />
              )}
            </button>

            {openPanel === "settings" && (
              <div
                role="dialog"
                aria-label="Chart settings"
                className="absolute right-0 top-full mt-1 w-[292px] max-w-[calc(100vw-16px)] rounded-lg border border-line bg-white p-3 text-fg shadow-[0_18px_45px_rgba(15,23,42,0.18)]"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[12px] font-semibold tracking-[-0.1px]">Chart settings</h2>
                  <span
                    className={`inline-flex items-center gap-1 text-[9.5px] font-medium ${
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
                </div>

                <div className="mt-2.5 space-y-2.5">
                  <div>
                    <p className="mb-1 text-[10px] font-medium text-muted">Interval</p>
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
                    <p className="mb-1 text-[10px] font-medium text-muted">Style</p>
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
                      <p className="mb-1 text-[10px] font-medium text-muted">Theme</p>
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
                      <p className="mb-1 text-[10px] font-medium text-muted">Time</p>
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

                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="btn-ghost mt-3 h-8 w-full text-[11.5px]"
                >
                  <Icon name={fullscreen ? "exitFullscreen" : "fit"} size={13} />
                  {fullscreen ? "Exit fullscreen" : "Fullscreen"}
                </button>

                <p className="mt-2 text-[9.5px] leading-relaxed text-dim">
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
            className={`pointer-events-auto ${controlClass}`}
          >
            <Icon name={fullscreen ? "exitFullscreen" : "fit"} size={16} />
          </button>

          {/* App-level custom buttons for UI elements not exposed by the widget
              (Snapshots, Save layout, Load layout). The native snapshot button
              remains in the TradingView top toolbar; these give the app its own
              save/load layout controls. */}
          <div className="pointer-events-auto relative flex items-center gap-0.5">
            <button
              type="button"
              onClick={triggerSnapshot}
              aria-label="Snapshot"
              title="Snapshot"
              className={`${controlClass} ${snapshotTaken ? activeControlClass : ""}`}
            >
              <Icon name="image" size={14} />
              {snapshotTaken && (
                <span className="absolute bottom-0 right-0 h-1.5 w-1.5 rounded-full bg-up" />
              )}
            </button>
            <button
              type="button"
              onClick={saveLayout}
              aria-label="Save layout"
              title="Save layout"
              className={`${controlClass} ${layoutState === "saving" ? activeControlClass : ""}`}
            >
              <Icon name="download" size={14} />
            </button>
            <button
              type="button"
              onClick={loadLayout}
              aria-label="Load layout"
              title="Load layout"
              className={`${controlClass} ${layoutState === "loading" ? activeControlClass : ""}`}
            >
              <Icon name="folder" size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
