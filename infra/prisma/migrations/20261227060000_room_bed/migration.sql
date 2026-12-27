-- Which beds one room has. They explain the guest limit, which stays in room_type.capacity.
CREATE TABLE room_bed (
 room_id uuid NOT NULL REFERENCES room_type,
 type text NOT NULL CHECK (type IN ('SINGLE','DOUBLE','QUEEN','KING','SOFA')),
 count integer NOT NULL CHECK (count BETWEEN 1 AND 6),
 PRIMARY KEY (room_id,type)
);
