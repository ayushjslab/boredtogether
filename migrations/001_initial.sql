CREATE TABLE IF NOT EXISTS guests (
 id uuid PRIMARY KEY, name text NOT NULL, avatar text NOT NULL, mood text NOT NULL DEFAULT '',
 country text, created_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(),
 banned_until timestamptz
);
CREATE TABLE IF NOT EXISTS visits (
 guest_id uuid NOT NULL REFERENCES guests(id), day date NOT NULL, seconds bigint NOT NULL DEFAULT 0, country text, PRIMARY KEY (guest_id, day)
);
CREATE TABLE IF NOT EXISTS messages (
 id uuid PRIMARY KEY, guest_id uuid NOT NULL REFERENCES guests(id), author jsonb NOT NULL,
 body text NOT NULL CHECK (char_length(body) <= 500), reply_to uuid,
 created_at timestamptz NOT NULL DEFAULT now(), reactions jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS messages_created_idx ON messages(created_at);
CREATE TABLE IF NOT EXISTS world_days (
 day date PRIMARY KEY, archived boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS world_objects (
 day date NOT NULL REFERENCES world_days(day), x integer NOT NULL CHECK (x BETWEEN 0 AND 9),
 y integer NOT NULL CHECK (y BETWEEN 0 AND 5), guest_id uuid NOT NULL REFERENCES guests(id),
 type text NOT NULL, PRIMARY KEY(day,x,y), UNIQUE(day,guest_id)
);
CREATE TABLE IF NOT EXISTS reports (
 id uuid PRIMARY KEY, reporter_id uuid NOT NULL REFERENCES guests(id), message_id uuid NOT NULL,
 target_id uuid NOT NULL, reason text NOT NULL, evidence jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'open'
);
CREATE INDEX IF NOT EXISTS reports_created_idx ON reports(created_at);
CREATE TABLE IF NOT EXISTS activity_results (
 id uuid PRIMARY KEY, type text NOT NULL, started_at timestamptz NOT NULL, ended_at timestamptz NOT NULL, result text NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
 guest_id uuid NOT NULL REFERENCES guests(id), target_id uuid NOT NULL REFERENCES guests(id),
 PRIMARY KEY(guest_id,target_id)
);

CREATE TABLE IF NOT EXISTS guest_notes (
 id uuid PRIMARY KEY, guest_id uuid NOT NULL REFERENCES guests(id), body text NOT NULL,
 status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now()
);
