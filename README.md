# SidelineOS-calendar

Offizielles Fach-Plugin **Kalender** für **SidelineOS Core v0.3.0** (`@sidelineos/plugin-sdk` v3.0).  
Implementiert vollständig den Architektur- & Schnittstellenvertrag aus [`docs/handshakes/calendar-entity-slots-handshake.md`](docs/handshakes/calendar-entity-slots-handshake.md).

## Kernfunktionen

- **Manifest-Vertrag (`plugin.json` & `src/plugin/manifest.ts`)**: `id: 'calendar'`, `sdkVersion: '3.0'`, `minCoreVersion: '0.3.0'`, `catalogCategory: 'organisation'`, `scopes: ['user', 'space']`, `entityRoutes: [{ entityType: 'event', routeTemplate: 'event/:id' }]` und Home-Widget `upcoming-events`.
- **Eigenes DB-Schema (`migrations/001_init_plugin_calendar.sql`)**: `plugin_calendar.events` (inkl. RFC 5545 `rrule`, `timezone`, `status`, Scope- & Volltext-Indizes) sowie `plugin_calendar.ical_feeds` mit SHA-256 gehashten Feed-Tokens. Keine Cross-Schema-JOINs gegen `core.*`.
- **Aggregierter „Mein Kalender“ (`/me/calendar`)**: Kombiniert persönliche Termine (`user`-Scope), alle aktiven Spaces aus `ctx.memberSpaces` (mit Farbcodierung & Filter-Checkboxen) sowie über `ctx.grants` freigegebene Termine in einer einzigen mandantensicheren SQL-Abfrage.
- **Space-Kalender (`/spaces/:spaceId/calendar`)**: Übersichts-/Agenda-, Wochen- und Monatsansicht, Termin-CRUD für `SPACE_ADMIN` und `STAFF`, RFC 5545 `.ics`-Export & widerrufbare Abo-Feeds.
- **Event-Detail-Hostseite (`/spaces/:spaceId/calendar/event/:id`)**: Bettet `ctx.renderEntitySlots({ entityType: 'event', entityUri: 'sideline://calendar/event/<id>', entityMeta })` ein, damit `attendance`, `timetable`, `video`, `tendency` und `stats` lose gekoppelt andocken.
- **Globale Core-Suche (`searchEntities`)**: Indexierte Suche (max. 10 Treffer, `< 800 ms` Budget) inklusive `ctx.metrics.increment(...)` und direkter `sideline://calendar/event/<id>` URI-Auflösung.
- **Rollen- & Lifecycle-Schutz**: Strikte Durchsetzung der Rollenmatrix (`SPACE_ADMIN`, `STAFF`, `MEMBER`, `GUEST`) sowie `409 Conflict` (`ARCHIVED`) und `423 Locked` (`LOCKED`).

## Lokale Entwicklung & Vorschau

```bash
npm install
npm run dev
```

Die lokale Vorschau startet eine vollständige Core-v0.3.0-Testumgebung mit umschaltbaren Scopes (`/me/calendar` vs. Spaces), Rollen- & Lifecycle-Simulator, aktiver Entity-Slot-Steuerung und `⌘K`-Suche.

### Typprüfung & Build

```bash
npm run lint
npm run build
```

## Dokumentation (4-Sektionen-Docs-as-Code-Standard)

1. [01 — Übersicht & Architektur](docs/01-overview.md)
2. [02 — Setup, Manifest & Datenbankschema](docs/02-setup-and-database.md)
3. [03 — API, Entity-Slots & Rollenmatrix](docs/03-api-and-entity-slots.md)
4. [04 — Betrieb, Metriken & Sicherheit](docs/04-operations-and-security.md)
