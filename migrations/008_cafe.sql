-- Executed inside the existing migration runner's transaction and advisory lock.
ALTER TABLE guest_notes
  ADD COLUMN author_name text,
  ADD COLUMN kind text CHECK (kind IN ('book', 'notice')),
  ADD COLUMN chess boolean NOT NULL DEFAULT false;

CREATE TABLE cafe_votes (
  day date NOT NULL,
  guest_id uuid NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  choice smallint NOT NULL CHECK (choice IN (0,1)),
  PRIMARY KEY (day,guest_id)
);

CREATE TABLE cafe_passports (
  guest_id uuid PRIMARY KEY REFERENCES guests(id) ON DELETE CASCADE,
  body jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS blocks_target_idx ON blocks(target_id);
