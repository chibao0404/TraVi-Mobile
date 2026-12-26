-- Additive only. Editable rules that produce rate_day, and the exact nights each flash sale covers.
CREATE TABLE holiday (
 date date PRIMARY KEY, name text NOT NULL,
 surcharge_percent integer NOT NULL CHECK(surcharge_percent BETWEEN 0 AND 300)
);
CREATE TABLE room_pricing (
 room_id uuid PRIMARY KEY REFERENCES room_type,
 base_vnd bigint NOT NULL CHECK(base_vnd BETWEEN 10000 AND 1000000000),
 -- Seven percentages, Sunday first, added to base_vnd.
 weekday_percent integer[] NOT NULL CHECK(cardinality(weekday_percent)=7 AND array_position(weekday_percent,NULL) IS NULL
  AND -90<=ALL(weekday_percent) AND 300>=ALL(weekday_percent))
);
CREATE TABLE flash_sale_night (
 sale_id uuid NOT NULL REFERENCES flash_sale, date date NOT NULL, PRIMARY KEY(sale_id,date)
);
