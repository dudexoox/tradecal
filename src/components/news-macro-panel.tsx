import Link from "next/link";
import { refreshNewsData } from "@/app/news-actions";
import { Icon } from "@/components/icons";
import { fmtDateUtc, fmtTimeUtc } from "@/lib/format";
import type { HeadlineSnapshot, MacroSnapshot } from "@/lib/news-sync";

/**
 * The panel that shows what the provider published: the US macro indicators
 * with their last two values, and — when the key is on a premium plan — the
 * market headlines with their sentiment.
 */

/** The unit a value is shown in, scaled to what a trader reads easily. */
function displayUnit(value: number | null, unit: string | null): string {
  if (!unit) return "";
  const lower = unit.toLowerCase();
  if (lower === "percent") return "%";
  if (lower.startsWith("index")) return "index";
  if (lower.includes("thousands of persons")) return "k jobs";
  if (lower.includes("millions of dollars")) {
    return value !== null && Math.abs(value) >= 1000 ? "B USD" : "M USD";
  }
  if (lower.includes("billions")) return "B";
  if (lower.includes("millions")) return "M";
  return unit.slice(0, 18);
}

/** The unit shown beside the period — the value carries its own "%". */
function periodUnit(value: number | null, unit: string | null): string {
  const label = displayUnit(value, unit);
  if (label === "%") return "rate";
  return label;
}

/** How the change since the period before should be read. */
type ChangeMode = "percent" | "difference" | "points";

function changeMode(unit: string | null): ChangeMode {
  const lower = (unit ?? "").toLowerCase();
  /* A rate moves in points, a level in its own unit, an index in percent. */
  if (lower === "percent") return "points";
  if (lower.includes("persons") || lower.includes("dollars")) return "difference";
  return "percent";
}

/** One value, ready to be shown. */
type Metric = {
  /** The value itself. */
  value: string;
  /** The unit it is in. */
  unit: string;
  /** The change since the period before. */
  change: string;
  tone: "up" | "down" | "flat";
};

/** The value, the unit and the change since the period before. */
function formatMetric(
  latest: number | null,
  previous: number | null,
  unit: string | null,
): Metric {
  const label = displayUnit(latest, unit);
  const isPercent = label === "%";
  if (latest === null || !Number.isFinite(latest)) {
    return { value: "—", unit: label, change: "", tone: "flat" };
  }

  /* A dollar figure in millions reads better in billions. */
  const lower = (unit ?? "").toLowerCase();
  const scale = lower.includes("millions of dollars") && Math.abs(latest) >= 1000 ? 1000 : 1;
  const shown = latest / scale;
  const shownPrevious = previous !== null && Number.isFinite(previous) ? previous / scale : null;

  const decimals = Math.abs(shown) >= 1000 ? 0 : 2;
  let text = shown.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  /* 4.10% reads as 4.1%. */
  if (isPercent) text = text.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0$/, "$1");

  let change = "";
  let tone: Metric["tone"] = "flat";

  if (shownPrevious !== null) {
    const difference = shown - shownPrevious;
    if (Math.abs(difference) < 1e-9) {
      change = "unchanged";
    } else {
      const sign = difference > 0 ? "+" : "−";
      const magnitude = Math.abs(difference);
      const mode = changeMode(unit);
      change =
        mode === "points"
          ? `${sign}${magnitude.toFixed(2)}`
          : mode === "difference"
            ? (() => {
                const places = magnitude < 100 ? 2 : 0;
                return `${sign}${magnitude.toLocaleString("en-US", {
                  minimumFractionDigits: places,
                  maximumFractionDigits: places,
                })}${label === "k jobs" ? "k" : ""}`;
              })()
            : `${sign}${Math.abs((difference / Math.abs(shownPrevious)) * 100).toFixed(2)}%`;
      tone = difference > 0 ? "up" : "down";
    }
  }

  return { value: isPercent ? `${text}%` : text, unit: label, change, tone };
}

/** The period before, in the same units as the value itself. */
function previousText(previous: number | null, unit: string | null): string {
  if (previous === null || !Number.isFinite(previous)) return "—";
  return formatMetric(previous, null, unit).value;
}

/**
 * The period a value belongs to.
 *
 * A monthly series is dated on the first of the month, so it reads as
 * "Oct 2026"; a daily one keeps its day — "27 Nov 2026".
 */
function periodLabel(date: string | null): string {
  if (!date) return "—";
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  const monthly = date.endsWith("-01");
  return new Intl.DateTimeFormat("en-GB", {
    day: monthly ? undefined : "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function sentimentTone(sentiment: number | null): string {
  if (sentiment === null) return "border-line bg-panel-2 text-muted";
  if (sentiment <= -0.2) return "border-down/25 bg-down/7 text-down";
  if (sentiment >= 0.2) return "border-up/25 bg-up/7 text-up";
  return "border-line bg-panel-2 text-muted";
}

export function NewsMacroPanel({
  macro,
  headlines,
  providerName,
  headlineState,
  fetchedAt,
}: {
  macro: MacroSnapshot[];
  headlines: HeadlineSnapshot[];
  providerName: string;
  /** What the provider answered the last time it was asked for headlines. */
  headlineState: "unknown" | "ok" | "unavailable" | "rate_limited";
  fetchedAt: Date | null;
}) {
  if (macro.length === 0 && headlines.length === 0) return null;

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Icon name="bot" size={15} className="text-brand" />
          <h2 className="text-xs font-semibold">From {providerName}</h2>
          {fetchedAt && (
            <span className="text-[10px] text-dim">
              updated {fmtDateUtc(fetchedAt)} {fmtTimeUtc(fetchedAt)} UTC
            </span>
          )}
        </div>
        <form action={refreshNewsData}>
          <button type="submit" className="btn-ghost h-8 text-[11px]">
            <Icon name="refresh" size={13} />
            Refresh
          </button>
        </form>
      </header>

      {macro.length > 0 && (
        <ul className="divide-y divide-line">
          {macro.map((item) => {
            const metric = formatMetric(item.latestValue, item.previousValue, item.unit);
            return (
              <li key={item.indicator} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <span className="inline-flex h-6 w-9 shrink-0 items-center justify-center rounded-md bg-panel-2 text-[9px] font-semibold text-muted">
                  {item.currency}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-[10px] text-dim">
                    {periodLabel(item.latestDate)} · {periodUnit(item.latestValue, item.unit) || "value"}
                  </span>
                </span>
                <span className="num text-right">
                  <span className="block text-[13px] font-semibold">{metric.value}</span>
                  <span className="mt-0.5 block text-[10px] text-muted">
                    prev{" "}
                    {previousText(item.previousValue, item.unit)}
                  </span>
                </span>
                {metric.change && (
                  <span
                    className={`num w-20 shrink-0 text-right text-[10px] font-medium ${
                      metric.tone === "up" ? "text-up" : metric.tone === "down" ? "text-down" : "text-dim"
                    }`}
                  >
                    {metric.change}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {headlines.length > 0 && (
        <div className="border-t border-line">
          <p className="bg-panel-2/50 px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
            Latest headlines
          </p>
          <ul className="divide-y divide-line">
            {headlines.map((headline) => (
              <li key={headline.id} className="px-5 py-3">
                <a
                  href={headline.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="block text-[11px] font-medium leading-relaxed hover:text-brand"
                >
                  {headline.title}
                </a>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-dim">
                  <span>{headline.source}</span>
                  <span>·</span>
                  <span>
                    {fmtDateUtc(headline.publishedAt)} {fmtTimeUtc(headline.publishedAt)} UTC
                  </span>
                  {headline.sentimentLabel && (
                    <span
                      className={`ml-auto inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${sentimentTone(
                        headline.sentiment,
                      )}`}
                    >
                      {headline.sentimentLabel}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {headlineState === "unavailable" && macro.length > 0 && (
        <p className="border-t border-line px-5 py-3 text-[10px] leading-relaxed text-dim">
          The published macro data above is on the free plan. Headlines and sentiment need a premium
          Alpha Vantage key — set <code className="text-muted">ALPHAVANTAGE_API_KEY</code> to a premium
          key and refresh.
        </p>
      )}
      {headlineState === "rate_limited" && macro.length > 0 && (
        <p className="border-t border-line px-5 py-3 text-[10px] leading-relaxed text-dim">
          The provider stopped answering — its daily request allowance is used up. The data above is
          the last that was fetched; it will be asked again later.
        </p>
      )}    </section>
  );
}

/** The link to the provider, shown under the calendar. */
export function ProviderLink({ name }: { name: string }) {
  return (
    <Link
      href="https://www.alphavantage.co/"
      target="_blank"
      rel="noreferrer noopener"
      className="text-brand hover:underline"
    >
      {name}
    </Link>
  );
}
