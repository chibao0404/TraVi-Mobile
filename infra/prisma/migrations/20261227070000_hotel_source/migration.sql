-- A room can offer a choice of beds, such as one double or two singles. Rows with the same option belong together.
ALTER TABLE room_bed ADD COLUMN option integer NOT NULL DEFAULT 1 CHECK (option BETWEEN 1 AND 3);
ALTER TABLE room_bed DROP CONSTRAINT room_bed_pkey;
ALTER TABLE room_bed ADD PRIMARY KEY (room_id,option,type);
ALTER TABLE room_bed DROP CONSTRAINT room_bed_count_check;
ALTER TABLE room_bed ADD CONSTRAINT room_bed_count_check CHECK (count BETWEEN 1 AND 10);
-- Road distance from the city centre, measured by a routing service. Null keeps the estimate from coordinates.
ALTER TABLE hotel ADD COLUMN center_road_km double precision CHECK (center_road_km>=0);
ALTER TABLE hotel ADD COLUMN center_road_source text;
