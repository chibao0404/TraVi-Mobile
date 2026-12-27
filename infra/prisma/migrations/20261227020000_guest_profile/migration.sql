-- What a guest told the app about themselves. Every answer is optional except that an empty name is never stored.
CREATE TABLE guest_profile (
 owner_id uuid PRIMARY KEY REFERENCES app_user,
 display_name text CHECK (display_name=btrim(display_name) AND char_length(display_name) BETWEEN 1 AND 60),
 phone text CHECK (phone ~ '^0[0-9]{9}$'),
 city_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(city_ids)<=5),
 attributes text[] NOT NULL DEFAULT '{}' CHECK (cardinality(attributes)<=7),
 nightly_budget_vnd bigint CHECK (nightly_budget_vnd BETWEEN 100000 AND 1000000000),
 guests integer CHECK (guests BETWEEN 1 AND 20),
 version integer NOT NULL DEFAULT 1 CHECK (version>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
