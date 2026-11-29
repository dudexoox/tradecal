import Link from "next/link";
import { deleteFloaiInsight } from "@/app/floai-actions";
import { DeleteButton } from "@/components/delete-button";
import { EdgeScoreCard } from "@/components/edge-score-card";
import { FloaiChat } from "@/components/floai-chat";
import { FloaiInsightForm } from "@/components/floai-insight-form";
import { Icon } from "@/components/icons";
import { Empty, PageTitle } from "@/components/ui";
import {
  getFloaiConversations,
  getFloaiInsights,
  getFloaiMessages,
} from "@/lib/data";
import { buildInsights, floaiProvider, hasModelProvider } from "@/lib/floai";
import { buildFloaiContext } from "@/lib/floai-context";
import { fmtDateShort, fmtMoney, fmtPct } from "@/lib/format";

export const dynamic = "force-dynamic";

type Search = { conversation?: string };

const SEVERITY_STYLE: Record<string, string> = {
  good: "border-up/25 bg-up/6",
  watch: "border-[#e8c98a] bg-[#fdf8ec]",
  fix: "border-down/25 bg-down/5",
};

const SEVERITY_LABEL: Record<string, string> = {
  good: "Working",
  watch: "Watch",
  fix: "Fix first",
};

export default async function FloaiPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const built = await buildFloaiContext();

  if (!built) {
    return (
      <Empty
        title="FloAI needs an account to read"
        body="The coach answers from your own trades, guardrails and routine — add an account and it has something to work with."
        action={{ href: "/accounts?new=1", label: "Add an account" }}
      />
    );
  }

  const { context, edge, accountId } = built;

  const [conversations, insights] = await Promise.all([
    getFloaiConversations(),
    getFloaiInsights(),
  ]);

  const requestedId = Number(sp.conversation);
  const activeId = conversations.some((conversation) => conversation.id === requestedId)
    ? requestedId
    : conversations[0]?.id ?? null;

  const messages = activeId ? await getFloaiMessages(activeId) : [];
  const suggestions = buildInsights(context, edge);

  const provider = floaiProvider();
  const providerLabel = hasModelProvider()
    ? provider === "openai"
      ? "A language model is answering, using your journal as context."
      : "Claude is answering, using your journal as context."
    : "No language model is configured, so the built-in analyst answers from your numbers.";

  return (
    <>
      <PageTitle
        title="FloAI"
        subtitle="Your coach. It reads your journal and tells you what the numbers actually say."
        action={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[10px] text-muted">
              <Icon name="bot" size={13} className="text-brand" />
              {provider === "builtin" ? "Built-in analyst" : "Model connected"}
            </span>
            <Link href="/reports" className="btn-ghost">
              <Icon name="chart" size={15} />
              Reports
            </Link>
          </div>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
        <FloaiChat
          key={activeId ?? "new"}
          conversations={conversations.map((conversation) => ({
            id: conversation.id,
            title: conversation.title,
          }))}
          activeId={activeId}
          initialMessages={messages.map((message) => ({
            id: String(message.id),
            role: message.role,
            content: message.content,
          }))}
          providerLabel={providerLabel}
          edgeScore={edge.score}
        />

        {/* -------------------------------- the sidebar ------------------------------- */}
        <div className="space-y-5">
          <EdgeScoreCard result={edge} compact />

          {/* ------------------------------- the report ------------------------------ */}
          <section className="card p-5">
            <h2 className="text-xs font-semibold">Performance report</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
              <Metric label="Net P&L" value={fmtMoney(context.netPnl, context.currency, 0)} tone={context.netPnl >= 0 ? "up" : "down"} />
              <Metric label="Return" value={fmtPct(context.returnPct, 1)} tone={context.returnPct >= 0 ? "up" : "down"} />
              <Metric label="Trades" value={context.totalTrades} />
              <Metric label="Win rate" value={fmtPct(context.winRate, 0)} />
              <Metric label="Expectancy" value={context.expectancyR === null ? "—" : `${context.expectancyR}R`} />
              <Metric label="Profit factor" value={context.profitFactor === null ? "—" : context.profitFactor.toFixed(2)} />
              <Metric label="Max drawdown" value={fmtPct(context.maxDrawdownPct, 1)} tone={context.maxDrawdownPct > 10 ? "down" : "default"} />
              <Metric label="Trading days" value={context.tradingDays} />
            </dl>

            {context.bestSetup && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-[10px] uppercase tracking-[0.08em] text-dim">Strongest setup</p>
                <p className="mt-1.5 text-[12px] font-medium">{context.bestSetup.setup}</p>
                <p className="mt-0.5 text-[10px] text-muted">
                  {fmtMoney(context.bestSetup.pnl, context.currency, 0)} · {fmtPct(context.bestSetup.winRate, 0)} win rate
                </p>
              </div>
            )}
          </section>

          {/* ------------------------------- the insights ----------------------------- */}
          <section className="card p-5">
            <h2 className="text-xs font-semibold">What stands out</h2>
            <p className="-mt-1 mb-3 text-[10px] leading-relaxed text-muted">
              Read from your numbers. Save the ones you want to keep in view.
            </p>

            {suggestions.length === 0 ? (
              <p className="text-[11px] text-dim">Nothing flagged yet — keep trading and this fills up.</p>
            ) : (
              <ul className="space-y-3">
                {suggestions.map((insight) => (
                  <li
                    key={insight.key}
                    className={`rounded-xl border p-3.5 ${SEVERITY_STYLE[insight.severity] ?? SEVERITY_STYLE.watch}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] font-medium leading-snug">{insight.title}</p>
                      <span className="shrink-0 text-[9px] uppercase tracking-[0.08em] text-dim">
                        {SEVERITY_LABEL[insight.severity] ?? "Watch"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{insight.body}</p>
                    <FloaiInsightForm
                      kind={insight.key}
                      title={insight.title}
                      body={insight.body}
                      severity={insight.severity}
                      accountId={accountId}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ------------------------------ saved insights ---------------------------- */}
          {insights.length > 0 && (
            <section className="card p-5">
              <h2 className="text-xs font-semibold">Saved insights</h2>
              <ul className="mt-3 divide-y divide-line">
                {insights.map((insight) => (
                  <li key={insight.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 text-[11px] font-medium leading-snug">{insight.title}</p>
                      <DeleteButton
                        action={deleteFloaiInsight.bind(null, insight.id)}
                        label="Remove"
                        confirmText="Remove this saved insight?"
                        className="shrink-0 px-1 text-[10px] text-dim transition-colors hover:text-down"
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{insight.body}</p>
                    <p className="mt-1.5 text-[9px] text-dim">{fmtDateShort(insight.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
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
      <dd className={`num mt-1 text-[14px] font-semibold tracking-[-0.3px] ${color}`}>{value}</dd>
    </div>
  );
}
