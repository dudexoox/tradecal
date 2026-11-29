/**
 * Trading restrictions: the hours the trader is allowed to trade and the
 * window around high-impact news where no new trade may be opened.
 *
 * The settings live on the goals row (one per account) so they follow the
 * account they belong to.
 */

export type TradingWindowSettings = {
  tradingWindowEnabled: boolean;
  tradingWindowStart: string | null;
  tradingWindowEnd: string | null;
  tradingWindowTz: string | null;
  newsBlockEnabled: boolean;
  newsBlockMinutes: number | null;
};

/** "09:30" → 570. Returns null when the value is not a valid time. */
export function parseHhMm(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** The minutes since midnight in the given timezone for a moment in time. */
export function localMinutes(date: Date, timeZone: string | null): number {
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone : "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

/** The timezone label used in the UI, e.g. "09:00 New York". */
export function localTimeLabel(date: Date, timeZone: string | null): string {
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone : "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** A short list of common trading timezones for the picker. */
export const TRADING_TIMEZONES = [
  { value: "UTC", label: "UTC" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Berlin", label: "Berlin / Paris" },
  { value: "Europe/Athens", label: "Athens" },
  { value: "America/New_York", label: "New York" },
  { value: "America/Chicago", label: "Chicago" },
  { value: "America/Los_Angeles", label: "Los Angeles" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Australia/Sydney", label: "Sydney" },
] as const;

export type WindowState = {
  /** True when a trade may be opened right now. */
  open: boolean;
  /** Why the window is closed (empty when it is open). */
  reason: string;
  /** The window in minutes since midnight, when it is configured. */
  startMinutes: number | null;
  endMinutes: number | null;
  /** True when the window crosses midnight. */
  overnight: boolean;
  /** The current local time in the window's timezone. */
  localTime: string;
};

/**
 * Is the trading window open? A window whose start is later than its end
 * wraps around midnight, which is normal for a late session.
 */
export function evaluateTradingWindow(
  settings: TradingWindowSettings,
  now: Date = new Date(),
): WindowState {
  const start = parseHhMm(settings.tradingWindowStart);
  const end = parseHhMm(settings.tradingWindowEnd);
  const timeZone = settings.tradingWindowTz;

  if (!settings.tradingWindowEnabled || start === null || end === null) {
    return {
      open: true,
      reason: "",
      startMinutes: null,
      endMinutes: null,
      overnight: false,
      localTime: localTimeLabel(now, timeZone),
    };
  }

  const current = localMinutes(now, timeZone);
  const overnight = start > end;
  const open = overnight ? current >= start || current <= end : current >= start && current <= end;

  return {
    open,
    reason: open
      ? ""
      : overnight
        ? `Your trading window runs ${formatMinutes(start)}–${formatMinutes(end)} ${timeZone ?? "UTC"}.`
        : `Your trading window runs ${formatMinutes(start)}–${formatMinutes(end)} ${timeZone ?? "UTC"}.`,
    startMinutes: start,
    endMinutes: end,
    overnight,
    localTime: localTimeLabel(now, timeZone),
  };
}

/** "570" → "09:30". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/** The shape the news block needs from an event — any calendar source works. */
export type BlockableEvent = {
  title: string;
  currency: string;
  impact: string;
  eventAt: Date | string;
  /** Where the event came from — used to label indicative times. */
  source?: "provider" | "bundled" | "manual";
};

export type NewsBlockState = {
  blocked: boolean;
  /** The event that is blocking, when there is one. */
  event: BlockableEvent | null;
  /** Minutes until the block starts (negative while inside the block). */
  startsInMinutes: number | null;
  reason: string;
};

/** How far ahead a release is still worth mentioning: one day. */
const SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The news block: no new trade may be opened from N minutes before a
 * high-impact event until N minutes after it.
 *
 * Only high-impact releases stop trading — a medium one is context, not a
 * reason to sit out.
 */
export function evaluateNewsBlock(
  settings: TradingWindowSettings,
  events: BlockableEvent[],
  now: Date = new Date(),
): NewsBlockState {
  const minutes = settings.newsBlockMinutes ?? 0;
  if (!settings.newsBlockEnabled || minutes <= 0 || events.length === 0) {
    return { blocked: false, event: null, startsInMinutes: null, reason: "" };
  }

  const nowMs = now.getTime();
  const windowMs = minutes * 60_000;

  const highImpact = events.filter((event) => event.impact === "high");
  if (highImpact.length === 0) {
    return { blocked: false, event: null, startsInMinutes: null, reason: "" };
  }

  let blocking: { event: BlockableEvent; at: number } | null = null;
  let upcoming: { event: BlockableEvent; startsAt: number } | null = null;

  for (const event of highImpact) {
    const at = new Date(event.eventAt).getTime();
    const startsAt = at - windowMs;
    const endsAt = at + windowMs;

    if (nowMs >= startsAt && nowMs <= endsAt) {
      /* The release closest to now is the one that matters. */
      if (!blocking || Math.abs(nowMs - at) < Math.abs(nowMs - blocking.at)) {
        blocking = { event, at };
      }
    } else if (nowMs < startsAt && (!upcoming || startsAt < upcoming.startsAt)) {
      upcoming = { event, startsAt };
    }
  }

  const indicative = (event: BlockableEvent) => (event.source === "bundled" ? " (indicative time)" : "");

  if (blocking) {
    return {
      blocked: true,
      event: blocking.event,
      startsInMinutes: 0,
      reason: `Trading is blocked ${minutes} min before and after ${blocking.event.title}${indicative(blocking.event)}.`,
    };
  }

  /* A release days away is not "soon" — it stays out of the way. */
  if (upcoming && upcoming.startsAt - nowMs <= SOON_WINDOW_MS) {
    return {
      blocked: false,
      event: upcoming.event,
      startsInMinutes: Math.round((upcoming.startsAt - nowMs) / 60_000),
      reason: `Trading is blocked ${minutes} min before and after ${upcoming.event.title}${indicative(upcoming.event)}.`,
    };
  }

  return { blocked: false, event: null, startsInMinutes: null, reason: "" };
}

export type TradingLock = {
  /** True when no new trade may be opened. */
  locked: boolean;
  /** The reasons, in the order they were found. */
  reasons: string[];
  /** The short label shown on the lock badge. */
  label: string;
};

/**
 * The lock state of the account: the reason a trade must not be taken right
 * now, if there is one. EdgeFlo shows the same thing as a disabled Trade
 * button with the reason underneath.
 */
export function computeTradingLock(input: {
  window: WindowState;
  news: NewsBlockState;
  /** True when the day's loss limit has been reached. */
  lossLimitHit?: boolean;
  /** True when the day's profit target has been reached. */
  profitTargetHit?: boolean;
  /** True when the daily trade limit is used up. */
  tradesLimitHit?: boolean;
}): TradingLock {
  const reasons: string[] = [];
  if (input.lossLimitHit) reasons.push("Daily loss limit reached.");
  if (input.profitTargetHit) reasons.push("Daily profit target reached.");
  if (input.tradesLimitHit) reasons.push("Daily trade limit reached.");
  if (!input.window.open && input.window.reason) reasons.push(input.window.reason);
  if (input.news.blocked && input.news.reason) reasons.push(input.news.reason);

  return {
    locked: reasons.length > 0,
    reasons,
    label: reasons[0] ?? "",
  };
}
