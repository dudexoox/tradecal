import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePlan, savePlan } from "@/app/edge-actions";
import { DeleteButton } from "@/components/delete-button";
import { EdgePlanForm } from "@/components/edge-plan-form";
import { EdgeReviewButton } from "@/components/edge-review-button";
import { Icon } from "@/components/icons";
import { Empty, PageTitle } from "@/components/ui";
import { PLAN_SECTIONS, checklistItems, computePlanStats } from "@/lib/edge-plans";
import { dayKey, fmtDateShort, fmtMoney, fmtPct } from "@/lib/format";
import { getActiveAccount, getStrategyById, getStrategyReviewDates, getTrades } from "@/lib/data";

export const dynamic = "force-dynamic";

type Search = { edit?: string; saved?: string };

export default async function EdgePlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const planId = Number(id);
  if (!Number.isFinite(planId) || planId <= 0) notFound();

  const plan = await getStrategyById(planId);
  if (!plan) notFound();

  const { account } = await getActiveAccount();
  const [trades, reviewDates] = await Promise.all([
    account ? getTrades(account.id) : Promise.resolve([]),
    getStrategyReviewDates(),
  ]);

  const stats = computePlanStats(trades, plan.id);
  const linked = trades.filter((trade) => trade.strategyId === plan.id);
  const today = dayKey(new Date());
  const reviews = reviewDates.get(plan.id) ?? [];

  if (sp.edit) {
    return (
      <div className="mx-auto max-w-[850px]">
        <Link
          href={`/edge/${plan.id}`}
          className="mb-5 inline-flex items-center gap-1.5 text-xs text-muted hover:text-brand"
        >
          <Icon name="arrow" size={13} className="rotate-180" />
          Back to the plan
        </Link>
        <PageTitle
          title={`Edit ${plan.name}`}
          subtitle="The parts of the plan you work from every morning."
        />
        <EdgePlanForm
          action={savePlan.bind(null)}
          plan={plan}
          cancelHref={`/edge/${plan.id}`}
        />
      </div>
    );
  }

  return (
    <>
      <div className="mb-5">
        <Link href="/edge" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-brand">
          <Icon name="arrow" size={13} className="rotate-180" />
          All trade plans
        </Link>
      </div>

      <PageTitle
        title={plan.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{plan.market}</span>
            <span className="text-line-2">·</span>
            <span>{plan.timeframe ?? "No timeframe"}</span>
            <span className="text-line-2">·</span>
            <span>{plan.session ?? "Any session"}</span>
            {plan.risk && (
              <>
                <span className="text-line-2">·</span>
                <span>{plan.risk}</span>
              </>
            )}
          </span>
        }
        action={
          <div className="flex items-center gap-2">
            <Link href={`/edge/${plan.id}?edit=1`} className="btn-ghost">
              <Icon name="pen" size={15} />
              Edit plan
            </Link>
            <DeleteButton
              action={deletePlan.bind(null, plan.id)}
              label="Delete"
              confirmText={`Delete “${plan.name}”? The trades taken with it are kept, but unlinked.`}
              className="btn-ghost hover:text-down"
            />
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

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* ------------------------------ the plan itself ----------------------------- */}
        <div className="space-y-5">
          {plan.description && (
            <section className="card p-5">
              <h2 className="text-xs font-semibold">The idea</h2>
              <p className="mt-2.5 text-xs leading-relaxed text-muted">{plan.description}</p>
            </section>
          )}

          {PLAN_SECTIONS.map((section) => {
            const value = plan[section.key];
            const items = checklistItems(value);
            const paragraphs = (value ?? "").split("\n").filter((line) => line.trim());
            return (
              <section key={section.key} className="card overflow-hidden">
                <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3.5">
                  <h2 className="text-xs font-semibold">{section.label}</h2>
                  {items.length > 0 && <span className="num text-[10px] text-muted">{items.length} steps</span>}
                </div>
                <div className="p-5">
                  {paragraphs.length === 0 ? (
                    <p className="text-[11px] text-dim">Nothing written yet.</p>
                  ) : (
                    <ol className="space-y-2">
                      {paragraphs.map((line, index) => (
                        <li key={`${section.key}-${index}`} className="flex gap-2.5">
                          <span className="num mt-0.5 text-[10px] font-semibold text-brand">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="flex-1 text-xs leading-relaxed text-fg/90">{line}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </section>
            );
          })}

          {(plan.entryWhere || plan.entryWhy || plan.skipReasons || plan.invalidation || plan.target) && (
            <section className="card p-5">
              <h2 className="text-xs font-semibold">The rest of the plan</h2>
              <dl className="mt-3 space-y-3.5">
                {plan.entryWhere && <Row label="Where you enter" value={plan.entryWhere} />}
                {plan.entryWhy && <Row label="Why it enters there" value={plan.entryWhy} />}
                {plan.skipReasons && <Row label="What you deliberately drop" value={plan.skipReasons} />}
                {plan.invalidation && <Row label="What proves it wrong" value={plan.invalidation} />}
                {plan.target && <Row label="Target plan" value={plan.target} />}
              </dl>
              <Link
                href={`/strategies/${plan.id}`}
                className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-brand hover:underline"
              >
                Open the full strategy
                <Icon name="arrow" size={12} />
              </Link>
            </section>
          )}
        </div>

        {/* --------------------------------- the numbers ------------------------------- */}
        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xs font-semibold">Plan stats</h2>
              <span className="text-[10px] text-muted">{stats.trades} trades</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Metric label="Trades taken" value={stats.trades} />
              <Metric label="Win rate" value={stats.trades ? fmtPct(stats.winRate, 0) : "—"} />
              <Metric
                label="Net P&L"
                value={account ? fmtMoney(stats.netPnl, account.currency, 0) : "—"}
                tone={stats.netPnl > 0 ? "up" : stats.netPnl < 0 ? "down" : "default"}
              />
              <Metric label="Avg R/trade" value={stats.avgR === null ? "—" : `${stats.avgR}R`} />
              <Metric label="Avg R (total)" value={`${stats.totalR}R`} />
              <Metric
                label="Plan-follow rate"
                value={stats.followRate === null ? "—" : fmtPct(stats.followRate, 0)}
                tone={stats.followRate !== null && stats.followRate >= 80 ? "up" : "default"}
              />
            </dl>

            {/* compliance */}
            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2 flex items-center justify-between text-[10px]">
                <span className="text-muted">Plan compliance</span>
                <span className="num font-medium text-fg">{stats.compliance}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div
                  className={`h-full rounded-full ${stats.compliance >= 80 ? "bg-up" : stats.compliance >= 50 ? "bg-brand" : "bg-down"}`}
                  style={{ width: `${Math.min(100, stats.compliance)}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                {stats.trades === 0
                  ? "Take a trade with this plan attached to start measuring."
                  : stats.followRate === null
                    ? "Mark your trades as followed (or not) in the trade review to measure this."
                    : "The share of your reviewed trades that stayed inside the plan."}
              </p>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xs font-semibold">Today&rsquo;s review</h2>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                  Read the plan before the session, then mark it as reviewed once you have been through it.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <EdgeReviewButton
                strategyId={plan.id}
                reviewDate={today}
                reviewed={reviews.includes(today)}
              />
            </div>
            {reviews.length > 0 && (
              <p className="mt-3 border-t border-line pt-3 text-[10px] text-muted">
                Reviewed on {reviews.slice(-5).map((date) => fmtDateShort(date)).join(", ")}
              </p>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 className="text-xs font-semibold">Trades with this plan</h2>
              <span className="num text-[10px] text-muted">{linked.length}</span>
            </div>
            {linked.length === 0 ? (
              <p className="px-5 py-6 text-center text-[11px] text-muted">
                No trades attached yet. Pick this plan when you log a trade.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {linked.slice(0, 8).map((trade) => (
                  <li key={trade.id}>
                    <Link
                      href={`/trades/${trade.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-panel-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-medium">{trade.symbol}</span>
                        <span className="mt-0.5 block text-[10px] text-muted">
                          {fmtDateShort(trade.closedAt ?? trade.openedAt)} ·{" "}
                          <span className="capitalize">{trade.direction}</span>
                        </span>
                      </span>
                      <span
                        className={`num shrink-0 text-[11px] font-medium ${
                          trade.pnl > 0 ? "text-up" : trade.pnl < 0 ? "text-down" : "text-muted"
                        }`}
                      >
                        {account ? fmtMoney(trade.pnl, account.currency, 0) : trade.pnl}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {linked.length === 0 && (
            <Empty
              title="No trades with this plan yet"
              body="Attach the plan when you log a trade and its numbers start building here."
              action={{ href: "/trades/new", label: "Log a trade" }}
            />
          )}
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.08em] text-dim">{label}</dt>
      <dd className="mt-1 text-xs leading-relaxed text-fg/90">{value}</dd>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string | number;
  tone?: "default" | "up" | "down";
}) {
  const color = tone === "up" ? "text-up" : tone === "down" ? "text-down" : "text-fg";
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.08em] text-dim">{label}</dt>
      <dd className={`num mt-1 text-[15px] font-semibold tracking-[-0.3px] ${color}`}>{value}</dd>
    </div>
  );
}
