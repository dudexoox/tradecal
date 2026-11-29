import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { Icon } from "@/components/icons";
import { SanctuarySessionPanel } from "@/components/sanctuary-session-panel";
import { Empty, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { fmtDateShort } from "@/lib/format";
import { CATEGORY_LABEL, SANCTUARY_SESSIONS, TOOLKIT_CARDS, findSession } from "@/lib/sanctuary";
import { deleteSanctuarySession, getSanctuarySessions } from "@/app/sanctuary-actions";

export const dynamic = "force-dynamic";

type Search = { session?: string };

export default async function SanctuaryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const userId = await requireUser();
  const sessions = await getSanctuarySessions(userId);
  const selected = findSession(sp.session);

  const totalMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const lastWeek = sessions.filter(
    (session) => session.completedAt && session.completedAt.getTime() > weekAgo.getTime(),
  );

  return (
    <>
      <PageTitle
        title="Sanctuary"
        subtitle="Short sessions for the moments around a trade — before the session, after a loss, before bed."
        action={
          <div className="flex items-center gap-2">
            {selected && (
              <Link href="/sanctuary" className="btn-ghost">
                <Icon name="arrow" size={15} className="rotate-180" />
                All sessions
              </Link>
            )}
            <Link href="/routine" className="btn-ghost">
              <Icon name="sparkles" size={15} />
              Routine
            </Link>
          </div>
        }
      />

      {selected ? (
        <div className="space-y-5">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.4px]">{selected.name}</h2>
            <p className="mt-1.5 text-xs text-muted">{selected.tagline}</p>
          </div>
          <SanctuarySessionPanel session={selected} />
        </div>
      ) : (
        <div className="space-y-5">
          {/* ------------------------------- the library ------------------------------ */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {SANCTUARY_SESSIONS.map((session) => (
              <Link
                key={session.key}
                href={`/sanctuary?session=${session.key}`}
                className="group card flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_6px_20px_#1c41630a]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand/7 text-brand">
                    <Icon name={session.category === "breathing" ? "lotus" : session.category === "grounding" ? "target" : "sparkles"} size={17} />
                  </span>
                  <span className="rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-[9px] text-muted">
                    {CATEGORY_LABEL[session.category]}
                  </span>
                </div>
                <h3 className="mt-3.5 text-[14px] font-semibold tracking-[-0.25px] group-hover:text-brand">
                  {session.name}
                </h3>
                <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-muted">{session.tagline}</p>
                <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-[10px] text-dim">
                  <Icon name="clock" size={11} />
                  {session.minutes} min
                </p>
              </Link>
            ))}
          </section>

          {/* ----------------------------- the mental toolkit -------------------------- */}
          <section>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-semibold">Mental toolkit</h2>
              <span className="text-[10px] text-muted">For the moment the decision is hard</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {TOOLKIT_CARDS.map((card) => (
                <article key={card.key} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.2px]">{card.title}</h3>
                  </div>
                  <p className="mt-2.5 flex-1 text-[11px] leading-relaxed text-muted">{card.body}</p>
                  <p className="mt-3 border-t border-line pt-2.5 text-[9px] uppercase tracking-[0.08em] text-dim">
                    {card.when}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* -------------------------------- your history ----------------------------- */}
          <section>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-semibold">Your sessions</h2>
              <span className="text-[10px] text-muted">
                {sessions.length} completed · {totalMinutes} minutes · {lastWeek.length} this week
              </span>
            </div>
            {sessions.length === 0 ? (
              <Empty
                title="No sessions yet"
                body="Even three minutes before the session changes how it goes. Start one and it will show up here."
                action={{ href: "/sanctuary?session=pre-market-reset", label: "Start a session" }}
              />
            ) : (
              <div className="card overflow-hidden">
                <ul className="divide-y divide-line">
                  {sessions.map((session) => {
                    const meta = findSession(session.sessionKey);
                    return (
                      <li key={session.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-medium">{meta?.name ?? session.sessionKey}</span>
                          <span className="mt-0.5 block text-[10px] text-muted">
                            {session.completedAt ? fmtDateShort(session.completedAt) : "—"} · {session.minutes} min
                            {session.moodBefore && ` · ${session.moodBefore} → ${session.moodAfter ?? "?"}`}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-3">
                          {session.note && (
                            <span className="hidden max-w-[240px] truncate text-[10px] text-muted sm:block">{session.note}</span>
                          )}
                          <DeleteButton
                            action={deleteSanctuarySession.bind(null, session.id)}
                            label="Remove"
                            confirmText="Remove this session from your history?"
                            className="px-1 text-[10px] text-dim transition-colors hover:text-down"
                          />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
