-- IE307 Implementation v1.0 — PostgreSQL reference DDL, not an executed migration.
-- UUIDs supplied by application. Prisma owns generated migrations; preserve CHECK,
-- partial indexes and SQL locks with reviewed SQL migrations. Never reset staging.
BEGIN;
CREATE TABLE app_user (
 id uuid PRIMARY KEY, firebase_uid text NOT NULL UNIQUE,
 kind text NOT NULL CHECK(kind IN ('GUEST','REGISTERED')),
 email text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE location (
 id uuid PRIMARY KEY, label text NOT NULL, timezone text NOT NULL,
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180)
);
CREATE TABLE hotel (
 id uuid PRIMARY KEY, location_id uuid NOT NULL REFERENCES location,
 name text NOT NULL, address text NOT NULL, description text,
 check_in_time time NOT NULL, check_out_time time NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), demo boolean NOT NULL DEFAULT true
);
CREATE TABLE policy (
 id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 summary text NOT NULL, cancel_pending boolean NOT NULL,
 cancel_confirmed boolean NOT NULL, cancel_before_local_time time NOT NULL,
 PRIMARY KEY(id,version)
);
CREATE TABLE room_type (
 id uuid PRIMARY KEY, hotel_id uuid NOT NULL REFERENCES hotel,
 name text NOT NULL, description text, capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 20),
 policy_id uuid NOT NULL, policy_version integer NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), active boolean NOT NULL DEFAULT true,
 FOREIGN KEY(policy_id,policy_version) REFERENCES policy(id,version)
);
CREATE INDEX room_hotel_active_idx ON room_type(hotel_id,active,id);
CREATE TABLE room_attribute (
 room_id uuid NOT NULL REFERENCES room_type,
 attribute text NOT NULL CHECK(attribute IN ('double_bed','single_bed','large_window','wood_material','minimalist_style','desk','wifi')),
 value boolean, provenance text NOT NULL CHECK(provenance IN ('CATALOG_VERIFIED','CURATED_VISUAL','UNKNOWN')),
 version integer NOT NULL CHECK(version>0), source_note text NOT NULL,
 PRIMARY KEY(room_id,attribute), CHECK((value IS NULL)=(provenance='UNKNOWN'))
);
CREATE TABLE room_image (
 id uuid PRIMARY KEY, room_id uuid NOT NULL REFERENCES room_type,
 version integer NOT NULL CHECK(version>0), object_key text NOT NULL,
 alt text NOT NULL, source_url text, license_note text NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE INDEX image_room_idx ON room_image(room_id,active);
CREATE TABLE inventory_day (
 room_id uuid NOT NULL REFERENCES room_type, date date NOT NULL,
 capacity integer NOT NULL CHECK(capacity>=0), held integer NOT NULL DEFAULT 0 CHECK(held>=0),
 confirmed integer NOT NULL DEFAULT 0 CHECK(confirmed>=0), version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(room_id,date), CHECK(held+confirmed<=capacity), CHECK(version>0)
);
CREATE TABLE rate_day (
 room_id uuid NOT NULL REFERENCES room_type, date date NOT NULL,
 base_vnd bigint NOT NULL CHECK(base_vnd>=0), tax_vnd bigint NOT NULL CHECK(tax_vnd>=0),
 fee_vnd bigint NOT NULL CHECK(fee_vnd>=0), version integer NOT NULL CHECK(version>0),
 PRIMARY KEY(room_id,date), CHECK(base_vnd+tax_vnd+fee_vnd<=9007199254740991)
);
CREATE TABLE search_context (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), criteria jsonb NOT NULL,
 scope jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 CHECK(jsonb_typeof(criteria)='object'), CHECK(jsonb_typeof(scope)='object')
);
CREATE INDEX context_owner_idx ON search_context(owner_id,updated_at DESC,id);
CREATE TABLE result_set (
 id uuid PRIMARY KEY, owner_id uuid REFERENCES app_user, context_id uuid REFERENCES search_context ON DELETE SET NULL,
 context_revision integer NOT NULL CHECK(context_revision>0), fingerprint text NOT NULL,
 criteria jsonb NOT NULL, room_ids jsonb NOT NULL, expires_at timestamptz NOT NULL,
 CHECK(jsonb_typeof(room_ids)='array')
);
CREATE TABLE stay (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 label text NOT NULL, revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 criteria jsonb NOT NULL, candidates_need_refresh boolean NOT NULL DEFAULT false,
 linked_booking_id uuid, updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
CREATE INDEX stay_owner_list_idx ON stay(owner_id,updated_at DESC,id) WHERE deleted_at IS NULL;
CREATE TABLE stay_candidate (
 stay_id uuid NOT NULL REFERENCES stay, room_id uuid NOT NULL REFERENCES room_type,
 position integer NOT NULL CHECK(position BETWEEN 1 AND 3), checked_at timestamptz,
 PRIMARY KEY(stay_id,room_id), UNIQUE(stay_id,position)
);
CREATE TABLE quote (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 context_id uuid REFERENCES search_context ON DELETE SET NULL, context_revision integer NOT NULL,
 stay_id uuid REFERENCES stay, stay_revision integer,
 room_id uuid NOT NULL REFERENCES room_type, room_version integer NOT NULL,
 check_in date NOT NULL, check_out date NOT NULL, guests integer NOT NULL CHECK(guests BETWEEN 1 AND 20),
 total_vnd bigint NOT NULL CHECK(total_vnd BETWEEN 0 AND 9007199254740991),
 policy_id uuid NOT NULL, policy_version integer NOT NULL, criteria_snapshot jsonb NOT NULL,
 policy_snapshot jsonb NOT NULL, issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 FOREIGN KEY(policy_id,policy_version) REFERENCES policy(id,version),
 CHECK(check_out>check_in), CHECK(expires_at>issued_at), CHECK((stay_id IS NULL)=(stay_revision IS NULL))
);
CREATE TABLE quote_night (
 quote_id uuid NOT NULL REFERENCES quote, date date NOT NULL,
 base_vnd bigint NOT NULL CHECK(base_vnd>=0), tax_vnd bigint NOT NULL CHECK(tax_vnd>=0),
 fee_vnd bigint NOT NULL CHECK(fee_vnd>=0), rate_version integer NOT NULL CHECK(rate_version>0),
 PRIMARY KEY(quote_id,date)
);
CREATE TABLE booking (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 quote_id uuid NOT NULL UNIQUE REFERENCES quote, stay_id uuid REFERENCES stay,
 room_id uuid NOT NULL REFERENCES room_type, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 status text NOT NULL CHECK(status IN ('PENDING','CONFIRMED','CANCELLED','REJECTED')),
 check_in date NOT NULL, check_out date NOT NULL, guests integer NOT NULL CHECK(guests>0),
 total_vnd bigint NOT NULL CHECK(total_vnd BETWEEN 0 AND 9007199254740991),
 criteria_snapshot jsonb NOT NULL, policy_snapshot jsonb NOT NULL, price_snapshot jsonb NOT NULL,
 pending_expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(check_out>check_in), CHECK((status='PENDING')=(pending_expires_at IS NOT NULL))
);
CREATE INDEX booking_owner_list_idx ON booking(owner_id,created_at DESC,id);
CREATE INDEX booking_pending_idx ON booking(pending_expires_at) WHERE status='PENDING';
CREATE UNIQUE INDEX booking_one_active_stay_idx ON booking(stay_id) WHERE status IN ('PENDING','CONFIRMED') AND stay_id IS NOT NULL;
ALTER TABLE stay ADD FOREIGN KEY(linked_booking_id) REFERENCES booking;
CREATE TABLE booking_night (
 booking_id uuid NOT NULL REFERENCES booking, room_id uuid NOT NULL,
 date date NOT NULL, quantity integer NOT NULL DEFAULT 1 CHECK(quantity=1),
 allocation text NOT NULL CHECK(allocation IN ('HELD','CONFIRMED','RELEASED')),
 PRIMARY KEY(booking_id,date), FOREIGN KEY(room_id,date) REFERENCES inventory_day(room_id,date)
);
CREATE TABLE request_key (
 owner_id uuid NOT NULL REFERENCES app_user, operation text NOT NULL, key text NOT NULL,
 request_hash text NOT NULL, state text NOT NULL CHECK(state IN ('PROCESSING','SUCCEEDED','FAILED')),
 response_json jsonb, resource_id uuid, lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,operation,key)
);
CREATE TABLE outbox (
 id uuid PRIMARY KEY, event_type text NOT NULL, aggregate_id uuid NOT NULL,
 aggregate_version integer NOT NULL, payload jsonb NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz, dispatched_at timestamptz, attempt_count integer NOT NULL DEFAULT 0,
 UNIQUE(event_type,aggregate_id,aggregate_version)
);
CREATE INDEX outbox_pending_idx ON outbox(occurred_at,id) WHERE dispatched_at IS NULL;
CREATE TABLE conversation_turn (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 context_id uuid NOT NULL REFERENCES search_context ON DELETE CASCADE, context_revision integer NOT NULL,
 request_hash text NOT NULL, state text NOT NULL CHECK(state IN ('PROCESSING','COMPLETED','FAILED','CANCELLED','STALE')),
 stage text NOT NULL, user_text text, validated_response jsonb, error_code text,
 model_id text, prompt_version text, schema_version text,
 lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE INDEX turns_context_idx ON conversation_turn(owner_id,context_id,created_at,id);
CREATE UNIQUE INDEX turns_one_active_context_idx ON conversation_turn(context_id) WHERE state='PROCESSING';
CREATE TABLE evidence (
 id uuid PRIMARY KEY, turn_id uuid NOT NULL REFERENCES conversation_turn ON DELETE CASCADE,
 kind text NOT NULL, resource_id uuid NOT NULL, resource_version integer,
 observed_at timestamptz NOT NULL, excerpt text NOT NULL
);
CREATE TABLE context_proposal (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 context_id uuid NOT NULL REFERENCES search_context ON DELETE CASCADE,
 base_revision integer NOT NULL, criteria jsonb NOT NULL, source text NOT NULL,
 expires_at timestamptz NOT NULL, applied_revision integer
);
CREATE TABLE media_request (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 context_id uuid NOT NULL REFERENCES search_context ON DELETE CASCADE, context_revision integer NOT NULL,
 purpose text NOT NULL CHECK(purpose IN ('FIND_SIMILAR_ROOM','ROOM_IMAGE_QA','TRANSCRIBE')),
 request_hash text NOT NULL, state text NOT NULL, process_instance_id text,
 room_id uuid REFERENCES room_type, image_id uuid REFERENCES room_image, image_version integer,
 validated_result jsonb, media_deleted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
-- No raw bytes, base64, local pathname, arbitrary URL or audio in DB/outbox.
CREATE TABLE policy_chunk (
 id uuid PRIMARY KEY, hotel_id uuid REFERENCES hotel, version integer NOT NULL,
 body text NOT NULL, source_label text NOT NULL, active boolean NOT NULL DEFAULT true,
 search_vector tsvector GENERATED ALWAYS AS (to_tsvector('simple',body)) STORED
);
CREATE INDEX policy_chunk_search_idx ON policy_chunk USING gin(search_vector);
CREATE TABLE forecast_snapshot (
 id uuid PRIMARY KEY, location_id uuid NOT NULL REFERENCES location,
 source text NOT NULL CHECK(source IN ('OPEN_METEO','FIXTURE')),
 fetched_at timestamptz NOT NULL, source_time timestamptz, timezone text NOT NULL,
 days jsonb NOT NULL, expires_at timestamptz NOT NULL
);
CREATE INDEX forecast_location_idx ON forecast_snapshot(location_id,fetched_at DESC);
CREATE TABLE weather_watch (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 lineage_id uuid NOT NULL, target_type text NOT NULL CHECK(target_type IN ('STAY','BOOKING')),
 stay_id uuid REFERENCES stay, booking_id uuid REFERENCES booking, target_revision integer NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), opt_in boolean NOT NULL,
 state text NOT NULL CHECK(state IN ('OFF','WAITING_WINDOW','ACTIVE','STOPPED')),
 rule_version text NOT NULL, last_evaluated_at timestamptz, last_evaluation text NOT NULL,
 UNIQUE(owner_id,lineage_id),
 CHECK((target_type='STAY' AND stay_id IS NOT NULL AND booking_id IS NULL) OR
       (target_type='BOOKING' AND booking_id IS NOT NULL)),
 CHECK(opt_in OR state IN ('OFF','STOPPED'))
);
CREATE UNIQUE INDEX watch_stay_idx ON weather_watch(stay_id) WHERE stay_id IS NOT NULL;
CREATE UNIQUE INDEX watch_booking_idx ON weather_watch(booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX watch_active_idx ON weather_watch(state,last_evaluated_at) WHERE opt_in;
CREATE TABLE notification (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 watch_id uuid NOT NULL REFERENCES weather_watch, watch_revision integer NOT NULL, target_revision integer NOT NULL,
 target_type text NOT NULL, target_id uuid NOT NULL, forecast_id uuid NOT NULL REFERENCES forecast_snapshot,
 fingerprint text NOT NULL UNIQUE, affected_dates jsonb NOT NULL,
 title text NOT NULL, body text NOT NULL, actions jsonb NOT NULL,
 suppressed_at timestamptz, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inbox_owner_idx ON notification(owner_id,created_at DESC,id);
CREATE TABLE device_binding (
 installation_id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES app_user,
 binding_version integer NOT NULL CHECK(binding_version>0), expo_push_token text NOT NULL UNIQUE,
 detach_token_hash text NOT NULL, platform text NOT NULL CHECK(platform IN ('IOS','ANDROID')),
 permission text NOT NULL, app_build text NOT NULL, project_id uuid NOT NULL,
 active boolean NOT NULL DEFAULT true, lease_expires_at timestamptz NOT NULL
);
CREATE INDEX device_owner_idx ON device_binding(owner_id) WHERE active;
CREATE TABLE delivery_attempt (
 id uuid PRIMARY KEY, event_id uuid NOT NULL REFERENCES notification,
 installation_id uuid NOT NULL REFERENCES device_binding, binding_version integer NOT NULL,
 state text NOT NULL CHECK(state IN ('READY','SENDING','ACCEPTED','DELIVERED_TO_PROVIDER','FAILED','UNKNOWN','SUPPRESSED')),
 ticket_id text, error_code text, attempt_count integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event_id,installation_id,binding_version)
);
CREATE TABLE budget_bucket (
 scope text NOT NULL, period_start date NOT NULL, limit_micro_usd bigint NOT NULL CHECK(limit_micro_usd>=0),
 reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK(reserved_micro_usd>=0),
 spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK(spent_micro_usd>=0), PRIMARY KEY(scope,period_start)
);
CREATE TABLE usage_ledger (
 id uuid PRIMARY KEY, owner_id uuid REFERENCES app_user, workflow_id uuid NOT NULL, call_number integer NOT NULL,
 model_id text NOT NULL, pricing_version text NOT NULL,
 state text NOT NULL CHECK(state IN ('RESERVED','SETTLED','UNKNOWN','RELEASED')),
 reserved_micro_usd bigint NOT NULL CHECK(reserved_micro_usd>=0), actual_micro_usd bigint,
 input_tokens integer, output_tokens integer, audio_ms integer, provider_request_id text,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(workflow_id,call_number)
);
CREATE TABLE admission_lease (
 scope text NOT NULL, key text NOT NULL, active_until timestamptz NOT NULL,
 count integer NOT NULL CHECK(count>=0), PRIMARY KEY(scope,key)
);
COMMIT;
