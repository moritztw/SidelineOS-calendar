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
│   └── 001_init_plugin_calendar.sql
├── scripts/
│   └── build-plugin.mjs
└── src/
    ├── client.tsx                 # Frontend-Entrypoint (definierePlugin)
    ├── client.css                 # Plugin-lokale Layout-Klassen ohne globale Resets
    ├── server.ts                  # Backend-Entrypoint (definiereBackendPlugin)
    └── plugin/                    # Domain, Repository, RRULE, iCal & UI-Komponenten
```

## Build-Vertrag (SDK v3.0)

`npm run build` erzeugt sowohl die offiziellen SidelineOS-Plugin-Bundles als auch die lokale Vorschau:

1. **`dist/client.js` (ESM):** Externalisiert zwingend alle **6 Core-ImportMap-Pakete** (`react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `lucide-react`, `@sidelineos/plugin-sdk`). Es wird kein React und kein `lucide-react` mitgebündelt.
2. **`dist/client.css`:** Enthält ausschließlich mit `.sl-p-calendar-*` gepräfixte Spezial-Layoutklassen. **Kein** `@import "tailwindcss";` und keinerlei globale Element-Resets, damit die Core-Navigation und Theme Engine 2.0 unberührt bleiben.
3. **`dist/server.js` (ESM):** Gebündelt für Node 22 (`"type": "module"`), exportiert `backendPlugin` und `default` via `definiereBackendPlugin`.

## API-Routen & Entity-Slots

- **Authentifizierte Routen** unter `/api/v3/plugins/calendar/*`:
  - `GET /events`, `POST /events`
  - `GET /events/:id`, `PATCH /events/:id`, `DELETE /events/:id`, `POST /events/:id/cancel`
  - `GET /events/:id/export.ics`, `GET /export.ics`
  - `POST /events/:id/grants`, `DELETE /events/:id/grants`
  - `GET /feeds`, `POST /feeds`, `POST /feeds/:feedId/revoke`, `DELETE /feeds/:feedId`
- **Öffentliche Route** unter `/api/v3/public/plugins/calendar/ical/:token.ics` (rein lesend).
- **Entity-URI:** `sideline://calendar/event/:id`
- **Entity-Slots in der Detailansicht:**
  - `calendar.event.detail.header`
  - `calendar.event.detail.sidebar`
  - `calendar.event.detail.tab`
  - `calendar.event.card.badges`

## Lokale Entwicklung & Prüfung

```bash
npm install
npm run lint
npm run build
```

Die Post-Build-Prüfung in `scripts/build-plugin.mjs` verifiziert automatisch die externen Importe in `dist/client.js`, die CSS-Isolation in `dist/client.css` sowie das Vorhandensein von `dist/server.js`, `plugin.json` und `LICENSE`.
