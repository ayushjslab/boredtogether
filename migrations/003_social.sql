CREATE TABLE social_keys (guest_id uuid PRIMARY KEY REFERENCES guests(id), public_key text NOT NULL);
CREATE TABLE friendships (a uuid NOT NULL REFERENCES guests(id), b uuid NOT NULL REFERENCES guests(id), requester uuid NOT NULL REFERENCES guests(id), accepted boolean NOT NULL DEFAULT false, PRIMARY KEY(a,b), CHECK(a<b), CHECK(requester=a OR requester=b));
CREATE INDEX friendships_b ON friendships(b);
CREATE TABLE private_messages (id uuid PRIMARY KEY, sender uuid NOT NULL REFERENCES guests(id), recipient uuid NOT NULL REFERENCES guests(id), created bigint NOT NULL, body jsonb NOT NULL, CHECK(sender<>recipient));
CREATE INDEX private_messages_pair ON private_messages(sender,recipient,created);
CREATE INDEX private_messages_created ON private_messages(created);
