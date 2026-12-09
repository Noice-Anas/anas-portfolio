-- Each answer carries the random exchange id the visitor's browser made, so the
-- next page can collect an answer that was still being written when Tilda walked
-- the visitor there (GET /api/chat/result). client_left = 1 when the visitor's
-- page closed the stream before the end (normal for those walks, not an error).
ALTER TABLE chat_messages ADD COLUMN exchange_id TEXT;
ALTER TABLE chat_messages ADD COLUMN client_left INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_chat_messages_exchange ON chat_messages (exchange_id);
