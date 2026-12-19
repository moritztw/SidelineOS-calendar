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
- **Termindetails, Anhänge & Kontext-Werkzeuge:** Detailansicht mit Direkt-Export (`.ics`), Bereichsfreigaben, zentralem **Anhänge**-Bereich (`Anhang hinzufügen` für Plays, Videos, Ablaufpläne u. a.) sowie kontextbezogenen Regionen für weitere Module (z. B. Anwesenheit in der Seitenleiste).
- **Anheftbare Live-Ansicht & Einbettungen:** Das Preset *Nächste Termine* lässt sich auf Mein Bereich und im Space-Hub flexibel anheften; einzelne Termine können überall als Chip, Karte oder eingebettete Ansicht referenziert werden.
- **iCal-Export & Kalender-Abos:** Einzeltermine oder komplette Kalender als `.ics` herunterladen oder den automatischen, schreibgeschützten Abo-Link pro Bereich bzw. Nutzer in Apple Kalender, Google Kalender oder Outlook einbinden.

## Unterstützte Bereiche (Scopes)

| Bereich | Verhalten |
| --- | --- |
| **Persönlich (`user`)** | Aggregiert persönliche Termine + Termine aller Mitglieds-Bereiche + geteilte Einzeltermine. |
| **Bereich (`space`)** | Zeigt und verwaltet Termine des gewählten Bereichs (z. B. Verein, Abteilung oder Mannschaft). |
