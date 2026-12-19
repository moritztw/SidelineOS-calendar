<p align="left">
  <img src="./docs/assets/sidelineos-logo.svg" alt="SidelineOS Kalender" height="44" />
</p>

# SidelineOS Kalender (`@sidelineos/plugin-calendar`)

Offizielles Kalender-Plugin für **SidelineOS Core v0.3.0** (`@sidelineos/plugin-sdk` v3.0) mit persönlicher Bereichs-Aggregation, Monats-/Wochen-/Agenda-Ansicht, RFC-5545-Serienterminen, iCal-Abos und Entity-Slots.

## Zielgruppen

- **Mitglieder & Trainer:** Zentrale Übersicht über Trainings, Spiele, Sitzungen und persönliche Termine inkl. Kalender-Abo für Apple/Google/Outlook.
- **Administratoren:** Isoliertes PostgreSQL-Schema (`plugin_calendar`), strikte Rollen- und Read-Only-Prüfungen, k-anonyme Nutzungsmetriken (`k >= 5`).
- **Plugin-Entwickler:** Offene Entity-Slots für Anwesenheit, Trainingspläne, Aufgaben und weitere Sport-/Vereinsmodule.

## SDK-Schnittstellen (Eingehend & Ausgehend)

| Richtung | Schnittstelle | Beschreibung |
| --- | --- | --- |
| **Ausgehend (Entity & Embed)** | `sideline://calendar/event/:id` (`chip`, `card`, `embed`) | Durchsuchbar (`listPickableEntities`), auflösbar (`resolveEntities`), anhängbar und überall über `EntityEmbed` einbettbar. |
| **Ausgehend (Preset)** | `sideline://calendar/preset/upcoming-events` (`card`, `embed`) | Anheftbare Live-Ansicht *Nächste Termine* für Mein Bereich & Space-Hub (`allowedSubjectModes: space, viewer, pin_creator, member`). |
| **Ausgehend (Kontext-Slots)** | `entityType: "event"` mit `region: "badge" \| "header-action" \| "sidebar" \| "panel" \| "tab"` | Erweiterungspunkte für kontextbezogene Funktionen fremder Module (z. B. Anwesenheit). |
| **Eingehend (Permissions)** | `db:plugin-schema`, `notifications:send`, `share:public-links`, `grants:manage`, `metrics:emit`, `ui:entity-embed` | Minimaler Berechtigungssatz in `plugin.json`. |
| **Eingehend (Core-API)** | `ctx.db`, `ctx.grants`, `ctx.notifications`, `ctx.metrics`, `ctx.renderEntityAttachments`, `ctx.renderEntitySlots`, `ctx.isReadOnly` | Vollständige Laufzeit-Integration gemäß SDK v3.0. |

## Lokaler Quickstart

```bash
npm install
npm run lint
npm run build
```

Erzeugte Plugin-Artefakte in `dist/`:
- `dist/client.js` (ESM, alle 6 Core-ImportMap-Pakete externalisiert)
- `dist/client.css` (strikt auf `.sl-p-calendar-*` isoliert, keine globalen Resets)
- `dist/server.js` (ESM, exportiert `backendPlugin` & `default`)

## Dokumentation (Docs-as-Code)

1. [Überblick](./docs/01-ueberblick.md)
2. [Nutzer-Dokumentation](./docs/02-nutzer-dokumentation.md)
3. [Administration](./docs/03-administration.md)
4. [Entwicklung](./docs/04-entwicklung.md)

## KI-Transparenzhinweis

Teile des Quellcodes, der Build-Skripte und der Dokumentation wurden KI-gestützt erstellt und gegen die verbindliche SidelineOS SDK v3.0 Spezifikation geprüft.

## Lizenz

Veröffentlicht unter der **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)** – siehe [LICENSE](./LICENSE).
