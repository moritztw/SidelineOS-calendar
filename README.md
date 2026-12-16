# SidelineOS-calendar

Offizielles Fach-Plugin **Kalender** für **SidelineOS Core v0.3.0** (`@sidelineos/plugin-sdk` v3.0, Lizenz: GNU AGPLv3).  
Implementiert vollständig den Architektur- & Schnittstellenvertrag aus [`docs/handshakes/calendar-entity-slots-handshake.md`](docs/handshakes/calendar-entity-slots-handshake.md).

## Kernfunktionen

- **Manifest-Vertrag (`plugin.json` & `src/plugin/manifest.ts`)**: `id: 'calendar'`, `sdkVersion: '3.0'`, `minCoreVersion: '0.3.0'`, `catalogCategory: 'organisation'`, `navigation.section: 'organisation'`, `scopes: ['user', 'space']`, `entityRoutes: [{ entityType: 'event', routeTemplate: 'event/:id' }]` und Home-Widget `upcoming-events`.
- **Release-Artefakte (`npm run build`)**: Erzeugt deterministisch `dist/client.js` (ESM, `react`/`react-dom` external), `dist/client.css` und `dist/server.mjs` (Node-ESM mit eingebetteten SQL-Migrationen, `handleRequest`, `handlePublicRequest` und `searchEntities`) sowie die lokale Vorschau.
- **Eigenes DB-Schema (`migrations/001_init_plugin_calendar.sql`)**: `plugin_calendar.events` (inkl. RFC 5545 `rrule`, `timezone`, `status`, Scope- & Volltext-Indizes) sowie `plugin_calendar.ical_feeds` mit SHA-256 gehashten Feed-Tokens. Keine Cross-Schema-JOINs gegen `core.*`.
- **Aggregierter „Mein Kalender“ (`/api/v3/plugins/calendar/me/*`)**: Kombiniert persönliche Termine (`user`-Scope), alle aktiven Spaces aus `ctx.memberSpaces` (mit Farbcodierung & Filter-Checkboxen) sowie über `ctx.grants` freigegebene Termine in einer einzigen mandantensicheren SQL-Abfrage.
- **Space-Kalender (`/api/v3/plugins/calendar/spaces/:spaceId/*`)**: Übersichts-/Agenda-, Wochen- und Monatsansicht, Termin-CRUD für `SPACE_ADMIN` und `STAFF`, RFC 5545 `.ics`-Export & widerrufbare Abo-Feeds (`/api/v3/public/plugins/calendar/ical/:token.ics`).
- **Event-Detail-Hostseite**: Bettet `ctx.renderEntitySlots({ entityType: 'event', entityUri: 'sideline://calendar/event/<id>', entityMeta })` ein, damit `attendance`, `timetable`, `video`, `tendency` und `stats` lose gekoppelt andocken.
- **Globale Core-Suche (`searchEntities`)**: Indexierte Suche (max. 10 Treffer, `< 800 ms` Budget) mit direkter `sideline://calendar/event/<id>` URI-Auflösung.

## Lokale Entwicklung & Build

```bash
npm install
npm run dev      # Interaktive Core-v0.3.0-Vorschau
npm run lint     # TypeScript-Prüfung (tsc --noEmit)
npm run build    # Baut dist/client.js, dist/client.css, dist/server.mjs & Vorschau
```

## Dokumentation (4-Sektionen-Docs-as-Code-Standard)

1. [01 — Überblick](docs/01-ueberblick.md)
2. [02 — Einrichtung & Datenbankschema](docs/02-einrichtung.md)
3. [03 — Architektur, API & Entity-Slots](docs/03-architektur-und-api.md)
4. [04 — Entwicklung, Metriken & Sicherheit](docs/04-entwicklung.md)
