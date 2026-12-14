-- Tilda's saved replies (owner, 2026-12-14: "save her replies and voices and use
-- them instead of generating new ones"). One row per distinct conversation: the
-- key is a hash of the prompt and site knowledge, the model, the page, the
-- language and the whole conversation so far, so a reply is reused only for the
-- exact same situation and a site rebuild starts fresh. `voice` holds the saved
-- sentence audio keys (R2) and the voices they were made with.
CREATE TABLE IF NOT EXISTS reply_cache (
  cache_key   TEXT    PRIMARY KEY,
  page        TEXT,
  lang        TEXT,
  answer      TEXT    NOT NULL,
  actions     TEXT,
  voice       TEXT,
  hits        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_hit_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reply_cache_created ON reply_cache (created_at);
-- Per exchange: the sentence audio keys she spoke (so the next page can finish
-- speaking after her mid-answer walk) and whether the reply came from the cache.
ALTER TABLE chat_messages ADD COLUMN voice_keys TEXT;
ALTER TABLE chat_messages ADD COLUMN cached INTEGER NOT NULL DEFAULT 0;
