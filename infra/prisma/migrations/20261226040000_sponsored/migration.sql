-- Additive only. Hotels that pay for one labelled slot in the assistant. Daily counters hold no personal data.
CREATE TABLE ad_campaign (
 id uuid PRIMARY KEY, hotel_id uuid NOT NULL REFERENCES hotel,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true, CHECK(ends_at>starts_at)
);
CREATE INDEX ad_campaign_hotel_idx ON ad_campaign(hotel_id,ends_at) WHERE active;
CREATE TABLE ad_daily (
 campaign_id uuid NOT NULL REFERENCES ad_campaign, date date NOT NULL,
 impressions integer NOT NULL DEFAULT 0 CHECK(impressions>=0),
 clicks integer NOT NULL DEFAULT 0 CHECK(clicks>=0),
 bookings integer NOT NULL DEFAULT 0 CHECK(bookings>=0),
 PRIMARY KEY(campaign_id,date)
);
