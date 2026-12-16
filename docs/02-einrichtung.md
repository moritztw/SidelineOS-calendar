# 02 — Einrichtung & Datenbankschema

## Voraussetzungen

- `SidelineOS-core` >= `0.3.0`
- `@sidelineos/plugin-sdk` `3.0`
- PostgreSQL 15+ mit aktiviertem Plugin-Schema-Recht (`db:plugin-schema`)

## Plugin-Paket & Manifest (`plugin.json`)

Beim Build (`npm run build`) werden alle für das `.tar.gz`-Release erforderlichen Artefakte erzeugt:

```text
SidelineOS-calendar/
├── LICENSE                 # GNU AGPLv3
├── plugin.json             # Pflicht-Manifest im Paket-Root (sdkVersion: "3.0")
├── package.json
├── dist/
│   ├── client.js           # Frontend-ESM-Bundle (definierePlugin, React external)
│   ├── client.css          # Kompiliertes Stylesheet
│   └── server.mjs          # Backend-ESM-Bundle (definiereBackendPlugin)
└── migrations/
    └── 001_init_plugin_calendar.sql
```

- **ID**: `calendar`
- **Katalog-Kategorie**: `organisation`
- **Navigation**: `surface: 'app'`, `scopes: ['user', 'space']`, `section: 'organisation'`, `order: 10`
- **Berechtigungen**: `db:plugin-schema`, `notifications:send`, `share:public-links`, `grants:manage`, `metrics:emit`, `ui:home-widget`
- **Widgets**: `upcoming-events` („Nächste Termine“, `scopes: ['user', 'space']`, `size: 'md'`, `order: 10`)
- **Entity-Routen**: `[{ entityType: 'event', routeTemplate: 'event/:id' }]`

## Datenbankschema (`plugin_calendar`)

Die Migration `001_init_plugin_calendar` (sowohl als SQL-Datei in `migrations/` als auch eingebettet in `dist/server.mjs`) legt zwei isolierte Tabellen ohne Cross-Schema-JOINs auf `core.*` an:

- **`plugin_calendar.events`**: Einzel- und Serientermine (`owner_scope_type`, `owner_scope_id`, `starts_at`, `ends_at`, `all_day`, `timezone`, `rrule`, `recurrence_parent_id`, `status`) mit Scope-Zeit-Index (`idx_calendar_events_scope_time`) und deutschem GIN-Volltextindex (`idx_calendar_events_search_text`).
- **`plugin_calendar.ical_feeds`**: Widerrufbare Lese-Abonnements (`token_hash` UNIQUE als SHA-256, niemals Klartext-Tokens).
