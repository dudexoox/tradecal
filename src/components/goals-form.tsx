"use client";

import { useActionState, useState } from "react";
import { saveGoals } from "@/app/goals-actions";
import type { FormState } from "@/app/actions";
import type { TradingGoal } from "@/db/schema";
import { TRADING_TIMEZONES } from "@/lib/guardrails";
import { Icon } from "./icons";

/** Every limit the trader can set, kept in one place. */
type LimitFields = {
  profitTarget: string;
  dailyLossLimit: string;
  maxLossLimit: string;
  maxRiskPerTrade: string;
  maxRiskPerTradePct: string;
  warnAtPct: string;
  maxTradesPerDay: string;
  maxOpenTrades: string;
  maxDailyProfit: string;
  tradingWindowEnabled: boolean;
  tradingWindowStart: string;
  tradingWindowEnd: string;
  tradingWindowTz: string;
  newsBlockEnabled: boolean;
  newsBlockMinutes: string;
};

function initial(goals: TradingGoal | null): LimitFields {
  return {
    profitTarget: goals?.profitTarget != null ? String(goals.profitTarget) : "",
    dailyLossLimit: goals?.dailyLossLimit != null ? String(goals.dailyLossLimit) : "",
    maxLossLimit: goals?.maxLossLimit != null ? String(goals.maxLossLimit) : "",
    maxRiskPerTrade: goals?.maxRiskPerTrade != null ? String(goals.maxRiskPerTrade) : "",
    maxRiskPerTradePct: goals?.maxRiskPerTradePct != null ? String(goals.maxRiskPerTradePct) : "",
    warnAtPct: String(goals?.warnAtPct ?? 80),
    maxTradesPerDay: goals?.maxTradesPerDay != null ? String(goals.maxTradesPerDay) : "",
    maxOpenTrades: goals?.maxOpenTrades != null ? String(goals.maxOpenTrades) : "",
    maxDailyProfit: goals?.maxDailyProfit != null ? String(goals.maxDailyProfit) : "",
    tradingWindowEnabled: goals?.tradingWindowEnabled ?? false,
    tradingWindowStart: goals?.tradingWindowStart ?? "",
    tradingWindowEnd: goals?.tradingWindowEnd ?? "",
    tradingWindowTz: goals?.tradingWindowTz ?? "UTC",
    newsBlockEnabled: goals?.newsBlockEnabled ?? false,
    newsBlockMinutes: goals?.newsBlockMinutes != null ? String(goals.newsBlockMinutes) : "15",
  };
}

export function GoalsForm({
  accountId,
  currency,
  goals,
  accountFallbacks,
}: {
  accountId: number;
  currency: string;
  goals: TradingGoal | null;
  accountFallbacks: { profitTarget: number; dailyLossLimit: number; maxLossLimit: number };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveGoals, null);
  /* Controlled so a rejected value never clears the whole form. */
  const [fields, setFields] = useState<LimitFields>(() => initial(goals));
  const set = (key: keyof LimitFields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));
  const toggle = (key: keyof LimitFields) => () =>
    setFields((current) => ({ ...current, [key]: !current[key] } as LimitFields));

  return (
    <form action={formAction} className="card overflow-hidden">
      <input type="hidden" name="accountId" value={accountId} />
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-xs font-semibold">Limits</h2>
        <span className="text-[10px] text-muted">Leave an amount blank to use the account objective</span>
      </div>

      <div className="space-y-5 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-dim">Risk & discipline</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <AmountField
            name="profitTarget"
            label="Profit target"
            currency={currency}
            value={fields.profitTarget}
            onChange={set("profitTarget")}
            fallback={`${accountFallbacks.profitTarget.toFixed(2)} from the account target`}
          />
          <AmountField
            name="dailyLossLimit"
            label="Daily loss limit"
            currency={currency}
            value={fields.dailyLossLimit}
            onChange={set("dailyLossLimit")}
            fallback={`${accountFallbacks.dailyLossLimit.toFixed(2)} from the account limit`}
          />
          <AmountField
            name="maxLossLimit"
            label="Total loss limit"
            currency={currency}
            value={fields.maxLossLimit}
            onChange={set("maxLossLimit")}
            fallback={`${accountFallbacks.maxLossLimit.toFixed(2)} from the account limit`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <AmountField
            name="maxRiskPerTrade"
            label="Risk per trade"
            currency={currency}
            value={fields.maxRiskPerTrade}
            onChange={set("maxRiskPerTrade")}
          />
          <div>
            <label className="label" htmlFor="maxRiskPerTradePct">
              Risk per trade (%)
            </label>
            <input
              id="maxRiskPerTradePct"
              name="maxRiskPerTradePct"
              type="number"
              min={0}
              max={100}
              step="0.1"
              inputMode="decimal"
              value={fields.maxRiskPerTradePct}
              onChange={(event) => set("maxRiskPerTradePct")(event.target.value)}
              placeholder="1.0"
              className="field num"
            />
            <p className="mt-1.5 text-[10px] text-dim">Of the current balance</p>
          </div>
          <div>
            <label className="label" htmlFor="warnAtPct">
              Warn me at (%)
            </label>
            <input
              id="warnAtPct"
              name="warnAtPct"
              type="number"
              min={10}
              max={100}
              step={1}
              inputMode="numeric"
              value={fields.warnAtPct}
              onChange={(event) => set("warnAtPct")(event.target.value)}
              className="field num"
            />
            <p className="mt-1.5 text-[10px] text-dim">Warning threshold for every limit</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <AmountField
            name="maxDailyProfit"
            label="Max daily profit"
            currency={currency}
            value={fields.maxDailyProfit}
            onChange={set("maxDailyProfit")}
          />
          <div>
            <label className="label" htmlFor="maxTradesPerDay">
              Max trades per day
            </label>
            <input
              id="maxTradesPerDay"
              name="maxTradesPerDay"
              type="number"
              min={0}
              max={500}
              step={1}
              inputMode="numeric"
              value={fields.maxTradesPerDay}
              onChange={(event) => set("maxTradesPerDay")(event.target.value)}
              placeholder="3"
              className="field num"
            />
            <p className="mt-1.5 text-[10px] text-dim">Blank = no trade-count limit</p>
          </div>
          <div>
            <label className="label" htmlFor="maxOpenTrades">
              Max open trades
            </label>
            <input
              id="maxOpenTrades"
              name="maxOpenTrades"
              type="number"
              min={0}
              max={500}
              step={1}
              inputMode="numeric"
              value={fields.maxOpenTrades}
              onChange={(event) => set("maxOpenTrades")(event.target.value)}
              placeholder="2"
              className="field num"
            />
            <p className="mt-1.5 text-[10px] text-dim">Blank = no open-position limit</p>
          </div>
        </div>

        {/* --------------------------- trading restrictions --------------------------- */}
        <div className="border-t border-line pt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-dim">Trading restrictions</p>
        </div>

        <ToggleRow
          id="tradingWindowEnabled"
          name="tradingWindowEnabled"
          label="Trading window"
          hint="Only trade inside this window. Outside it, tradeCal locks new trades for you."
          checked={fields.tradingWindowEnabled}
          onToggle={toggle("tradingWindowEnabled")}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="tradingWindowStart">
                Start
              </label>
              <input
                id="tradingWindowStart"
                name="tradingWindowStart"
                type="time"
                value={fields.tradingWindowStart}
                onChange={(event) => set("tradingWindowStart")(event.target.value)}
                className="field num"
              />
            </div>
            <div>
              <label className="label" htmlFor="tradingWindowEnd">
                End
              </label>
              <input
                id="tradingWindowEnd"
                name="tradingWindowEnd"
                type="time"
                value={fields.tradingWindowEnd}
                onChange={(event) => set("tradingWindowEnd")(event.target.value)}
                className="field num"
              />
            </div>
            <div>
              <label className="label" htmlFor="tradingWindowTz">
                Timezone
              </label>
              <select
                id="tradingWindowTz"
                name="tradingWindowTz"
                value={fields.tradingWindowTz}
                onChange={(event) => set("tradingWindowTz")(event.target.value)}
                className="field"
              >
                {TRADING_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </ToggleRow>

        <ToggleRow
          id="newsBlockEnabled"
          name="newsBlockEnabled"
          label="News block"
          hint="No new trade from this many minutes before a high-impact release until the same time after it."
          checked={fields.newsBlockEnabled}
          onToggle={toggle("newsBlockEnabled")}
        >
          <div className="max-w-[220px]">
            <label className="label" htmlFor="newsBlockMinutes">
              Minutes before & after
            </label>
            <input
              id="newsBlockMinutes"
              name="newsBlockMinutes"
              type="number"
              min={0}
              max={1440}
              step={5}
              inputMode="numeric"
              value={fields.newsBlockMinutes}
              onChange={(event) => set("newsBlockMinutes")(event.target.value)}
              className="field num"
            />
            <p className="mt-1.5 text-[10px] text-dim">
              Events come from the <a href="/news" className="text-brand hover:underline">News calendar</a>.
            </p>
          </div>
        </ToggleRow>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-down/7 px-3 py-2 text-[11px] text-down">
            {state.error}
          </p>
        )}
        {state?.ok && (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-up/7 px-3 py-2 text-[11px] text-up">
            <Icon name="checkCircle" size={14} />
            Limits saved.
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
        <span className="text-[10px] text-muted">Applies to this account only</span>
        <button type="submit" disabled={pending} className="btn-primary h-9">
          <Icon name="check" size={14} />
          {pending ? "Saving…" : "Save limits"}
        </button>
      </div>
    </form>
  );
}

/** A restriction that can be switched on and off, with its own settings. */
function ToggleRow({
  id,
  name,
  label,
  hint,
  checked,
  onToggle,
  children,
}: {
  id: string;
  name: string;
  label: string;
  hint: string;
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-panel-2/40 p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          id={id}
          role="switch"
          aria-checked={checked}
          onClick={onToggle}
          className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${
            checked ? "bg-brand" : "bg-line-2"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
              checked ? "translate-x-[18px]" : "translate-x-0.5"
            }`}
          />
        </button>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block text-xs font-medium">
            {label}
          </label>
          <p className="mt-1 text-[10px] leading-relaxed text-muted">{hint}</p>
        </div>
      </div>
      {/* The checkbox is submitted with the form; the button above only mirrors it in the UI. */}
      <input type="checkbox" name={name} checked={checked} readOnly className="sr-only" />
      {checked && <div className="mt-4 pl-12">{children}</div>}
    </div>
  );
}

function AmountField({  name,
  label,
  currency,
  value,
  onChange,
  fallback,
}: {
  name: string;
  label: string;
  currency: string;
  value: string;
  onChange: (value: string) => void;
  fallback?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="—"
        className="field num"
      />
      <p className="mt-1.5 text-[10px] text-dim">
        {fallback ? `${fallback}` : `Blank = no ${label.toLowerCase()} set`}
        <span className="ml-1 opacity-60">({currency})</span>
      </p>
    </div>
  );
}
