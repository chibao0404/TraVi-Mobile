-- The last moment the guest opened the notice list. Newer notices count as unread.
ALTER TABLE app_user ADD COLUMN notices_seen_at timestamptz;
