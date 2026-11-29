-- EdgeFlo feature set for tradeCal.
-- Every table carries user_id so a query can never cross accounts.

/* ------------------------------ edge: plan review ----------------------------- */

-- A daily "mark as reviewed" on a trade plan, the way EdgeFlo closes the loop
-- between the plan written before the session and the trades taken in it.
create table if not exists strategy_reviews (
  id serial primary key,
  user_id uuid not null,
  strategy_id integer not null references strategies(id) on delete cascade,
  review_date date not null,
  reviewed_at timestamptz not null default now(),
  notes text
);

create unique index if not exists strategy_reviews_user_strategy_date_uq
  on strategy_reviews(user_id, strategy_id, review_date);
create index if not exists strategy_reviews_user_idx on strategy_reviews(user_id);

/* --------------------------------- news ------------------------------------- */

-- The currencies the trader actually cares about (EUR, USD, GBP, ...).
create table if not exists news_watchlist (
  id serial primary key,
  user_id uuid not null,
  symbol text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists news_watchlist_user_symbol_uq
  on news_watchlist(user_id, symbol);

-- Economic events. Bundled and provider events are cached here so the same
-- event is not shown twice; manual events are added by the trader.
create table if not exists news_events (
  id serial primary key,
  user_id uuid not null,
  title text not null,
  currency text not null,
  impact text not null default 'medium',
  event_at timestamptz not null,
  forecast numeric(18, 5),
  previous numeric(18, 5),
  actual numeric(18, 5),
  source text not null default 'manual',
  note text,
  created_at timestamptz not null default now()
);

create index if not exists news_events_user_time_idx on news_events(user_id, event_at);
create unique index if not exists news_events_user_event_uq
  on news_events(user_id, event_at, title);

-- The Alpha Vantage macro indicators, cached so the daily request allowance
-- is not spent on every page view. There is no user data here: the values are
-- the same for every trader.
create table if not exists news_macro (
  indicator text primary key,
  title text not null,
  currency text not null default 'USD',
  impact text not null default 'medium',
  unit text,
  latest_date date,
  latest_value numeric(18, 5),
  previous_date date,
  previous_value numeric(18, 5),
  history jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);

-- The market headlines the provider published. Same story: no user data.
create table if not exists news_articles (
  id serial primary key,
  url text not null,
  title text not null,
  summary text,
  source text,
  published_at timestamptz not null,
  sentiment numeric(6, 4),
  sentiment_label text,
  tickers jsonb not null default '[]'::jsonb,
  topics jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);

create unique index if not exists news_articles_url_uq on news_articles(url);
create index if not exists news_articles_published_idx on news_articles(published_at);

-- The provider's own bookkeeping: how much of the daily request allowance is
-- used and what the provider answered the last time it was asked for
-- headlines. No user data — the allowance belongs to the API key.
create table if not exists news_provider_state (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

/* --------------------------------- floai ------------------------------------ */

create table if not exists floai_conversations (
  id serial primary key,
  user_id uuid not null,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists floai_conversations_user_idx on floai_conversations(user_id);

create table if not exists floai_messages (
  id serial primary key,
  user_id uuid not null,
  conversation_id integer not null references floai_conversations(id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists floai_messages_user_idx on floai_messages(user_id);
create index if not exists floai_messages_conversation_idx on floai_messages(conversation_id);

-- Saved coaching insights, generated from the trader's own numbers.
create table if not exists floai_insights (
  id serial primary key,
  user_id uuid not null,
  account_id integer references accounts(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  severity text not null default 'info',
  created_at timestamptz not null default now()
);

create index if not exists floai_insights_user_idx on floai_insights(user_id);

/* ------------------------------- sanctuary ---------------------------------- */

-- One completed meditation / breathing session.
create table if not exists sanctuary_sessions (
  id serial primary key,
  user_id uuid not null,
  session_key text not null,
  minutes integer not null,
  mood_before text,
  mood_after text,
  note text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists sanctuary_sessions_user_idx on sanctuary_sessions(user_id);

/* -------------------------------- academy ----------------------------------- */

create table if not exists academy_progress (
  id serial primary key,
  user_id uuid not null,
  course_key text not null,
  lesson_key text not null,
  completed_at timestamptz not null default now()
);

create unique index if not exists academy_progress_user_lesson_uq
  on academy_progress(user_id, lesson_key);

/* --------------------------- notebook: folders & notes ----------------------- */

create table if not exists notebook_folders (
  id serial primary key,
  user_id uuid not null,
  name text not null,
  color text not null default '#0781fe',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists notebook_folders_user_name_uq on notebook_folders(user_id, name);

create table if not exists notebook_notes (
  id serial primary key,
  user_id uuid not null,
  folder_id integer references notebook_folders(id) on delete set null,
  title text not null,
  content text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notebook_notes_user_idx on notebook_notes(user_id);
create index if not exists notebook_notes_folder_idx on notebook_notes(folder_id);

create table if not exists notebook_templates (
  id serial primary key,
  user_id uuid not null,
  name text not null,
  content text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists notebook_templates_user_name_uq on notebook_templates(user_id, name);

/* ------------------------------ column additions ----------------------------- */

-- Edge trade plans: the structured sections of a plan, next to the descriptive
-- fields the playbook already stores.
alter table strategies add column if not exists charting_process text;
alter table strategies add column if not exists management_rules text;
alter table strategies add column if not exists exit_criteria text;
alter table strategies add column if not exists trading_notes text;
alter table strategies add column if not exists preset_key text;

-- Did the trade follow its plan, and how good was the setup?
alter table trades add column if not exists plan_followed boolean;
alter table trades add column if not exists setup_quality text;

-- Guardrails: the daily profit cap, the trading window and the news block.
alter table trading_goals add column if not exists max_daily_profit numeric(14, 2);
alter table trading_goals add column if not exists trading_window_enabled boolean not null default false;
alter table trading_goals add column if not exists trading_window_start text;
alter table trading_goals add column if not exists trading_window_end text;
alter table trading_goals add column if not exists trading_window_tz text;
alter table trading_goals add column if not exists news_block_enabled boolean not null default false;
alter table trading_goals add column if not exists news_block_minutes integer;
