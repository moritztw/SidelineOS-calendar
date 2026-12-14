# 01 — Übersicht & Architektur

## Zweck & Verantwortungstrennung

`SidelineOS-calendar` bildet die gesamte Kalender-, Termin- und iCal-Domäne innerhalb von SidelineOS ab. Der Core (`SidelineOS-core` v0.3.0) bleibt dabei vollständig termin- und sportartagnostisch.

| Schicht | Verantwortung |
|---|---|
| `SidelineOS-core` v0.3.0 | Unified Space Context (`ctx.memberSpaces`), generische `ui:entity-slot`-Auflösung mit ErrorBoundary pro Slot, globale Suche (`⌘K`), `sideline://`-URI-Routing, Start-Hub-Widgets (`ui:home-widget`). |
| `SidelineOS-calendar` | Eigenes DB-Schema `plugin_calendar`, mandantensichere CRUD- & Aggregations-Logik, RFC 5545 RRULE-Expansion, `.ics`-Export & Abo-Feeds, Event-Detail-Hostseite, Benachrichtigungen und Metriken. |
| Angedockte Fach-Plugins | `attendance`, `timetable`, `video`, `tendency`, `stats` docken lose über `entityUri = 'sideline://calendar/event/<id>'` an die Event-Detailseite an — ohne Code- oder DB-Abhängigkeit auf `calendar`. |

## Unterstützte Scopes

1. **`user`-Scope (`/me/calendar`)**: Aggregiert persönliche Termine (`owner_scope_type = 'user'`) und alle Termine der Spaces aus `ctx.memberSpaces` inklusive Space-Farbcodierung und Filter-Checkboxen.
2. **`space`-Scope (`/spaces/:spaceId/calendar`)**: Zeigt alle Termine des jeweiligen Spaces sowie optional über `ctx.grants` lesend freigegebene Termine anderer Spaces (z. B. Gesamtvereins-Spielplan).

## Modulstruktur

```text
src/plugin/
├── index.ts                 # Offizieller Plugin-Export
├── manifest.ts              # PluginManifest (SDK v3.0)
├── sdk-types.ts             # Typverträge für @sidelineos/plugin-sdk v3.0
├── backend/
│   ├── handlers.ts          # Service-Layer, searchEntities, Metrics, Notifications
│   ├── repository.ts        # Parametrisierte PostgreSQL-Queries (plugin_calendar)
│   ├── permissions.ts       # Rollenmatrix & 409/423-Lifecycle-Guards
│   ├── rrule.ts             # RFC 5545 RRULE Parser & Expander
│   └── ical.ts              # RFC 5545 .ics Serializer & SHA-256 Token-Hashing
└── ui/
    ├── AgendaView.tsx       # Übersicht & /me/calendar Space-Filter
    ├── MonthWeekView.tsx    # Monats- und Wochenraster
    ├── EventDetailView.tsx  # Event-Detail-Hostseite mit renderEntitySlots(...)
    ├── FeedsView.tsx        # Widerrufbare iCal-Abo-Feeds & .ics Download
    ├── UpcomingEventsWidget.tsx # Start-Hub Widget `upcoming-events`
    └── EventFormModal.tsx   # Termin-Erstellung & Bearbeitung inkl. RRULE
```
