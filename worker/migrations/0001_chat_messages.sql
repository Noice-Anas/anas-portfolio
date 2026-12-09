-- One row per exchange with Tilda: the visitor's question and her answer.
-- Visitors are an anonymous random id kept in their browser; no IP is stored.
-- Rows older than 180 days are deleted daily by the Worker's scheduled handler.
CREATE TABLE IF NOT EXISTS chat_messages (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  visitor_id         TEXT    NOT NULL,
  session_id         TEXT    NOT NULL,
  page               TEXT,
  lang               TEXT,
  country            TEXT,
  question           TEXT    NOT NULL,
  answer             TEXT,
  actions            TEXT,            -- JSON array of the site actions she took
  error              TEXT,            -- error code when the answer failed
  model              TEXT,
  input_tokens       INTEGER,
  output_tokens      INTEGER,
  cache_read_tokens  INTEGER,
  cache_write_tokens INTEGER,
  cost_usd           REAL,
  first_word_ms      INTEGER,
  total_ms           INTEGER
);
CREATE INDEX IF NOT EXISTS idx_chat_created ON chat_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_chat_visitor ON chat_messages (visitor_id, created_at);
