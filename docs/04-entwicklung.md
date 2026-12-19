---
title: "Entwicklung – SidelineOS Kalender"
description: "Architektur, Build-Pipeline (6 Core-Externals, CSS-Isolation), Datenbank-Migrationen, API-Routen und Entity-Slots für Entwickler."
section: entwicklung
order: 40
pluginId: "calendar"
category: "organisation"
audience:
  - developer
---

# Entwicklung – SidelineOS Kalender

## Repository- & Paketstruktur

```text
SidelineOS-calendar/
├── LICENSE                        # GNU AGPLv3
├── plugin.json                    # Single Source of Truth (SDK v3.0)
├── dist/
│   ├── client.js                  # ESM-Bundle (6 Core-Externals)
│   ├── client.css                 # Isolierte .sl-p-calendar-* Klassen
│   └── server.js                  # Backend-ESM-Bundle (backendPlugin & default)
├── migrations/
│   ├── 001_init_plugin_calendar.sql
│   ├── 002_ical_single_feed_per_scope.sql
│   └── 003_series_materialized_flag.sql
├── scripts/
│   └── build-plugin.mjs
└── src/
    ├── client.tsx                 # Frontend-Entrypoint (HauptAnsicht & EntityEmbed)
    ├── client.css                 # Plugin-lokale Layout-Klassen ohne globale Resets
    ├── server.ts                  # Backend-Entrypoint (CRUD, iCal, listPickableEntities, resolveEntities)
    └── plugin/                    # Domain, Repository, RRULE, iCal & UI-Komponenten
```

## Build-Vertrag (SDK v3.0)

`npm run build` erzeugt sowohl die offiziellen SidelineOS-Plugin-Bundles als auch die lokale Vorschau:

1. **`dist/client.js` (ESM):** Externalisiert zwingend alle **6 Core-ImportMap-Pakete** (`react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `lucide-react`, `@sidelineos/plugin-sdk`). Es wird kein React und kein `lucide-react` mitgebündelt.
2. **`dist/client.css`:** Enthält ausschließlich mit `.sl-p-calendar-*` gepräfixte Spezial-Layoutklassen. **Kein** `@import "tailwindcss";` und keinerlei globale Element-Resets, damit die Core-Navigation und Theme Engine 2.0 unberührt bleiben.
3. **`dist/server.js` (ESM):** Gebündelt für Node 22 (`"type": "module"`), exportiert `backendPlugin` und `default` via `definiereBackendPlugin`.

## API-Routen, Entity-System & Kontext-Slots

- **Authentifizierte Routen** unter `/api/v3/plugins/calendar/*`:
  - `GET /events`, `POST /events` (materialisiert Serien automatisch in eigenständige Einzeltermine mit eigener ID & URI)
  - `GET /events/:id`, `PATCH /events/:id` (`applyToSeries: "single" | "future" | "all"`), `DELETE /events/:id?scope=single|future|all`, `POST /events/:id/cancel` (`applyToSeries`)
  - `GET /events/:id/export.ics`, `GET /export.ics`
  - `POST /events/:id/grants`, `DELETE /events/:id/grants`
  - `GET /feed`, `POST /feed/rotate` (ein persistenter iCal-Abo-Link pro Instanz)
- **Öffentliche Route** unter `/api/v3/public/plugins/calendar/ical/:token.ics` (rein lesend, `GET`/`HEAD`).
- **Säule 1 – Entity-, Preset- & Embed-System (`manifest.entities[]`, `ui:entity-embed`):**
  - **Item `event`** (`sideline://calendar/event/:id`): `modes: ["chip", "card", "embed"]`, `pickerEnabled: true`, `pinnableToHome: true`, `quickCreate: { label: "Neuen Termin erstellen", routeSegment: "new" }`.
  - **Preset `upcoming-events`** (`sideline://calendar/preset/upcoming-events`): `modes: ["card", "embed"]`, `defaultPinned: true`, `defaultSpan: "half"`, `allowedSubjectModes: ["space", "viewer", "pin_creator", "member"]`, `defaultSubjectMode: "space"`.
  - **Backend-Hooks:** `listPickableEntities(params, ctx)` und `resolveEntities(params, ctx)` mit strikter `ctx.user`-Leserechtsprüfung (kein Metadaten-Leak bei `FORBIDDEN`) und Mobile-tauglichen `summaryFields`.
  - **Frontend:** `EntityEmbed` (`src/plugin/ui/CalendarEntityEmbed.tsx`) sowie `ctx.renderEntityAttachments({ sourceUri, spaceId, title: 'Anhänge', addButtonLabel: 'Anhang hinzufügen', allowedKinds: ['item'], editable })` in der Termin-Detailansicht.
- **Säule 2 – Kontext-Slots (`ctx.renderEntitySlots`, `entityType: "event"`):**
  - `region: "header-action"` (Aktionsleiste im Termin-Header)
  - `region: "badge"` (Agenda-Zeilen & Termin-Meta-Zeile, z. B. Anwesenheits-Badge)
  - `region: "sidebar"` (Kontext-Seitenleiste im Detail, z. B. Zu-/Absage)
  - `region: "panel"` (zusätzliche Detail-Karten)
  - `region: "tab"` (Core-Tab-Leiste unterhalb der Termindetails)

## Lokale Entwicklung & Prüfung

```bash
npm install
npm run lint
npm run build
```

Die Post-Build-Prüfung in `scripts/build-plugin.mjs` verifiziert automatisch die externen Importe in `dist/client.js`, die CSS-Isolation in `dist/client.css` sowie das Vorhandensein von `dist/server.js`, `plugin.json` und `LICENSE`.
