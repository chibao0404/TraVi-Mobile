-- Weather notices for a guest or a booking. They are written from stored forecasts and need no saved watch.
ALTER TABLE notification ADD COLUMN kind text NOT NULL DEFAULT 'WATCH' CHECK(kind IN ('WATCH','DAILY','WEATHER','SEVERE'));
-- A daily notice is prepared ahead and follows newer forecasts until this moment.
ALTER TABLE notification ADD COLUMN deliver_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE notification ALTER COLUMN watch_id DROP NOT NULL, ALTER COLUMN watch_revision DROP NOT NULL, ALTER COLUMN target_revision DROP NOT NULL;
ALTER TABLE notification ADD CONSTRAINT notification_watch_check
  CHECK(kind<>'WATCH' OR (watch_id IS NOT NULL AND watch_revision IS NOT NULL AND target_revision IS NOT NULL));
CREATE INDEX notification_deliver_idx ON notification(owner_id,deliver_at DESC) WHERE kind<>'WATCH';
