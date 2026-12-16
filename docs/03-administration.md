---
title: "Administration – SidelineOS Kalender"
description: "Installation, Berechtigungen, Datenbankschema, Rollenmatrix und Wartung des Kalender-Plugins in SidelineOS Core v0.3.0."
section: administration
order: 30
pluginId: "calendar"
category: "organisation"
audience:
  - admin
---

# Administration – SidelineOS Kalender

## Installation in SidelineOS Core

Das Plugin unterstützt den offiziellen Git-Installer sowie den Release-Tarball-Installer (USTAR `.tar.gz`, maximal 50 MiB) ab **SidelineOS Core v0.3.0**.

1. Repository-URL (`https://github.com/moritztw/SidelineOS-calendar`) oder das Release-Archiv `sidelineos-calendar-<version>.tar.gz` in den SidelineOS-Plugin-Einstellungen installieren.
2. Der Core validiert `plugin.json` gegen SDK `3.0` und führt die Vorwärts-Migration `001_init_plugin_calendar` automatisch im isolierten Schema `plugin_calendar` aus.
3. Nach der Aktivierung erscheint der Eintrag **Kalender** in der Navigationssektion `organisation` sowie das Widget *Nächste Termine* auf der Startseite.

## Angeforderte Berechtigungen (`plugin.json`)

| Berechtigung | Zweck |
| --- | --- |
| `db:plugin-schema` | Eigene Tabellen im isolierten PostgreSQL-Schema `plugin_calendar`. |
| `notifications:send` | Benachrichtigungen beim Anlegen, Ändern und Absagen von Terminen. |
| `share:public-links` | Öffentliche, token-gesicherte iCal-Abo-Routen (rein lesend). |
| `grants:manage` | Einzeltermin-Freigaben für bereichsfremde Nutzer und Teams. |
| `metrics:emit` | DSGVO-konforme, k-anonyme Nutzungszähler (`k >= 5`). |
| `ui:home-widget` | Startseiten-Widget *Nächste Termine*. |

## Rollen- & Schreibrechte-Matrix

| Rolle | Termine lesen | Termine schreiben / absagen | iCal-Abos verwalten |
| --- | --- | --- | --- |
| `SPACE_ADMIN` | Ja | Ja | Ja |
| `STAFF` | Ja | Ja | Ja |
| `MEMBER` | Ja | Nein (nur im eigenen Bereich) | Nein (nur im eigenen Bereich) |
| `GUEST` | Ja | Nein | Nein |

- Im schreibgeschützten Zustand (`ctx.isReadOnly === true`, z. B. bei archiviertem Bereich oder fremder Sperre) werden alle Schreib- und Abo-Aktionen serverseitig mit `423 Locked` bzw. `403 Forbidden` blockiert und im Frontend ausgeblendet.

## Datenschutz & Sicherheit

- iCal-Abo-Tokens werden ausschließlich als **SHA-256-Hash** in `plugin_calendar.ical_feeds.token_hash` gespeichert.
- Öffentliche Feed-Routen (`GET /api/v3/public/plugins/calendar/ical/:token.ics`) sind strikt lesend und liefern keine internen Benutzer-IDs oder E-Mail-Adressen aus.
