-- Messages per day, for the daily limits (worker/src/limits.ts). `scope` is either
-- "visitor:<anonymous browser id>" or "network:<keyed hash of the day and the address>":
-- the address itself is never stored, and the hash changes every day. `day` is the
-- date in Riyadh. Rows are deleted by the daily cron after two days.
CREATE TABLE IF NOT EXISTS daily_usage (
  day      TEXT    NOT NULL,
  scope    TEXT    NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, scope)
) WITHOUT ROWID;
