CREATE TABLE device_keys (guest_id uuid PRIMARY KEY REFERENCES guests(id), public_key text NOT NULL);
