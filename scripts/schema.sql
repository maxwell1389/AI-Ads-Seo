-- Lead storage schema for LEAD_STORE=postgres.
--
-- Run once against the database named in DATABASE_URL. Works unchanged on
-- Neon, Supabase, Vercel Postgres and RDS — nothing here is provider-specific.
--
--   psql "$DATABASE_URL" -f scripts/schema.sql

CREATE TABLE IF NOT EXISTS leads (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- The only field the API treats as required. Everything else can be absent
  -- because the visitor left it blank, and NULL means exactly that: not
  -- collected. Empty strings would make "not collected" and "answered with
  -- nothing" indistinguishable when filtering.
  email       text        NOT NULL,
  locale      text,
  source      text,
  team_size   text,
  context     text,

  -- Supplied by the application rather than defaulted to now(), so the value
  -- matches the timestamp in the notification and the deployment log. Three
  -- copies of "when did this happen" that disagree are worse than one.
  received_at timestamptz NOT NULL,

  -- Set when you have acted on the lead. Kept here rather than in a separate
  -- CRM so the table stays the single source of truth until you outgrow it.
  status      text        NOT NULL DEFAULT 'new'
                          CHECK (status IN ('new', 'contacted', 'qualified', 'won', 'lost', 'spam')),
  note        text,
  handled_at  timestamptz,
  handled_by  text
);

-- The two queries you actually run: "what came in that I have not handled",
-- and "which pages and languages are producing leads".
CREATE INDEX IF NOT EXISTS leads_status_received_at_idx
  ON leads (status, received_at DESC);

CREATE INDEX IF NOT EXISTS leads_source_idx
  ON leads (source);

-- Exact-match lookup when someone replies and you need their history. Not
-- unique: the same person submitting twice is a signal, not an error, and a
-- uniqueness constraint would silently drop the second one.
CREATE INDEX IF NOT EXISTS leads_email_idx
  ON leads (lower(email));

-- Useful starting points:
--
--   Unhandled leads, newest first
--     SELECT received_at, locale, source, email, team_size, context
--     FROM leads WHERE status = 'new' ORDER BY received_at DESC;
--
--   Which pages produce leads
--     SELECT source, locale, count(*) FROM leads
--     WHERE status <> 'spam' GROUP BY source, locale ORDER BY count(*) DESC;
--
--   Mark handled
--     UPDATE leads SET status = 'contacted', handled_at = now(),
--       handled_by = 'you@company.com', note = '...' WHERE id = 123;
