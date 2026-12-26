-- One order may hold several rooms of one hotel. room_lines is NULL for a normal single-room order.
-- room_id stays the first room of the combo. Existing rows already satisfy the wider key and check.
ALTER TABLE quote ADD COLUMN room_lines jsonb CHECK(jsonb_typeof(room_lines)='array');
ALTER TABLE booking ADD COLUMN room_lines jsonb CHECK(jsonb_typeof(room_lines)='array');
ALTER TABLE booking_night DROP CONSTRAINT booking_night_pkey, ADD PRIMARY KEY(booking_id,room_id,date),
 DROP CONSTRAINT booking_night_quantity_check, ADD CONSTRAINT booking_night_quantity_check CHECK(quantity BETWEEN 1 AND 8);
