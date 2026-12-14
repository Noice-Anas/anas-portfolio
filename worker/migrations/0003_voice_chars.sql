-- Characters of an answer read aloud by Tilda's voice (ElevenLabs), for the cost
-- report. NULL = not spoken. Also makes /api/speak speak each answer only once.
ALTER TABLE chat_messages ADD COLUMN voice_chars INTEGER;
