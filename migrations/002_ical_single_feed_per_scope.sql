-- Migration 002: Ein automatischer, dauerhaft abrufbarer iCal-Feed pro Instanz (User / Space)
-- Streng vorwärtskompatibel (Expand-and-Contract gemäß SDK v3.0 §5.3).

ALTER TABLE plugin_calendar.ical_feeds
  ADD COLUMN IF NOT EXISTS feed_token TEXT,
  ADD COLUMN IF NOT EXISTS member_space_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_calendar_ical_feeds_token
  ON plugin_calendar.ical_feeds (feed_token)
  WHERE active = TRUE;
