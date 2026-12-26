-- Additive only. Who may post sales for a hotel, and who posted each sale. The app shows posted sales only.
CREATE TABLE hotel_partner (
 user_id uuid NOT NULL REFERENCES app_user, hotel_id uuid NOT NULL REFERENCES hotel,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,hotel_id)
);
CREATE INDEX hotel_partner_hotel_idx ON hotel_partner(hotel_id);
ALTER TABLE flash_sale ADD COLUMN submitted_by uuid REFERENCES app_user,
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN withdrawn_at timestamptz;
-- How a hotel answers a new booking, the approved bytes of a photo, and the cover photo of a city.
ALTER TABLE hotel ADD COLUMN booking_mode text NOT NULL DEFAULT 'AUTO_CONFIRM' CHECK(booking_mode IN ('AUTO_CONFIRM','AUTO_REJECT','MANUAL_TIMEOUT'));
ALTER TABLE room_image ADD COLUMN sha256 text CHECK(sha256 ~ '^[0-9a-f]{64}$');
ALTER TABLE location ADD COLUMN cover_image_id uuid REFERENCES room_image;
