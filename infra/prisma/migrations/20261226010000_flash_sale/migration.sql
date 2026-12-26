-- Additive only. Timed room discounts with a limited number of bookings. Existing quotes and bookings keep NULL.
CREATE TABLE flash_sale (
 id uuid PRIMARY KEY, room_id uuid NOT NULL REFERENCES room_type,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 percent_off integer NOT NULL CHECK(percent_off BETWEEN 1 AND 90),
 stay_from date NOT NULL, stay_to date NOT NULL,
 quota integer NOT NULL CHECK(quota>0), claimed integer NOT NULL DEFAULT 0 CHECK(claimed>=0),
 active boolean NOT NULL DEFAULT true,
 UNIQUE(room_id,starts_at), CHECK(ends_at>starts_at), CHECK(stay_to>stay_from), CHECK(claimed<=quota)
);
CREATE INDEX flash_sale_window_idx ON flash_sale(ends_at,starts_at) WHERE active;
ALTER TABLE quote ADD COLUMN flash_sale_id uuid REFERENCES flash_sale, ADD COLUMN flash_snapshot jsonb,
 ADD CONSTRAINT quote_flash_check CHECK((flash_sale_id IS NULL)=(flash_snapshot IS NULL));
ALTER TABLE booking ADD COLUMN flash_sale_id uuid REFERENCES flash_sale;
CREATE UNIQUE INDEX booking_one_flash_per_owner_idx ON booking(owner_id,flash_sale_id)
 WHERE status IN ('PENDING','CONFIRMED') AND flash_sale_id IS NOT NULL;
