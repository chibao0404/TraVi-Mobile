-- Additive only. Distances are computed from coordinates and are never stored.
-- The centre is a named landmark. latitude and longitude stay as they are because weather uses them.
ALTER TABLE location ADD COLUMN center_name text,
 ADD COLUMN center_latitude double precision CHECK(center_latitude BETWEEN -90 AND 90),
 ADD COLUMN center_longitude double precision CHECK(center_longitude BETWEEN -180 AND 180),
 ADD CONSTRAINT location_center_check CHECK((center_name IS NULL)=(center_latitude IS NULL) AND (center_latitude IS NULL)=(center_longitude IS NULL));
-- Where the hotel position came from. NULL coordinates mean "not known".
ALTER TABLE hotel ADD COLUMN point_source text;
