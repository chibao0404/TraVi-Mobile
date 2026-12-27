-- A trip the guest kept from the assistant. The plan is a copy, so it stays after the conversation expires.
CREATE TABLE saved_trip (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES app_user,
 -- No foreign key: conversation turns are deleted when they expire.
 turn_id uuid NOT NULL,
 location_id uuid NOT NULL REFERENCES location,
 title text NOT NULL CHECK (title=btrim(title) AND char_length(title) BETWEEN 1 AND 80),
 check_in date NOT NULL,
 check_out date NOT NULL,
 plan jsonb NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK (version>0),
 -- Only the hash of the newest calendar link is kept. The link works for a few minutes.
 calendar_hash text UNIQUE CHECK (calendar_hash ~ '^[0-9a-f]{64}$'),
 calendar_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (check_out>check_in),
 CHECK ((calendar_hash IS NULL)=(calendar_expires_at IS NULL)),
 UNIQUE (owner_id,turn_id)
);
CREATE INDEX saved_trip_owner_idx ON saved_trip (owner_id,check_in);
