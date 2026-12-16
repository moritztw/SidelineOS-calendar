# 02 — Setup, Manifest & Datenbankschema

## Voraussetzungen

- `SidelineOS-core` >= `0.3.0`
- `@sidelineos/plugin-sdk` `3.0`
- PostgreSQL 15+ mit aktiviertem Plugin-Schema-Recht (`db:plugin-schema`)

## Plugin-Manifest (`plugin.json` / `src/plugin/manifest.ts`)

Die Root-Datei `/plugin.json` dient als Single Source of Truth für den SidelineOS-Core-Installer (`[manifest-validate]`) und wird typisiert über `src/plugin/manifest.ts` re-exportiert:

- **ID**: `calendar`
- **Katalog-Kategorie**: `organisation`
- **Navigation**: `surface: 'app'`, `scopes: ['user', 'space']`, `section: 'organisation'`, `order: 10`
- **Sidebar-Items**: `Übersicht` (`''`), `Monat` (`'month'`), `iCal-Feeds` (`'feeds'`)
- **Berechtigungen**: `db:plugin-schema`, `notifications:send`, `share:public-links`, `grants:manage`, `metrics:emit`, `ui:home-widget`
- **Widgets**: `upcoming-events` („Nächste Termine“, `scopes: ['user', 'space']`, `size: 'md'`, `order: 10`)
- **Entity-Routen**: `[{ entityType: 'event', routeTemplate: 'event/:id' }]`

## Datenbankschema (`migrations/001_init_plugin_calendar.sql`)

Das Plugin verwaltet seine Daten vollständig isoliert im eigenen PostgreSQL-Schema `plugin_calendar`:

- **`plugin_calendar.events`**: Speichert alle Einzel- und Serientermine (`owner_scope_type`, `owner_scope_id`, `starts_at`, `ends_at`, `all_day`, `timezone`, `rrule`, `recurrence_parent_id`, `status`).
- **`plugin_calendar.ical_feeds`**: Speichert widerrufbare Lese-Abonnements (`token_hash` UNIQUE als SHA-256, niemals Klartext-Tokens).

### Indizes

1. `idx_calendar_events_scope_time` auf `(owner_scope_type, owner_scope_id, starts_at)` für schnelle Scope- und Aggregationsabfragen.
2. `idx_calendar_events_search_text` als GIN-Index (`to_tsvector('german', ...)`) für `searchEntities` innerhalb des 800 ms Core-Timeouts.
3. `idx_calendar_ical_feeds_scope` auf `(owner_scope_type, owner_scope_id, active)`.

### Mandantensichere Aggregations-Abfrage (`/me/calendar`)

Ohne Cross-Schema-JOIN auf `core.*` aggregiert `CalendarRepository.listUserAggregatedEvents` alle berechtigten Termine über die vom Core bereitgestellte Liste `ctx.memberSpaces`:

```sql
SELECT *
FROM plugin_calendar.events
WHERE (
  (owner_scope_type = 'user' AND owner_scope_id = $1)
  OR (owner_scope_type = 'space' AND owner_scope_id = ANY($2::text[]))
  OR id = ANY($3::text[])
)
ORDER BY starts_at ASC;
```
