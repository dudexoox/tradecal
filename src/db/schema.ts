import { relations, sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const ACCOUNT_PHASES = ["challenge", "verification", "funded", "personal"] as const;
export type AccountPhase = (typeof ACCOUNT_PHASES)[number];

export const TRADE_DIRECTIONS = ["long", "short"] as const;
export type TradeDirection = (typeof TRADE_DIRECTIONS)[number];

export const MOODS = ["calm", "focused", "confident", "anxious", "frustrated", "tired"] as const;
export type Mood = (typeof MOODS)[number];

/** How good the setup was, the way EdgeFlo grades it after the fact. */
export const SETUP_QUALITIES = ["A", "B", "C", "D", "F"] as const;
export type SetupQuality = (typeof SETUP_QUALITIES)[number];

export const accounts = pgTable(
  "accounts",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. NULL only until the first account claims migrated data. */
    userId: uuid("user_id"),
    name: text("name").notNull(),
    phase: text("phase").$type<AccountPhase>().notNull().default("challenge"),
    currency: text("currency").notNull().default("USD"),
    startingBalance: numeric("starting_balance", { precision: 14, scale: 2, mode: "number" }).notNull(),
    profitTargetPct: numeric("profit_target_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(10),
    maxDailyLossPct: numeric("max_daily_loss_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(5),
    maxLossPct: numeric("max_loss_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(10),
    /* MetaTrader 5 automatic tracking (investor / read-only access) */
    mt5Enabled: boolean("mt5_enabled").notNull().default(false),
    mt5Login: text("mt5_login"),
    mt5Server: text("mt5_server"),
    /** Read-only investor password. Never sent to the browser. */
    mt5InvestorPassword: text("mt5_investor_password"),
    /** Cached id of the connected API server (MetaApi) so we don't provision it twice. */
    mt5ApiAccountId: text("mt5_api_account_id"),
    mt5Mode: text("mt5_mode").$type<"live" | "demo">(),
    mt5Status: text("mt5_status").$type<"idle" | "connected" | "error">().notNull().default("idle"),
    mt5LastError: text("mt5_last_error"),
    mt5LastSyncAt: timestamp("mt5_last_sync_at", { withTimezone: true }),
    mt5LastImported: integer("mt5_last_imported").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const trades = pgTable(
  "trades",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** Owning Supabase Auth user — mirrors accounts.user_id for direct scoping. */
    userId: uuid("user_id"),
    symbol: text("symbol").notNull(),
    direction: text("direction").$type<TradeDirection>().notNull(),
    entryPrice: numeric("entry_price", { precision: 18, scale: 5, mode: "number" }),
    exitPrice: numeric("exit_price", { precision: 18, scale: 5, mode: "number" }),
    /** Planned stop loss and take profit, used for planned R:R and R-multiple. */
    stopLoss: numeric("stop_loss", { precision: 18, scale: 5, mode: "number" }),
    takeProfit: numeric("take_profit", { precision: 18, scale: 5, mode: "number" }),
    /** Planned risk in the account currency — 1R. */
    riskAmount: numeric("risk_amount", { precision: 14, scale: 2, mode: "number" }),
    size: numeric("size", { precision: 12, scale: 2, mode: "number" }),
    pnl: numeric("pnl", { precision: 14, scale: 2, mode: "number" }).notNull(),
    fees: numeric("fees", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    setup: text("setup"),
    rating: integer("rating"),
    notes: text("notes"),
    /** Uploaded chart screenshot (served from /api/uploads/...). */
    chartImageUrl: text("chart_image_url"),
    /** Uploaded picture of the setup / thesis. */
    setupImageUrl: text("setup_image_url"),
    /** Optional TradingView chart link instead of (or alongside) a screenshot. */
    tradingviewUrl: text("tradingview_url"),
    /** "manual" when typed in, "mt5" when imported from MetaTrader 5. */
    source: text("source").notNull().default("manual"),
    /** Stable broker identifier (position id) so re-syncing never duplicates a trade. */
    externalId: text("external_id"),
    /** The playbook strategy this trade was taken with. */
    strategyId: integer("strategy_id").references(() => strategies.id, { onDelete: "set null" }),
    /** Did the trader follow the plan for this trade? Drives the plan-follow rate. */
    planFollowed: boolean("plan_followed"),
    /** Setup quality grade: A, B, C, D or F. */
    setupQuality: text("setup_quality").$type<SetupQuality>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trades_account_idx").on(t.accountId),
    index("trades_user_idx").on(t.userId),
    index("trades_opened_at_idx").on(t.openedAt),
    index("trades_strategy_idx").on(t.strategyId),
    uniqueIndex("trades_account_external_uq").on(t.accountId, t.externalId),
  ],
);

/* ------------------------------ chart candles ------------------------------ */

export const CHART_TIMEFRAMES = ["M5", "M15", "H1", "H4", "D1"] as const;
export type ChartTimeframe = (typeof CHART_TIMEFRAMES)[number];

/**
 * OHLC bars around one trade, pulled from the broker by the desktop sync so
 * every trade page can render a chart pinned to the moment of entry.
 * `time` is the candle open time in unix seconds, stored in the same instant
 * space as trades.openedAt so markers line up in any timezone.
 */
export const chartCandles = pgTable(
  "chart_candles",
  {
    id: serial("id").primaryKey(),
    tradeId: integer("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    /** Owning Supabase Auth user — mirrors trades.user_id for direct scoping. */
    userId: uuid("user_id"),
    symbol: text("symbol").notNull(),
    timeframe: text("timeframe").$type<ChartTimeframe>().notNull(),
    /** Candle open time (unix seconds). */
    time: integer("time").notNull(),
    open: numeric("open", { precision: 18, scale: 5, mode: "number" }).notNull(),
    high: numeric("high", { precision: 18, scale: 5, mode: "number" }).notNull(),
    low: numeric("low", { precision: 18, scale: 5, mode: "number" }).notNull(),
    close: numeric("close", { precision: 18, scale: 5, mode: "number" }).notNull(),
  },
  (t) => [
    index("chart_candles_trade_idx").on(t.tradeId),
    index("chart_candles_user_idx").on(t.userId),
    uniqueIndex("chart_candles_trade_tf_time_uq").on(t.tradeId, t.timeframe, t.time),
  ],
);

/* ---------------------------- chart drawings ---------------------------- */

/** Shapes the replay chart can draw on top of the candles. */
export const CHART_DRAWING_KINDS = ["trendline", "hline", "rectangle"] as const;
export type ChartDrawingKind = (typeof CHART_DRAWING_KINDS)[number];

/**
 * One anchor of a drawing. The time is absolute (unix seconds) rather than a
 * bar index, so a drawing keeps its place when the timeframe changes.
 */
export type ChartDrawingPoint = { time: number; price: number };

/**
 * Drawings a user made on one trade's chart. They belong to the trade (so
 * every trade keeps its own notes) and to the user (so they can never be
 * read or changed by anyone else).
 */
export const chartDrawings = pgTable(
  "chart_drawings",
  {
    id: serial("id").primaryKey(),
    tradeId: integer("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    /** Owning Supabase Auth user — mirrors trades.user_id for direct scoping. */
    userId: uuid("user_id").notNull(),
    kind: text("kind").$type<ChartDrawingKind>().notNull(),
    /** Anchors as [{ time, price }]. */
    points: jsonb("points").$type<ChartDrawingPoint[]>().notNull().default([]),
    color: text("color").notNull().default("#0781fe"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("chart_drawings_trade_idx").on(t.tradeId),
    index("chart_drawings_user_idx").on(t.userId),
  ],
);

/* ---------------------------- chart preferences ---------------------------- */

/** Interval values accepted by the TradingView Advanced Chart widget. */
export const TV_INTERVALS = ["1", "3", "5", "15", "30", "60", "120", "180", "240", "D", "W"] as const;
export type TvInterval = (typeof TV_INTERVALS)[number];
export const TV_THEMES = ["light", "dark"] as const;
export type TvTheme = (typeof TV_THEMES)[number];
export const TV_CHART_TYPES = ["candles", "bars", "hollow-candles", "heikin-ashi", "line", "area"] as const;
export type TvChartType = (typeof TV_CHART_TYPES)[number];
export const TV_TIMEZONES = ["Etc/UTC", "exchange"] as const;
export type TvTimezone = (typeof TV_TIMEZONES)[number];

/** Chart styles of the replay workspace (broker candles). */
export const CHART_STYLES = ["candles", "line", "area"] as const;
export type ChartStyle = (typeof CHART_STYLES)[number];
export const CHART_THEMES = ["light", "dark"] as const;
export type ChartTheme = (typeof CHART_THEMES)[number];
export const CHART_REPLAY_SPEEDS = [0.5, 1, 2, 4] as const;
export type ChartReplaySpeed = (typeof CHART_REPLAY_SPEEDS)[number];

/**
 * One chart setup per signed-in user, shared by every trade. The TradingView
 * columns drive the hosted widget (drawings, indicators and its own settings);
 * the workspace columns drive the replay chart drawn from the broker candles.
 *
 * The `show_running_pnl` and `show_higher_timeframe` columns are leftovers
 * from the old bottom panes; the chart is a single pane now, so they are no
 * longer read or written.
 */
export const chartPreferences = pgTable("chart_preferences", {
  userId: uuid("user_id").primaryKey(),
  interval: text("interval").$type<TvInterval>().notNull().default("15"),
  theme: text("theme").$type<TvTheme>().notNull().default("light"),
  chartType: text("chart_type").$type<TvChartType>().notNull().default("candles"),
  timezone: text("timezone").$type<TvTimezone>().notNull().default("Etc/UTC"),
  showDrawingToolbar: boolean("show_drawing_toolbar").notNull().default(true),
  /** The trader's Chart-page watchlist, in display order. */
  watchlist: jsonb("watchlist").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  /** Replay workspace: candle timeframe, look and playback. */
  timeframe: text("timeframe").$type<ChartTimeframe>().notNull().default("M15"),
  chartStyle: text("chart_style").$type<ChartStyle>().notNull().default("candles"),
  chartTheme: text("chart_theme").$type<ChartTheme>().notNull().default("light"),
  showZones: boolean("show_zones").notNull().default(true),
  replaySpeed: real("replay_speed").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ChartPreferences = typeof chartPreferences.$inferSelect;

/* --------------------------------- playbook --------------------------------- */

export const playbooks = pgTable(
  "playbooks",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. NULL only until the first account claims migrated data. */
    userId: uuid("user_id"),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("playbooks_user_idx").on(t.userId)],
);

export const STRATEGY_STATUSES = ["active", "testing", "archived"] as const;
export type StrategyStatus = (typeof STRATEGY_STATUSES)[number];

export const STRATEGY_MARKETS = ["FX", "Indices", "Commodities", "Crypto", "Stocks"] as const;
export type StrategyMarket = (typeof STRATEGY_MARKETS)[number];

export const STRATEGY_DIRECTIONS = ["both", "long", "short"] as const;
export type StrategyDirection = (typeof STRATEGY_DIRECTIONS)[number];

/**
 * One reusable strategy inside the playbook. Criteria lists are stored as
 * newline-delimited text: one checkable item per line.
 */
export const strategies = pgTable(
  "strategies",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. NULL only until the first account claims migrated data. */
    userId: uuid("user_id"),
    playbookId: integer("playbook_id").references(() => playbooks.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    market: text("market").$type<StrategyMarket>().notNull().default("FX"),
    timeframe: text("timeframe"),
    session: text("session"),
    direction: text("direction").$type<StrategyDirection>().notNull().default("both"),
    status: text("status").$type<StrategyStatus>().notNull().default("testing"),
    rating: integer("rating"),
    risk: text("risk"),
    /** Describe the strategy in your own words. */
    description: text("description"),
    /** Explain how it has worked in practice. */
    howItWorks: text("how_it_works"),
    /** Where exactly the trade is taken. */
    entryWhere: text("entry_where"),
    /** Why that location is worth entering. */
    entryWhy: text("entry_why"),
    /** Checklist: conditions that must be true before entering. */
    entryCriteria: text("entry_criteria").notNull().default(""),
    /** Checklist: reasons to skip the trade. */
    avoidCriteria: text("avoid_criteria").notNull().default(""),
    /** Which criteria the strategy deliberately ignores, and why. */
    skipReasons: text("skip_reasons"),
    /** What proves the idea wrong (stop / invalidation). */
    invalidation: text("invalidation"),
    /** Take-profit plan. */
    target: text("target"),
    /* ---- Edge trade-plan sections ---- */
    /** Step-by-step charting process the trader follows before the session. */
    chartingProcess: text("charting_process"),
    /** Rules that govern the trade while it is open. */
    managementRules: text("management_rules"),
    /** What has to happen for the trade to be closed. */
    exitCriteria: text("exit_criteria"),
    /** Free-form notes carried between sessions. */
    tradingNotes: text("trading_notes"),
    /** Which bundled preset the plan was created from. */
    presetKey: text("preset_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("strategies_user_idx").on(t.userId)],
);

export type Playbook = typeof playbooks.$inferSelect;
export type NewPlaybook = typeof playbooks.$inferInsert;
export type Strategy = typeof strategies.$inferSelect;
export type NewStrategy = typeof strategies.$inferInsert;

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. NULL only until the first account claims migrated data. */
    userId: uuid("user_id"),
    entryDate: date("entry_date").notNull(),
    mood: text("mood").$type<Mood>(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("journal_entries_user_idx").on(t.userId),
    // One entry per day per user (was globally unique before multi-user).
    uniqueIndex("journal_entries_user_date_uq").on(t.userId, t.entryDate),
  ],
);

/* ----------------------------------- tags ---------------------------------- */

export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    /** Chip colour, assigned from a small palette when the tag is created. */
    color: text("color").notNull().default("#0781fe"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tags_user_idx").on(t.userId), uniqueIndex("tags_user_name_uq").on(t.userId, t.name)],
);

export const tradeTags = pgTable(
  "trade_tags",
  {
    tradeId: integer("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    /** Owning Supabase Auth user — mirrors trades.user_id for direct scoping. */
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tradeId, t.tagId] }),
    index("trade_tags_user_idx").on(t.userId),
    index("trade_tags_tag_idx").on(t.tagId),
  ],
);

/* ------------------------------ daily routine ------------------------------ */

export const RULE_STAGES = ["prepare", "trade", "reflect"] as const;
export type RuleStage = (typeof RULE_STAGES)[number];

/** One checkable rule in the daily Routine tracker. */
export const tradingRules = pgTable(
  "trading_rules",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    stage: text("stage").$type<RuleStage>().notNull().default("prepare"),
    title: text("title").notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trading_rules_user_idx").on(t.userId),
    uniqueIndex("trading_rules_user_title_uq").on(t.userId, t.title),
  ],
);

/** The pre-market plan and end-of-day review for one trading date. */
export const dailyPlans = pgTable(
  "daily_plans",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    planDate: date("plan_date").notNull(),
    /* Before the session */
    intention: text("intention"),
    marketBias: text("market_bias"),
    watchlist: text("watchlist"),
    maxTrades: integer("max_trades"),
    maxRiskPct: numeric("max_risk_pct", { precision: 5, scale: 2, mode: "number" }),
    /* After the session */
    review: text("review"),
    rating: integer("rating"),
    followedPlan: boolean("followed_plan"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("daily_plans_user_idx").on(t.userId),
    uniqueIndex("daily_plans_user_date_uq").on(t.userId, t.planDate),
  ],
);

/** A rule ticked on a given day. The unique key makes ticking idempotent. */
export const dailyRuleChecks = pgTable(
  "daily_rule_checks",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    planDate: date("plan_date").notNull(),
    ruleId: integer("rule_id")
      .notNull()
      .references(() => tradingRules.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("daily_rule_checks_user_idx").on(t.userId),
    index("daily_rule_checks_rule_idx").on(t.ruleId),
    uniqueIndex("daily_rule_checks_user_date_rule_uq").on(t.userId, t.planDate, t.ruleId),
  ],
);

/* --------------------------- goals & risk limits --------------------------- */

/**
 * Per-account trading goals and guardrails. Amounts are in the account
 * currency; when an amount is left empty the account's percentage objective
 * is used instead, so an account always has sensible limits.
 */
export const tradingGoals = pgTable(
  "trading_goals",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** Net profit target for the account, in account currency. */
    profitTarget: numeric("profit_target", { precision: 14, scale: 2, mode: "number" }),
    /** Maximum loss allowed in a single day. */
    dailyLossLimit: numeric("daily_loss_limit", { precision: 14, scale: 2, mode: "number" }),
    /** Maximum total loss allowed on the account. */
    maxLossLimit: numeric("max_loss_limit", { precision: 14, scale: 2, mode: "number" }),
    /** Maximum planned risk for a single trade, in account currency. */
    maxRiskPerTrade: numeric("max_risk_per_trade", { precision: 14, scale: 2, mode: "number" }),
    /** Maximum planned risk for a single trade, as a percentage of the balance. */
    maxRiskPerTradePct: numeric("max_risk_per_trade_pct", { precision: 5, scale: 2, mode: "number" }),
    /** Maximum number of trades allowed in one day. */
    maxTradesPerDay: integer("max_trades_per_day"),
    /** Maximum number of trades allowed open at the same time. */
    maxOpenTrades: integer("max_open_trades"),
    /** Maximum profit allowed in a single day — reached, the day is over. */
    maxDailyProfit: numeric("max_daily_profit", { precision: 14, scale: 2, mode: "number" }),
    /** Trading window: the only hours the trader is allowed to trade. */
    tradingWindowEnabled: boolean("trading_window_enabled").notNull().default(false),
    tradingWindowStart: text("trading_window_start"),
    tradingWindowEnd: text("trading_window_end"),
    tradingWindowTz: text("trading_window_tz"),
    /** No trading around high-impact news. */
    newsBlockEnabled: boolean("news_block_enabled").notNull().default(false),
    newsBlockMinutes: integer("news_block_minutes"),
    /** Percentage of a limit at which a warning appears. */
    warnAtPct: numeric("warn_at_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(80),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trading_goals_user_idx").on(t.userId),
    uniqueIndex("trading_goals_user_account_uq").on(t.userId, t.accountId),
  ],
);

export type TradingGoal = typeof tradingGoals.$inferSelect;

/* ----------------------------- session replay ------------------------------ */

export const SESSION_MARKER_KINDS = ["note", "plan", "mistake", "win"] as const;
export type SessionMarkerKind = (typeof SESSION_MARKER_KINDS)[number];

/** A note pinned to a moment inside a trading session. */
export const sessionMarkers = pgTable(
  "session_markers",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** The trading day this marker belongs to. */
    markerDate: date("marker_date").notNull(),
    /** Exact moment the marker refers to. */
    at: timestamp("at", { withTimezone: true }).notNull(),
    kind: text("kind").$type<SessionMarkerKind>().notNull().default("note"),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("session_markers_user_idx").on(t.userId),
    index("session_markers_date_idx").on(t.markerDate),
  ],
);

export type SessionMarker = typeof sessionMarkers.$inferSelect;

/* -------------------------- performance digest ----------------------------- */

export const DIGEST_PERIODS = ["week", "month"] as const;
export type DigestPeriod = (typeof DIGEST_PERIODS)[number];

/** The numbers behind an auto-written digest. */
export type DigestMetrics = {
  pnl: number;
  trades: number;
  wins: number;
  winRate: number;
  totalR: number | null;
  avgR: number | null;
  tradingDays: number;
  bestDay: { key: string; pnl: number } | null;
  worstDay: { key: string; pnl: number } | null;
  bestSetup: string | null;
  rulesDone: number;
  rulesTotal: number;
  rulePct: number;
};

/** One auto-written weekly or monthly summary, with an optional personal note. */
export const performanceDigests = pgTable(
  "performance_digests",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    period: text("period").$type<DigestPeriod>().notNull(),
    /** First day of the week or month the digest covers. */
    periodStart: date("period_start").notNull(),
    /** The generated summary text. */
    summary: text("summary").notNull(),
    metrics: jsonb("metrics").$type<DigestMetrics>().notNull().default(sql`'{}'::jsonb`),
    /** A note the trader adds to the generated summary. */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("performance_digests_user_idx").on(t.userId),
    uniqueIndex("performance_digests_user_account_period_uq").on(
      t.userId,
      t.accountId,
      t.period,
      t.periodStart,
    ),
  ],
);

export type PerformanceDigest = typeof performanceDigests.$inferSelect;

/* ------------------------- saved views & columns --------------------------- */

/** The filters a saved trade-log view can capture. */
export type TradeViewFilters = {
  symbol?: string;
  direction?: "long" | "short";
  outcome?: "win" | "loss" | "be";
  setup?: string;
  tag?: string;
  review?: "pending" | "reviewed";
  source?: "mt5" | "manual";
};

/** A saved filter + column set for the trade log. */
export const tradeViews = pgTable(
  "trade_views",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    filters: jsonb("filters").$type<TradeViewFilters>().notNull().default(sql`'{}'::jsonb`),
    /** Ordered list of visible column keys. Empty means "the default set". */
    columns: jsonb("columns").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trade_views_user_idx").on(t.userId),
    uniqueIndex("trade_views_user_account_name_uq").on(t.userId, t.accountId, t.name),
  ],
);

export type TradeView = typeof tradeViews.$inferSelect;

/* ---------------------------- setup templates ------------------------------ */

/** A reusable setup: log the same trade again with one click. */
export const tradeTemplates = pgTable(
  "trade_templates",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    symbol: text("symbol").notNull(),
    direction: text("direction").$type<TradeDirection>().notNull().default("long"),
    entryPrice: numeric("entry_price", { precision: 18, scale: 5, mode: "number" }),
    stopLoss: numeric("stop_loss", { precision: 18, scale: 5, mode: "number" }),
    takeProfit: numeric("take_profit", { precision: 18, scale: 5, mode: "number" }),
    riskAmount: numeric("risk_amount", { precision: 14, scale: 2, mode: "number" }),
    size: numeric("size", { precision: 12, scale: 2, mode: "number" }),
    setup: text("setup"),
    notes: text("notes"),
    strategyId: integer("strategy_id").references(() => strategies.id, { onDelete: "set null" }),
    /** Tag names applied to every trade logged from this template. */
    tags: jsonb("tags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trade_templates_user_idx").on(t.userId),
    uniqueIndex("trade_templates_user_name_uq").on(t.userId, t.name),
  ],
);

export type TradeTemplate = typeof tradeTemplates.$inferSelect;

/* ------------------------------ edge: plan review ----------------------------- */

/** A plan marked as reviewed for one trading day. */
export const strategyReviews = pgTable(
  "strategy_reviews",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    strategyId: integer("strategy_id")
      .notNull()
      .references(() => strategies.id, { onDelete: "cascade" }),
    /** The trading day the review belongs to. */
    reviewDate: date("review_date").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
  },
  (t) => [
    index("strategy_reviews_user_idx").on(t.userId),
    uniqueIndex("strategy_reviews_user_strategy_date_uq").on(t.userId, t.strategyId, t.reviewDate),
  ],
);

/** One plan marked as reviewed for one trading day. */
export type StrategyReview = typeof strategyReviews.$inferSelect;

/* --------------------------------- news ------------------------------------- */

export const NEWS_IMPACTS = ["high", "medium", "low"] as const;
export type NewsImpact = (typeof NEWS_IMPACTS)[number];

export const NEWS_SOURCES = ["manual", "bundle", "provider"] as const;
export type NewsSource = (typeof NEWS_SOURCES)[number];

/** The currencies the trader watches for economic releases. */
export const newsWatchlist = pgTable(
  "news_watchlist",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    symbol: text("symbol").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("news_watchlist_user_idx").on(t.userId),
    uniqueIndex("news_watchlist_user_symbol_uq").on(t.userId, t.symbol),
  ],
);

/** One economic event on the calendar. */
export const newsEvents = pgTable(
  "news_events",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    title: text("title").notNull(),
    currency: text("currency").notNull(),
    impact: text("impact").$type<NewsImpact>().notNull().default("medium"),
    eventAt: timestamp("event_at", { withTimezone: true }).notNull(),
    forecast: numeric("forecast", { precision: 18, scale: 5, mode: "number" }),
    previous: numeric("previous", { precision: 18, scale: 5, mode: "number" }),
    actual: numeric("actual", { precision: 18, scale: 5, mode: "number" }),
    source: text("source").$type<NewsSource>().notNull().default("manual"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("news_events_user_time_idx").on(t.userId, t.eventAt),
    uniqueIndex("news_events_user_event_uq").on(t.userId, t.eventAt, t.title),
  ],
);

/** One economic event on the calendar. */
export type NewsEvent = typeof newsEvents.$inferSelect;

/* ----------------------------- provider cache -------------------------------- */

/**
 * The macro indicators Alpha Vantage publishes, cached for every user.
 *
 * There is no user data in this table — the values are the same for every
 * trader — so it is read-only from the app's side and never scoped by user.
 */
export const newsMacro = pgTable("news_macro", {
  /** The key the indicator is cached under, e.g. "cpi". */
  indicator: text("indicator").primaryKey(),
  title: text("title").notNull(),
  currency: text("currency").notNull().default("USD"),
  impact: text("impact").$type<NewsImpact>().notNull().default("medium"),
  /** The unit Alpha Vantage reports the values in. */
  unit: text("unit"),
  /** The period the latest value belongs to. */
  latestDate: date("latest_date"),
  latestValue: numeric("latest_value", { precision: 18, scale: 5, mode: "number" }),
  /** The period before it. */
  previousDate: date("previous_date"),
  previousValue: numeric("previous_value", { precision: 18, scale: 5, mode: "number" }),
  /** The last few values, newest first. */
  history: jsonb("history")
    .$type<{ date: string; value: number }[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  /** When the value was last fetched from the provider. */
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The market headlines the provider published.
 *
 * Like the macro values, these carry no user data — every trader reads the
 * same feed and filters it by their own watchlist.
 */
export const newsArticles = pgTable(
  "news_articles",
  {
    id: serial("id").primaryKey(),
    /** The article's address — the same article is never stored twice. */
    url: text("url").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    /** The outlet the article came from. */
    source: text("source"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    /** -1 (negative) to 1 (positive). */
    sentiment: numeric("sentiment", { precision: 6, scale: 4, mode: "number" }),
    sentimentLabel: text("sentiment_label"),
    /** The tickers the article mentions, e.g. "FOREX:EUR". */
    tickers: jsonb("tickers")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    topics: jsonb("topics")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("news_articles_url_uq").on(t.url),
    index("news_articles_published_idx").on(t.publishedAt),
  ],
);

/**
 * The provider's own bookkeeping — how much of the daily allowance is used,
 * and what the provider answered the last time it was asked for headlines.
 *
 * There is no user data here either: the allowance belongs to the key, not
 * to a trader.
 */
export const newsProviderState = pgTable("news_provider_state", {
  /** What the entry is about, e.g. "daily" or "headlines". */
  key: text("key").primaryKey(),
  /** The entry itself, stored as JSON. */
  value: text("value"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NewsMacro = typeof newsMacro.$inferSelect;
export type NewsArticle = typeof newsArticles.$inferSelect;
export type NewsProviderState = typeof newsProviderState.$inferSelect;

/* --------------------------------- floai ------------------------------------ */

export const floaiConversations = pgTable(
  "floai_conversations",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    title: text("title").notNull().default("New conversation"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("floai_conversations_user_idx").on(t.userId)],
);

/** One conversation with the coach. */
export type FloaiConversation = typeof floaiConversations.$inferSelect;

export const FLOAI_ROLES = ["user", "assistant"] as const;
export type FloaiRole = (typeof FLOAI_ROLES)[number];

export const floaiMessages = pgTable(
  "floai_messages",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => floaiConversations.id, { onDelete: "cascade" }),
    role: text("role").$type<FloaiRole>().notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("floai_messages_user_idx").on(t.userId),
    index("floai_messages_conversation_idx").on(t.conversationId),
  ],
);

/** One message inside a conversation. */
export type FloaiMessage = typeof floaiMessages.$inferSelect;

/** A saved piece of coaching, generated from the trader's own numbers. */
export const floaiInsights = pgTable(
  "floai_insights",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    accountId: integer("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    severity: text("severity").notNull().default("info"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("floai_insights_user_idx").on(t.userId)],
);

/** One saved piece of coaching. */
export type FloaiInsight = typeof floaiInsights.$inferSelect;

/* ------------------------------- sanctuary ---------------------------------- */

/** One finished breathing or meditation session. */
export const sanctuarySessions = pgTable(
  "sanctuary_sessions",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    sessionKey: text("session_key").notNull(),
    minutes: integer("minutes").notNull(),
    moodBefore: text("mood_before"),
    moodAfter: text("mood_after"),
    note: text("note"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("sanctuary_sessions_user_idx").on(t.userId)],
);

/* -------------------------------- academy ----------------------------------- */

/** One completed lesson. */
export const academyProgress = pgTable(
  "academy_progress",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    courseKey: text("course_key").notNull(),
    lessonKey: text("lesson_key").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("academy_progress_user_idx").on(t.userId),
    uniqueIndex("academy_progress_user_lesson_uq").on(t.userId, t.lessonKey),
  ],
);

/* --------------------------- notebook: folders & notes ----------------------- */

/** A folder in the notebook. */
export type NotebookFolder = typeof notebookFolders.$inferSelect;

/** A free-form note. */
export type NotebookNote = typeof notebookNotes.$inferSelect;

/** A reusable note template. */
export type NotebookTemplate = typeof notebookTemplates.$inferSelect;

export const notebookFolders = pgTable(
  "notebook_folders",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    color: text("color").notNull().default("#0781fe"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notebook_folders_user_idx").on(t.userId),
    uniqueIndex("notebook_folders_user_name_uq").on(t.userId, t.name),
  ],
);

/** A free-form note. Unlike reflections, notes are not tied to a date. */
export const notebookNotes = pgTable(
  "notebook_notes",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    folderId: integer("folder_id").references(() => notebookFolders.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notebook_notes_user_idx").on(t.userId),
    index("notebook_notes_folder_idx").on(t.folderId),
  ],
);

/** A reusable note template. */
export const notebookTemplates = pgTable(
  "notebook_templates",
  {
    id: serial("id").primaryKey(),
    /** Owning Supabase Auth user. */
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    content: text("content").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notebook_templates_user_idx").on(t.userId),
    uniqueIndex("notebook_templates_user_name_uq").on(t.userId, t.name),
  ],
);

export const accountsRelations = relations(accounts, ({ many }) => ({
  trades: many(trades),
}));

export const tradesRelations = relations(trades, ({ one }) => ({
  account: one(accounts, { fields: [trades.accountId], references: [accounts.id] }),
}));

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
/** The account shape that is safe to hand to client components — no credentials. */
export type PublicAccount = Omit<Account, "mt5InvestorPassword"> & { hasMt5Password: boolean };
export type Trade = typeof trades.$inferSelect;
export type NewTrade = typeof trades.$inferInsert;
export type ChartCandle = typeof chartCandles.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type NewJournalEntry = typeof journalEntries.$inferInsert;

export type Tag = typeof tags.$inferSelect;
export type NewTag = typeof tags.$inferInsert;
/** The tag fields safe to send to client components. */
export type TradeTag = Pick<Tag, "id" | "name" | "color">;
export type TradeWithTags = Trade & { tags: TradeTag[] };

export type TradingRule = typeof tradingRules.$inferSelect;
export type NewTradingRule = typeof tradingRules.$inferInsert;
export type DailyPlan = typeof dailyPlans.$inferSelect;
export type NewDailyPlan = typeof dailyPlans.$inferInsert;
export type DailyRuleCheck = typeof dailyRuleChecks.$inferSelect;
