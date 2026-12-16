# 04 — Entwicklung, Metriken & Sicherheit

## Lokale Entwicklung & Build

```bash
npm install
npm run dev          # Lokale Vorschau inkl. Core-v0.3.0-Simulator
npm run lint         # TypeScript-Typprüfung (tsc --noEmit)
npm run build        # Baut Vorschau + dist/client.js, dist/client.css, dist/server.mjs
```

### Build-Artefakte für den SidelineOS-Core-Installer
- **`dist/client.js`**: ESM-Frontend-Bundle (`src/client.tsx`, `definierePlugin`), `react` / `react-dom` / `react/jsx-runtime` als External, UI-Icons (`lucide-react`) gebündelt.
- **`dist/client.css`**: Kompiliertes Plugin-Stylesheet (`src/client.css`).
- **`dist/server.mjs`**: Selbstständiges Node-22-ESM-Backend-Bundle (`src/server.ts`, `definiereBackendPlugin` mit `migrations`, `handleRequest`, `handlePublicRequest`, `searchEntities`).

## Metriken (`ctx.metrics.increment`)

DSGVO-konforme, rein zählerbasierte Fachmetriken ohne Personenbezug:
- `calendar.event.created`, `calendar.event.updated`, `calendar.event.cancelled`, `calendar.event.deleted`
- `calendar.ical.exported`, `calendar.feed.created`, `calendar.feed.revoked`, `calendar.feed.polled`
- `calendar.search.executed`

## Sicherheit & Datenschutz

1. **Parametrisierte SQL-Abfragen**: Strikte Positions-Parameter (`$1`, `$2`, …) in `CalendarRepository`, keinerlei Cross-Schema-JOINs auf `core.*`.
2. **Gehashte iCal-Feed-Tokens**: Rohe Tokens werden nur einmal bei Erstellung zurückgegeben; `plugin_calendar.ical_feeds.token_hash` speichert ausschließlich den SHA-256-Hash.
3. **Read-Only & Lifecycle-Durchsetzung**: `ctx.isReadOnly` deaktiviert Schreibaktionen im UI; das Backend weist Mutationen auf `ARCHIVED`-Spaces mit `409 SPACE_ARCHIVED` und auf `LOCKED`-Spaces mit `423 SPACE_LOCKED` ab.
4. **Lizenz**: Veröffentlicht unter GNU AGPLv3 (`LICENSE`).
