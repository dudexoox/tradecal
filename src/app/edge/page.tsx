import Link from "next/link";
import { createBlankPlan } from "@/app/edge-actions";
import { EdgePresetPicker } from "@/components/edge-preset-picker";
import { Icon } from "@/components/icons";
import { Empty, PageTitle } from "@/components/ui";
import { dayKey, fmtDateShort, fmtMoney, fmtPct } from "@/lib/format";
import { computeAllPlanStats } from "@/lib/edge-plans";
import { getActiveAccount, getStrategies, getStrategyReviewDates, getTrades } from "@/lib/data";

export const dynamic = "force-dynamic";

type Search = { saved?: string };

export default async function EdgePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { account } = await getActiveAccount();
  if (!account) {
    return (
      <Empty
        title="Add an account to start planning"
        body="Trade plans are measured against the trades you actually take, so they need an account."
        action={{ href: "/accounts?new=1", label: "Add an account" }}
      />
    );
  }

  const [plans, trades, reviewDates] = await Promise.all([
    getStrategies(),
    getTrades(account.id),
    getStrategyReviewDates(),
  ]);

  const statsByPlan = computeAllPlanStats(trades);
  const today = dayKey(new Date());

  const linkedTrades = trades.filter((trade) => trade.strategyId !== null);
  const totalPnl = linkedTrades.reduce((sum, trade) => sum + trade.pnl, 0);
  const judged = linkedTrades.filter((trade) => trade.planFollowed !== null);
  const followed = judged.filter((trade) => trade.planFollowed === true).length;
  const followRate = judged.length ? (followed / judged.length) * 100 : null;
  const reviewedToday = plans.filter((plan) => (reviewDates.get(plan.id) ?? []).includes(today)).length;

  return (
    <>
      <PageTitle
        title="Edge"
        subtitle="Trade plans, written before the session and measured after it."
        action={
          <div className="flex items-center gap-2">
            <form action={createBlankPlan}>
              <button type="submit" className="btn-ghost">
                <Icon name="pen" size={15} />
                Blank plan
              </button>
            </form>
            <EdgePresetPicker />
          </div>
        }
      />

      {sp.saved && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-lg border border-up/15 bg-up/5 px-4 py-3 text-xs text-up"
        >
          <Icon name="checkCircle" size={15} />
          Plan saved.
        </div>
      )}

      {/* ------------------------------- the numbers ------------------------------ */}
      <section className="card mb-5 grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-4 sm:grid-cols-4">
        <Stat label="Trade plans" value={plans.length} hint={`${reviewedToday} reviewed today`} />
        <Stat label="Trades taken" value={linkedTrades.length} hint="with a plan attached" />
        <Stat
          label="Net P&L"
          value={fmtMoney(totalPnl, account.currency, 0)}
          tone={totalPnl > 0 ? "up" : totalPnl < 0 ? "down" : "default"}
          hint="across all plans"
        />
        <Stat
          label="Plan-follow rate"
          value={followRate === null ? "—" : fmtPct(followRate, 0)}
          tone={followRate !== null && followRate >= 80 ? "up" : "default"}
          hint={judged.length ? `${judged.length} trades reviewed` : "review a trade to measure this"}
        />
      </section>

      {/* --------------------------------- the plans ------------------------------ */}
      {plans.length === 0 ? (
        <Empty
          title="Your first trade plan starts here"
          body="Pick a preset and edit it into your own: what must be true before you enter, how you manage it, and what closes it."
          action={{ href: "/edge", label: "Select a preset" }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const stats = statsByPlan.get(plan.id);
            const reviews = reviewDates.get(plan.id) ?? [];
            const reviewedToday = reviews.includes(today);
            return (
              <Link
                key={plan.id}
                href={`/edge/${plan.id}`}
                className="group card flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_6px_20px_#1c41630a]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`inline-flex h-5 items-center rounded-md border px-1.5 text-[10px] font-medium ${
                      plan.status === "active"
                        ? "border-up/25 bg-up/7 text-up"
                        : plan.status === "testing"
                          ? "border-brand/25 bg-brand/7 text-brand"
                          : "border-line bg-panel-2 text-muted"
                    }`}
                  >
                    {plan.status === "active" ? "Active" : plan.status === "testing" ? "In testing" : "Archived"}
                  </span>
                  {reviewedToday && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-up/8 px-1.5 py-0.5 text-[9px] font-medium text-up">
                      <Icon name="checkCircle" size={11} />
                      Reviewed
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.3px] group-hover:text-brand">
                  {plan.name}
                </h3>
                <p className="mt-1 text-[10px] text-muted">
                  {plan.market} · {plan.timeframe ?? "—"} · {plan.session ?? "Any"}
                </p>

                {plan.description && (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted">{plan.description}</p>
                )}

                {/* the EdgeFlo plan stats strip */}
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-[10px]">
                  <div>
                    <dt className="text-dim">Trades taken</dt>
                    <dd className="num mt-0.5 font-medium">{stats?.trades ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-dim">Win rate</dt>
                    <dd className="num mt-0.5 font-medium">
                      {stats && stats.trades ? fmtPct(stats.winRate, 0) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-dim">Net P&L</dt>
                    <dd
                      className={`num mt-0.5 font-medium ${
                        (stats?.netPnl ?? 0) > 0 ? "text-up" : (stats?.netPnl ?? 0) < 0 ? "text-down" : ""
                      }`}
                    >
                      {stats ? fmtMoney(stats.netPnl, account.currency, 0) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-dim">Avg R</dt>
                    <dd className="num mt-0.5 font-medium">{stats?.avgR === null || !stats ? "—" : `${stats.avgR}R`}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[10px] text-muted">
                    {stats?.lastTradeAt ? `Last trade ${fmtDateShort(stats.lastTradeAt)}` : "Not traded yet"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                      (stats?.compliance ?? 0) >= 80 ? "text-up" : "text-muted"
                    }`}
                  >
                    <Icon name="target" size={11} />
                    {stats?.trades ? `${stats.compliance}% compliance` : "No compliance yet"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

function Stat({ label, value, hint, tone = "default" }: { label: string; value: string | number; hint?: string; tone?: "default" | "up" | "down" }) {
  const color = tone === "up" ? "text-up" : tone === "down" ? "text-down" : "text-fg";
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-[0.1em] text-dim">{label}</p>
      <p className={`num mt-1.5 text-[19px] font-semibold leading-none tracking-[-0.6px] ${color}`}>{value}</p>
      {hint && <p className="mt-1.5 text-[10px] text-muted">{hint}</p>}
    </div>
  );
}
