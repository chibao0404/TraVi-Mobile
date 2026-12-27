-- A place to drink is not a place for lunch or dinner. A price nobody states stays empty.
ALTER TABLE restaurant ADD COLUMN drink boolean NOT NULL DEFAULT false;
UPDATE restaurant SET drink=true WHERE cuisine='Trà, cà phê và ăn nhẹ';
ALTER TABLE restaurant ALTER COLUMN price_min_vnd DROP NOT NULL, ALTER COLUMN price_max_vnd DROP NOT NULL;
ALTER TABLE restaurant ADD CONSTRAINT restaurant_price_known_check CHECK ((price_min_vnd IS NULL)=(price_max_vnd IS NULL));
