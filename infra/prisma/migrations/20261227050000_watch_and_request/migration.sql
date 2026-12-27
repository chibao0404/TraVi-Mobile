-- A guest follows the price of one room for fixed dates. The row keeps the last values seen, so only a real change is told.
CREATE TABLE price_watch (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES app_user,
 room_id uuid NOT NULL REFERENCES room_type,
 check_in date NOT NULL,
 check_out date NOT NULL,
 start_vnd bigint NOT NULL CHECK (start_vnd>0),
 last_vnd bigint NOT NULL CHECK (last_vnd>0),
 last_left integer NOT NULL CHECK (last_left>=0),
 -- The newest change. One watch shows one notice.
 notice_kind text CHECK (notice_kind IN ('DROP','LOW','SOLD_OUT')),
 notice_from_vnd bigint,
 notice_vnd bigint,
 notice_left integer,
 noticed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (check_out>check_in),
 CHECK ((notice_kind IS NULL)=(noticed_at IS NULL)),
 UNIQUE (owner_id,room_id,check_in,check_out)
);
-- What a guest asks the hotel about one booking, and the hotel's own answer. It never changes the booking by itself.
CREATE TABLE booking_request (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES app_user,
 booking_id uuid NOT NULL REFERENCES booking,
 kind text NOT NULL CHECK (kind IN ('EARLY_CHECK_IN','LATE_CHECK_OUT','EXTRA_BED','DATE_CHANGE','SUPPORT')),
 message text NOT NULL CHECK (message=btrim(message) AND char_length(message) BETWEEN 1 AND 500),
 -- Earlier questions of the chat that the guest saw before sending.
 context text[] NOT NULL DEFAULT '{}' CHECK (cardinality(context)<=4),
 status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACCEPTED','DECLINED')),
 reply text CHECK (reply=btrim(reply) AND char_length(reply) BETWEEN 1 AND 500),
 answered_by uuid REFERENCES app_user,
 created_at timestamptz NOT NULL DEFAULT now(),
 answered_at timestamptz,
 CHECK ((status='OPEN')=(answered_at IS NULL)),
 CHECK ((status='OPEN')=(answered_by IS NULL)),
 CHECK (status='OPEN' OR reply IS NOT NULL)
);
CREATE UNIQUE INDEX booking_request_open_idx ON booking_request (booking_id,kind) WHERE status='OPEN';
CREATE INDEX booking_request_booking_idx ON booking_request (booking_id,created_at DESC);
CREATE INDEX booking_request_owner_idx ON booking_request (owner_id,answered_at DESC);
