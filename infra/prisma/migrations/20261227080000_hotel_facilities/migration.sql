-- What the source page lists for the whole building, in its own words, and its star class. Empty or null means not known.
ALTER TABLE hotel ADD COLUMN facilities text[] NOT NULL DEFAULT '{}';
ALTER TABLE hotel ADD COLUMN stars smallint CHECK (stars BETWEEN 1 AND 5);
