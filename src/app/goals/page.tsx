import Link from "next/link";
import { GoalCard } from "@/components/goal-card";
import { GoalsForm } from "@/components/goals-form";
import { Icon } from "@/components/icons";
import { Empty, PageTitle, Pnl, SectionTitle, Stat } from "@/components/ui";
import { getActiveAccount, getGoals, getTrades } from "@/lib/data";
import { dayKey, fmtDateShort, fmtMoney, fmtPct } from "@/lib/format";
import { computeGoalStatus, goalWarnings, resolveGoals } from "@/lib/goals";
import { computeTradingLock, evaluateNewsBlock, evaluateTradingWindow } from "@/lib/guardrails";
import { getCalendarWindow, newsBlockWindowDays } from "@/lib/news-calendar-window";
import { computeStats, effectiveTime } from "@/lib/stats";

export const dynamic = "force-dynamic";

export default async function GoalsPage() {
  const { account } = await getActiveAccount();
  if (!account)
    return (
      <Empty
        title="Set the rules before the money moves"
        body="Add an account and tradeCal will track your targets, loss limits and risk caps for you."
        action={{ href: "/accounts?new=1", label: "Add account" }}
      />
    );

  const now = new Date();

  const [trades, goalRow] = await Promise.all([getTrades(account.id), getGoals(account.id)]);

  const blockMinutes = goalRow?.newsBlockMinutes ?? 0;

  /*
   * The window reaches back as far as the block does, so a release that
   * happened before midnight is still counted while its block is running.
   */
  const calendar = await getCalendarWindow(
    newsBlockWindowDays(blockMinutes),
    trades.map((trade) => trade.symbol),
    new Date(now.getTime() - blockMinutes * 60_000),
  );
  const news = calendar.events;

  const goals = resolveGoals(account, goalRow);
  const statuses = computeGoalStatus(account, goals, trades);
  const warnings = goalWarnings(statuses);
  const stats = computeStats(account, trades);
  const currency = account.currency;

  const breaches = warnings.filter((warning) => warning.level === "breach");
  const closeCalls = warnings.filter((warning) => warning.level === "warn");

  const dailyBreachDays = stats.days.filter((day) => goals.dailyLossLimit > 0 && -day.pnl >= goals.dailyLossLimit);
  const riskBreaches = trades.filter((trade) => {
    if (trade.riskAmount === null || trade.riskAmount <= 0) return false;
    if (goals.maxRiskPerTrade !== null && trade.riskAmount > goals.maxRiskPerTrade) return true;
    const balance = account.startingBalance + stats.netPnl;
    const limitFromPct =
      goals.maxRiskPerTradePct !== null ? Math.round((balance * goals.maxRiskPerTradePct) / 100 * 100) / 100 : null;
    return limitFromPct !== null && trade.riskAmount > limitFromPct;
  });

  const todayStatus = statuses.find((status) => status.key === "dailyLoss");

  /* ------------------------- trading restrictions & lock ------------------------ */
  const restrictions = {
    tradingWindowEnabled: goalRow?.tradingWindowEnabled ?? false,
    tradingWindowStart: goalRow?.tradingWindowStart ?? null,
    tradingWindowEnd: goalRow?.tradingWindowEnd ?? null,
    tradingWindowTz: goalRow?.tradingWindowTz ?? null,
    newsBlockEnabled: goalRow?.newsBlockEnabled ?? false,
    newsBlockMinutes: goalRow?.newsBlockMinutes ?? null,
  };
  const window = evaluateTradingWindow(restrictions, now);
  const newsBlock = evaluateNewsBlock(restrictions, news, now);
  const todayTrades = trades.filter((trade) => dayKey(effectiveTime(trade)) === dayKey(now));
  const todayPnl = todayTrades.reduce((sum, trade) => sum + trade.pnl, 0);
  const lock = computeTradingLock({
    window,
    news: newsBlock,
    lossLimitHit: goals.dailyLossLimit > 0 && -todayPnl >= goals.dailyLossLimit,
    profitTargetHit: goalRow?.maxDailyProfit != null && goalRow.maxDailyProfit > 0 && todayPnl >= goalRow.maxDailyProfit,
    tradesLimitHit: goals.maxTradesPerDay !== null && todayTrades.length >= goals.maxTradesPerDay,
  });

  return (
    <>
      <PageTitle
        title="Guardrails"
        subtitle={`The rules that protect ${account.name}. Rules first, results second.`}
        action={
          <Link href="/trades" className="btn-ghost">
            <Icon name="list" size={15} />
            Trade log
          </Link>
        }
      />

      <div className="space-y-5">
        {/* -------------------------------- status -------------------------------- */}
        <section
          className={`card flex flex-wrap items-center gap-4 px-5 py-4 ${
            breaches.length > 0 ? "border-down/25 bg-down/4" : closeCalls.length > 0 ? "border-[#e8c98a] bg-[#fdf8ec]" : ""
          }`}
        >
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              breaches.length > 0 ? "bg-down/10 text-down" : closeCalls.length > 0 ? "bg-[#f6e7c4] text-[#b07d17]" : "bg-up/8 text-up"
            }`}
          >
            <Icon name={breaches.length > 0 ? "info" : closeCalls.length > 0 ? "info" : "checkCircle"} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">
              {breaches.length > 0
                ? `${breaches.length} ${breaches.length === 1 ? "limit has" : "limits have"} been breached`
                : closeCalls.length > 0
                  ? `${closeCalls.length} ${closeCalls.length === 1 ? "limit is" : "limits are"} close to being reached`
                  : "Every guardrail is intact"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {breaches.length > 0
                ? breaches.map((warning) => `${warning.title}: ${warning.detail}`).join(" · ")
                : closeCalls.length > 0
                  ? closeCalls.map((warning) => `${warning.title} — ${warning.detail}`).join(" · ")
                  : "Targets and loss limits are being respected. Keep the plan doing the work."}
            </p>
          </div>
          <Link href="/goals#limits" className="text-link shrink-0 text-[11px]">
            Adjust limits<Icon name="arrow" size={12} />
          </Link>
        </section>

        {/* ---------------------------- trading restrictions ------------------------- */}
        <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div
            className={`card flex flex-wrap items-center gap-4 px-5 py-4 ${
              lock.locked ? "border-down/25 bg-down/4" : "border-up/20 bg-up/4"
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                lock.locked ? "bg-down/10 text-down" : "bg-up/8 text-up"
              }`}
            >
              <Icon name={lock.locked ? "info" : "checkCircle"} size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{lock.locked ? "Trading is locked right now" : "Trading is open"}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {lock.locked ? lock.reasons.join(" · ") : "No guardrail is in the way. Keep it that way."}
              </p>
            </div>
            <span className="num shrink-0 rounded-md border border-line bg-panel-2 px-2 py-1 text-[10px] text-muted">
              {todayTrades.length}
              {goals.maxTradesPerDay !== null ? ` / ${goals.maxTradesPerDay}` : ""} trades used
            </span>
          </div>

          <div className="card px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
              <div className="min-w-[190px] flex-1">
                <p className="text-[10px] uppercase tracking-[0.1em] text-dim">Trading window</p>
                <p className="mt-1.5 text-xs font-medium">
                  {window.startMinutes === null
                    ? "No window set"
                    : `${String(Math.floor(window.startMinutes / 60)).padStart(2, "0")}:${String(
                        window.startMinutes % 60,
                      ).padStart(2, "0")} – ${String(Math.floor((window.endMinutes ?? 0) / 60)).padStart(2, "0")}:${String(
                        (window.endMinutes ?? 0) % 60,
                      ).padStart(2, "0")}`}
                </p>
                <p className="mt-1 text-[10px] text-muted">
                  {window.startMinutes === null
                    ? "Trade any time."
                    : `${restrictions.tradingWindowTz ?? "UTC"} · now ${window.localTime}${window.open ? " · open" : " · closed"}`}
                </p>
              </div>
              <div className="min-w-[190px] flex-1">
                <p className="text-[10px] uppercase tracking-[0.1em] text-dim">News block</p>
                <p className="mt-1.5 text-xs font-medium">
                  {restrictions.newsBlockEnabled ? `${restrictions.newsBlockMinutes ?? 0} min before & after` : "Off"}
                </p>
                <p className="mt-1 text-[10px] text-muted">
                  {newsBlock.blocked
                    ? newsBlock.reason
                    : newsBlock.event
                      ? `Trading blocked in ${newsBlock.startsInMinutes ?? 0} min — ${newsBlock.event.title}${newsBlock.event.source === "bundled" ? " (indicative time)" : ""}.`
                      : "No high-impact release nearby."}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* -------------------------------- metrics ------------------------------- */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat
            label="Net P&L"
            value={<Pnl value={stats.netPnl} currency={currency} />}
            hint={`${fmtPct(stats.returnPct, 1)} on ${fmtMoney(account.startingBalance, currency, 0)}`}
          />
          <Stat
            label="Profit target"
            value={fmtMoney(goals.profitTarget, currency, 0)}
            hint={
              goals.profitTarget > 0
                ? `${Math.max(0, Math.round((stats.netPnl / goals.profitTarget) * 100))}% earned`
                : "No target set"
            }
            tone={stats.netPnl >= goals.profitTarget && goals.profitTarget > 0 ? "up" : "default"}
          />
          <Stat
            label="Today's loss used"
            value={fmtMoney(todayStatus?.used ?? 0, currency, 0)}
            hint={`Limit ${fmtMoney(goals.dailyLossLimit, currency, 0)}`}
            tone={(todayStatus?.state === "breach" ? "down" : "default") as "down" | "default"}
          />
          <Stat
            label="Risk breaches"
            value={riskBreaches.length}
            hint={riskBreaches.length ? "Trades above the risk cap" : "Every trade inside the cap"}
            tone={riskBreaches.length ? "down" : "default"}
          />
        </div>

        {/* -------------------------------- cards --------------------------------- */}
        <section>
          <SectionTitle>Where you stand</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {statuses.map((status) => (
              <GoalCard
                key={status.key}
                status={status}
                currency={currency}
                limitLabel={status.key === "profitTarget" ? "Target" : "Limit"}
              />
            ))}
          </div>
        </section>

        {/* ------------------------------- breaches ------------------------------- */}
        {(dailyBreachDays.length > 0 || riskBreaches.length > 0) && (
          <section className="grid items-start gap-5 xl:grid-cols-2">
            {dailyBreachDays.length > 0 && (
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                  <h2 className="text-xs font-semibold">Days that broke the loss limit</h2>
                  <span className="num text-[10px] text-down">{dailyBreachDays.length}</span>
                </div>
                <ul className="divide-y divide-line">
                  {dailyBreachDays.map((day) => (
                    <li key={day.key} className="flex items-center justify-between gap-3 px-5 py-3">
                      <Link href={`/day-view?date=${day.key}`} className="text-xs font-medium hover:text-brand">
                        {fmtDateShort(day.date)}
                      </Link>
                      <span className="flex items-center gap-4">
                        <span className="num text-[10px] text-muted">{day.trades} trades</span>
                        <span className="num text-xs font-medium text-down">
                          {fmtMoney(day.pnl, currency)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {riskBreaches.length > 0 && (
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                  <h2 className="text-xs font-semibold">Trades above the risk cap</h2>
                  <span className="num text-[10px] text-down">{riskBreaches.length}</span>
                </div>
                <ul className="divide-y divide-line">
                  {riskBreaches.slice(0, 8).map((trade) => (
                    <li key={trade.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <Link href={`/trades/${trade.id}`} className="flex min-w-0 items-center gap-2 text-xs font-medium hover:text-brand">
                        <span className="truncate">{trade.symbol}</span>
                        <span className="text-[10px] font-normal capitalize text-muted">{trade.direction}</span>
                        <span className="num text-[10px] font-normal text-dim">
                          {fmtDateShort(effectiveTime(trade))}
                        </span>
                      </Link>
                      <span className="num shrink-0 text-xs font-medium text-down">
                        {fmtMoney(trade.riskAmount ?? 0, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* -------------------------------- limits -------------------------------- */}
        <section id="limits">
          <SectionTitle>Your limits</SectionTitle>
          <GoalsForm
            accountId={account.id}
            currency={currency}
            goals={goalRow}
            accountFallbacks={{
              profitTarget: Math.round((account.startingBalance * account.profitTargetPct) / 100),
              dailyLossLimit: Math.round((account.startingBalance * account.maxDailyLossPct) / 100),
              maxLossLimit: Math.round((account.startingBalance * account.maxLossPct) / 100),
            }}
          />
        </section>
      </div>
    </>
  );
}
