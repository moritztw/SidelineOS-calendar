# 03 — Architektur, API & Entity-Slots

## Gateway-Endpunkte (SDK v3.0)

Basis-Pfade im Core-Gateway:
- Persönlicher Scope: `/api/v3/plugins/calendar/me/*`
- Space-Scope: `/api/v3/plugins/calendar/spaces/:spaceId/*`
- Öffentlicher iCal-Feed (read-only): `/api/v3/public/plugins/calendar/ical/:token.ics`

| Methode & Pfad | Beschreibung | Berechtigung |
|---|---|---|
| `GET /events` | Liste aller Termine des Scopes (im `user`-Scope inkl. `ctx.memberSpaces` & Grants) | Alle Rollen |
| `POST /events` | Neuen Termin inkl. optionaler RFC-5545-`rrule` anlegen | `SPACE_ADMIN`, `STAFF`, `user`-Scope |
| `GET /events/:id` | Termindetails inkl. aktiver `ctx.grants` | Lesezugriff |
| `PATCH /events/:id` | Termin aktualisieren + Benachrichtigung | `SPACE_ADMIN`, `STAFF`, `user`-Scope |
| `POST /events/:id/cancel` | Termin absagen (`status = 'CANCELLED'`) | `SPACE_ADMIN`, `STAFF`, `user`-Scope |
| `DELETE /events/:id` | Termin löschen | `SPACE_ADMIN`, `STAFF`, `user`-Scope |
| `GET /events/:id/export.ics` | Einzeltermin als RFC 5545 `.ics` laden | Alle Rollen |
| `GET /export.ics` | Gesamten Scope als `.ics` exportieren | Alle Rollen |
| `POST /events/:id/grants` | Termin lesend an `PrincipalRef` (`space:<id>`) freigeben | `SPACE_ADMIN`, `STAFF` |
| `GET /feeds` / `POST /feeds` / `POST /feeds/:id/revoke` | Widerrufbare iCal-Abo-Feeds verwalten | `SPACE_ADMIN`, `STAFF`, `user`-Scope |

## `ui:entity-slot`-Vertrag (Event-Detailseite)

`EventDetailView` ruft den Core-Slot-Renderer mit normierter `sideline://`-URI auf:

```tsx
ctx.renderEntitySlots?.({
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

Sind keine Companion-Plugins (`attendance`, `timetable`, `video`, `tendency`, `stats`) im Space aktiviert, liefert `ctx.renderEntitySlots(...)` sauber `null` zurück — es erscheint keine leere Tab-Leiste.

## Rollen- & Schreibschutz-Matrix

| Aktion | `SPACE_ADMIN` | `STAFF` | `MEMBER` | `GUEST` | `user`-Scope |
|---|---|---|---|---|---|
| Termine lesen & `.ics` laden | Ja | Ja | Ja | Ja | Eigene + `memberSpaces` |
| Termin erstellen / bearbeiten / absagen | Ja | Ja | Nein *(konfigurierbar)* | Nein | Eigene Termine |
| Space-iCal-Feed verwalten / widerrufen | Ja | Ja | Nein | Nein | Eigener Feed |
| Schreibzugriff bei `ARCHIVED` | `409 SPACE_ARCHIVED` | `409` | `409` | `409` | — |
| Schreibzugriff bei `LOCKED` | `423 SPACE_LOCKED` | `423` | `423` | `423` | — |
