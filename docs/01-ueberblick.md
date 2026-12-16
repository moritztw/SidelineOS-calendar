# 01 — Überblick

## Zweck & Verantwortungstrennung

`SidelineOS-calendar` bildet die gesamte Kalender-, Termin- und iCal-Domäne innerhalb von **SidelineOS Core v0.3.0** (`@sidelineos/plugin-sdk` v3.0) ab. Der Core bleibt dabei vollständig termin- und sportartagnostisch.

| Schicht | Verantwortung |
|---|---|
| `SidelineOS-core` v0.3.0 | Unified Space Model (`core.spaces`), `ctx.memberSpaces`, generische `ui:entity-slot`-Auflösung mit ErrorBoundary pro Slot, globale Suche (`⌘K`), `sideline://`-URI-Routing, Start-Hub-Widgets (`ui:home-widget`). |
| `SidelineOS-calendar` | Eigenes DB-Schema `plugin_calendar`, mandantensichere CRUD- & Aggregations-Logik (`dist/server.mjs`), RFC 5545 RRULE-Expansion, `.ics`-Export & gehashte Abo-Feeds, Event-Detail-Hostseite (`dist/client.js` & `dist/client.css`), Benachrichtigungen und Metriken. |
| Angedockte Fach-Plugins | `attendance`, `timetable`, `video`, `tendency`, `stats` docken lose über `entityUri = 'sideline://calendar/event/<id>'` an die Event-Detailseite an — ohne Code- oder DB-Abhängigkeit auf `calendar`. |

## Unterstützte Scopes

1. **`user`-Scope (`/api/v3/plugins/calendar/me/*`)**: Aggregiert persönliche Termine (`owner_scope_type = 'user'`) und alle Termine der Spaces aus `ctx.memberSpaces` inklusive Space-Farbcodierung und Filter-Checkboxen.
2. **`space`-Scope (`/api/v3/plugins/calendar/spaces/:spaceId/*`)**: Zeigt alle Termine des jeweiligen Spaces sowie optional über `ctx.grants` (`core.resource_grants`) lesend freigegebene Termine anderer Spaces.
