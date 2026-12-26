-- Additive only. Attractions are suggestions: they have no stock, price lock or booking.
-- NULL hours, ticket price or coordinates mean "not known", never "free" or "always open".
CREATE TABLE attraction (
 id uuid PRIMARY KEY, location_id uuid NOT NULL REFERENCES location,
 name text NOT NULL, address text NOT NULL, description text NOT NULL,
 tags text[] NOT NULL CHECK(cardinality(tags) BETWEEN 1 AND 3 AND tags<@ARRAY['NATURE','CULTURE','ARCHITECTURE','SPIRITUAL','RELAX','SHOPPING']),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 outdoor boolean NOT NULL, visit_minutes integer NOT NULL CHECK(visit_minutes BETWEEN 15 AND 480),
 open_ranges jsonb CHECK(jsonb_typeof(open_ranges)='array'),
 ticket_min_vnd bigint CHECK(ticket_min_vnd>=0), ticket_max_vnd bigint CHECK(ticket_max_vnd<=9007199254740991),
 priority integer NOT NULL CHECK(priority BETWEEN 1 AND 5),
 sources text[] NOT NULL CHECK(cardinality(sources)>0), checked_on date NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), active boolean NOT NULL DEFAULT true,
 CHECK((ticket_min_vnd IS NULL)=(ticket_max_vnd IS NULL)), CHECK(ticket_max_vnd>=ticket_min_vnd)
);
CREATE INDEX attraction_location_idx ON attraction(location_id,active,id);
CREATE TABLE attraction_image (
 id uuid PRIMARY KEY, attraction_id uuid NOT NULL REFERENCES attraction,
 version integer NOT NULL CHECK(version>0), object_key text NOT NULL, alt text NOT NULL,
 source_url text, license_note text NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE INDEX attraction_image_idx ON attraction_image(attraction_id,active);
ALTER TABLE hotel ADD COLUMN latitude double precision CHECK(latitude BETWEEN -90 AND 90),
 ADD COLUMN longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 ADD CONSTRAINT hotel_point_check CHECK((latitude IS NULL)=(longitude IS NULL));
ALTER TABLE restaurant ADD COLUMN latitude double precision CHECK(latitude BETWEEN -90 AND 90),
 ADD COLUMN longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 ADD CONSTRAINT restaurant_point_check CHECK((latitude IS NULL)=(longitude IS NULL));
