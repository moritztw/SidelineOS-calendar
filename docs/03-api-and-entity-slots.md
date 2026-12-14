# 03 — API, Entity-Slots & Rollenmatrix

## `ui:entity-slot`-Integration (Event-Detailseite)

Beim Öffnen eines Termins (`/spaces/:spaceId/calendar/event/:eventId` oder über `sideline://calendar/event/:id`) bettet `EventDetailView` den generischen Core-Slot-Renderer ein:

```tsx
ctx.renderEntitySlots({
  entityType: 'event',
  entityUri: `sideline://calendar/event/${event.id}`,
  entityMeta: {
    eventId: event.id,
    title: event.title,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    location: event.location,
    status: event.status,
    spaceId: event.ownerScopeType === 'space' ? event.ownerScopeId : null,
  },
});
```

### Standard-Andockpunkte für Fach-Plugins

| Plugin | `targetEntityType` | `placement` | `order` | Funktion |
|---|---|---|---|---|
| `SidelineOS-attendance` | `'event'` | `'card'` | `10` | Zu-/Absage, Rückmeldeliste, Anwesenheits-Check-in |
| `SidelineOS-timetable` | `'event'` | `'tab'` | `20` | Trainings-/Spieltags-Ablaufplan mit parallelen Spuren |
| `SidelineOS-video` | `'event'` | `'tab'` | `30` | Zugeordnete Spiel-/Trainingsvideos mit Player-Sprung |
| `SidelineOS-tendency` | `'event'` | `'tab'` | `40` | Live-Scouting-Session inkl. Gast-Link |
| `SidelineOS-stats` | `'event'` | `'tab'` | `50` | Boxscore & Spielauswertung |

**Fallback-Garantie**: Sind im aktuellen Space keine Companion-Plugins aktiv, liefert `ctx.renderEntitySlots(...)` exakt `null` — es erscheint keine leere Tab-Leiste.

## Globale Suche (`searchEntities`)

`searchEntities(query, ctx)` liefert maximal **10 Treffer** im Format `SearchEntityResult` mit normierter URI `sideline://calendar/event/<id>`. Jeder Klick in der `⌘K`-Suche navigiert direkt zur Ziel-Event-Detailseite.

## Rollen- & Berechtigungsmatrix

Implementiert in `src/plugin/backend/permissions.ts`:

| Aktion | `SPACE_ADMIN` | `STAFF` | `MEMBER` | `GUEST` | `user`-Scope |
|---|---|---|---|---|---|
| Termine lesen & `.ics` laden | Ja | Ja | Ja | Ja | Eigene + `memberSpaces` |
| Termin erstellen / bearbeiten / absagen | Ja | Ja | Nein *(konfigurierbar)* | Nein | Eigene Termine |
| Space-iCal-Feed verwalten / widerrufen | Ja | Ja | Nein | Nein | Eigener Feed |
| Schreibzugriff bei `ARCHIVED` | Nein (`409`) | Nein (`409`) | Nein (`409`) | Nein (`409`) | — |
| Schreibzugriff bei `LOCKED` | Nein (`423`) | Nein (`423`) | Nein (`423`) | Nein (`423`) | — |
