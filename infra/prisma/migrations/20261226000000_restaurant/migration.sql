-- Additive only. Demo restaurants with licensed photos. No existing table changes.
CREATE TABLE restaurant (
 id uuid PRIMARY KEY, location_id uuid NOT NULL REFERENCES location,
 name text NOT NULL, address text NOT NULL, cuisine text NOT NULL, description text,
 price_min_vnd bigint NOT NULL CHECK(price_min_vnd>=0),
 price_max_vnd bigint NOT NULL CHECK(price_max_vnd<=9007199254740991),
 open_time time NOT NULL, close_time time NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), active boolean NOT NULL DEFAULT true,
 demo boolean NOT NULL DEFAULT true, CHECK(price_max_vnd>=price_min_vnd)
);
CREATE INDEX restaurant_location_idx ON restaurant(location_id,active,id);
CREATE TABLE restaurant_image (
 id uuid PRIMARY KEY, restaurant_id uuid NOT NULL REFERENCES restaurant,
 version integer NOT NULL CHECK(version>0), object_key text NOT NULL, alt text NOT NULL,
 source_url text, license_note text NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE INDEX restaurant_image_idx ON restaurant_image(restaurant_id,active);
