-- Migration 003: Persistente Materialisierung von Serienterminen
-- Jeder Einzeltermin einer Serie erhält eine eigene ID, eigene Zeiten,
-- eigenen Status sowie eigene Entity-Links und Attendance-Fristen.

ALTER TABLE plugin_calendar.events
  ADD COLUMN IF NOT EXISTS series_materialized BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_calendar_events_recurrence_parent
  ON plugin_calendar.events (recurrence_parent_id)
  WHERE recurrence_parent_id IS NOT NULL;
