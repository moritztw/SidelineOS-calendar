-- SidelineOS-calendar Migration 001: Initiales Plugin-Schema `plugin_calendar`
-- Kompatibel mit SidelineOS Core v0.3.0 (`db:plugin-schema`)
-- Keine Cross-Schema-Foreign-Keys auf `core.*` oder fremde Plugin-Schemas.

CREATE SCHEMA IF NOT EXISTS plugin_calendar;

CREATE TABLE IF NOT EXISTS plugin_calendar.events (
  id TEXT PRIMARY KEY,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
  rrule TEXT, -- RFC 5545 Recurrence Rule (optional)
  recurrence_parent_id TEXT REFERENCES plugin_calendar.events(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'SCHEDULED'
    CHECK (status IN ('SCHEDULED', 'CANCELLED', 'TENTATIVE')),
  accent_color TEXT,
  created_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at >= starts_at)
);

-- Primärer Index für mandantensichere Scope- & Zeitbereichsabfragen (/me/calendar & /spaces/:spaceId/calendar)
CREATE INDEX IF NOT EXISTS idx_calendar_events_scope_time
  ON plugin_calendar.events (owner_scope_type, owner_scope_id, starts_at);

-- Zusätzlicher Such-Index für performante `searchEntities`-Abfragen (< 800 ms Core-Timeout)
CREATE INDEX IF NOT EXISTS idx_calendar_events_search_text
  ON plugin_calendar.events USING GIN (
    to_tsvector('german', coalesce(title, '') || ' ' || coalesce(location, '') || ' ' || coalesce(description, ''))
  );

-- Widerrufbare iCal-Abo-Feeds (Token wird ausschließlich als SHA-256 Hash gespeichert)
CREATE TABLE IF NOT EXISTS plugin_calendar.ical_feeds (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Kalender-Abo',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calendar_ical_feeds_scope
  ON plugin_calendar.ical_feeds (owner_scope_type, owner_scope_id, active);
