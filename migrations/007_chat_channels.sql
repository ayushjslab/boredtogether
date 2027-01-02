ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'general';
CREATE INDEX IF NOT EXISTS messages_channel_created_idx ON messages(channel,created_at);
