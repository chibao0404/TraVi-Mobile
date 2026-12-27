-- The owner finds the usual price and party size too sensitive to keep in a profile. A search still asks for them.
ALTER TABLE guest_profile DROP COLUMN nightly_budget_vnd,DROP COLUMN guests;
