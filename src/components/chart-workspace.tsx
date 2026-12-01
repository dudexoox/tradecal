"use client";

import { useState } from "react";
import type { TvChartType, TvInterval, TvTheme, TvTimezone } from "@/db/schema";
import { Icon } from "./icons";
import { SymbolLogo } from "./symbol-logo";
import { TradingViewChart, TV_DEFAULTS, toTradingViewSymbol, type TvSettings } from "./tradingview-chart";

const INTERVALS: { value: TvInterval; label: string }[] = [
  { value: "1", label: "1 min" },
  { value: "3", label: "3 min" },
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
  { value: "60", label: "1 hour" },
  { value: "120", label: "2 hours" },
  { value: "180", label: "3 hours" },
  { value: "240", label: "4 hours" },
  { value: "D", label: "1 day" },
  { value: "W", label: "1 week" },
];

const CHART_TYPES: { value: TvChartType; label: string }[] = [
  { value: "candles", label: "Candles" },
  { value: "bars", label: "Bars" },
  { value: "hollow-candles", label: "Hollow candles" },
  { value: "heikin-ashi", label: "Heikin Ashi" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
];

const THEMES: { value: TvTheme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const TIMEZONES: { value: TvTimezone; label: string }[] = [
  { value: "Etc/UTC", label: "UTC" },
  { value: "exchange", label: "Exchange" },
];

const selectClass =
  "h-8 rounded-md border border-line-2 bg-white px-2 text-[11px] font-semibold text-fg outline-none focus:border-brand";

/**
 * The Chart page: one full-height TradingView Advanced Chart with a slim
 * instrument row on top. The widget supplies the real TradingView toolset
 * (symbol search, drawings, indicators, details, snapshots, date ranges);
 * this bar only switches symbol and persists the wrapper preferences.
 */
export function ChartWorkspace({
  symbols,
  initialSymbol,
  accountName,
  initialSettings,
  hasSaved,
}: {
  symbols: string[];
  initialSymbol: string;
  accountName: string | null;
  initialSettings: TvSettings;
  hasSaved: boolean;
}) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [settings, setSettings] = useState<TvSettings>(initialSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [saved, setSaved] = useState(hasSaved);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const chooseSymbol = (next: string) => {
    setSymbol(next);
    const url = new URL(window.location.href);
    url.searchParams.set("symbol", next);
    window.history.replaceState(null, "", url);
  };

  const update = <K extends keyof TvSettings>(key: K, value: TvSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setMessage(null);
  };

  const save = async (next: TvSettings = settings) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/chart-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error(res.status === 401 ? "Sign in required" : "Could not save chart settings");
      setSettings(next);
      setSaved(true);
      setDirty(false);
      setMessage("Saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save chart settings");
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setSettings(TV_DEFAULTS);
    setDirty(true);
    void save(TV_DEFAULTS);
  };

  return (
    <div className="chart-fullbleed flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-2.5 sm:px-6">
        <div className="flex shrink-0 items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand/8 text-brand">
            <Icon name="candles" size={16} />
          </span>
          <span className="text-[13px] font-semibold tracking-[-0.1px]">Chart</span>
          {accountName && <span className="hidden text-[11px] text-muted sm:inline">· {accountName}</span>}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          {symbols.map((item) => {
            const active = item === symbol;
            return (
              <button
                key={item}
                type="button"
                onClick={() => chooseSymbol(item)}
                aria-pressed={active}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-brand/35 bg-brand/8 text-brand"
                    : "border-line bg-white text-muted hover:border-line-2 hover:bg-panel-2 hover:text-fg"
                }`}
              >
                <SymbolLogo symbol={item} size={16} />
                {item}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowSettings((open) => !open)}
          aria-expanded={showSettings}
          className={`btn-ghost h-8 shrink-0 gap-1.5 px-3 text-[11px] ${showSettings ? "border-brand/35 bg-brand/8 text-brand" : ""}`}
        >
          <Icon name="settings" size={13} />
          Settings
        </button>
      </div>

      {showSettings && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-line bg-panel-2/50 px-4 py-3 sm:px-6">
          <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
            Interval
            <select
              aria-label="Chart interval"
              className={selectClass}
              value={settings.interval}
              onChange={(e) => update("interval", e.target.value as TvInterval)}
            >
              {INTERVALS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
            Style
            <select
              aria-label="Chart style"
              className={selectClass}
              value={settings.chartType}
              onChange={(e) => update("chartType", e.target.value as TvChartType)}
            >
              {CHART_TYPES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
            Theme
            <select
              aria-label="Chart theme"
              className={selectClass}
              value={settings.theme}
              onChange={(e) => update("theme", e.target.value as TvTheme)}
            >
              {THEMES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
            Time
            <select
              aria-label="Chart timezone"
              className={selectClass}
              value={settings.timezone}
              onChange={(e) => update("timezone", e.target.value as TvTimezone)}
            >
              {TIMEZONES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
            <input
              type="checkbox"
              checked={settings.showDrawingToolbar}
              onChange={(e) => update("showDrawingToolbar", e.target.checked)}
              className="h-3.5 w-3.5 accent-brand"
            />
            Drawing tools
          </label>

          <div className="ml-auto flex items-center gap-2">
            <span className="text-[10px] text-dim" aria-live="polite">
              {message ?? (dirty ? "Unsaved changes" : saved ? "Setup saved" : "Using defaults")}
            </span>
            <button type="button" onClick={reset} disabled={saving} className="btn-ghost h-8 px-3 text-[11px]">
              Reset
            </button>
            <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary h-8 px-3 text-[11px]">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      <div className="relative min-h-0 flex-1 bg-white">
        <TradingViewChart symbol={symbol} settings={settings} className="absolute inset-0" />
      </div>

      <p className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-white px-4 py-1.5 text-[10px] text-dim sm:px-6">
        <span>{symbol} → {toTradingViewSymbol(symbol)} · market data by TradingView</span>
        <span>
          {settings.showDrawingToolbar ? "Drawing tools on" : "Drawing tools hidden"} · indicators and drawings are saved inside the widget
        </span>
      </p>
    </div>
  );
}
