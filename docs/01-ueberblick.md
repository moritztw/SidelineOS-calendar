---
title: "Überblick – SidelineOS Kalender"
description: "Zentrale Terminplanung für persönliche Bereiche und Teams in SidelineOS mit Monats-, Wochen- und Agenda-Ansicht sowie iCal-Abos."
section: ueberblick
order: 10
pluginId: "calendar"
category: "organisation"
audience:
  - user
  - coach
  - admin
---

# Überblick – SidelineOS Kalender

Das offizielle **Kalender-Plugin (`calendar`)** ist das zentrale Organisationsmodul für Termine in SidelineOS Core v0.3.0 (`@sidelineos/plugin-sdk` v3.0).

## Funktionsumfang

- **Persönliche und Team-Ansicht:** Im persönlichen Bereich bündelt der Kalender automatisch eigene Termine, Termine aus allen Bereichen, in denen du Mitglied bist, sowie einzeln geteilte Termine. In einem Bereich siehst du fokussiert dessen Termine.
- **Drei Kalenderansichten:** Monatsraster, Wochenplan mit Zeitachse (06:00–22:00) sowie eine gruppierte Agenda-Liste.
- **Wiederkehrende Termine:** Unterstützung für wöchentliche, zweiwöchentliche und monatliche Serien (RFC 5545 RRULE) mit automatischer Expansion im gewählten Zeitraum.
- **Termindetails & Erweiterungsflächen:** Detailansicht mit Direkt-Export (`.ics`), Freigaben und Integrationsflächen für weitere Module (z. B. Anwesenheit, Trainingspläne, Aufgaben).
- **Startseiten-Widget:** Zeigt die nächsten anstehenden Termine direkt auf der SidelineOS-Startseite.
- **iCal-Export & Kalender-Abos:** Einzeltermine oder komplette Kalender als `.ics` herunterladen oder als sicheren, schreibgeschützten Abo-Link in Apple Kalender, Google Kalender oder Outlook einbinden.

## Unterstützte Bereiche (Scopes)

| Bereich | Verhalten |
| --- | --- |
| **Persönlich (`user`)** | Aggregiert persönliche Termine + Termine aller Mitglieds-Bereiche + geteilte Einzeltermine. |
| **Bereich (`space`)** | Zeigt und verwaltet Termine des gewählten Bereichs (z. B. Verein, Abteilung oder Mannschaft). |
