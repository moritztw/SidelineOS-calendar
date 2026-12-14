# 04 — Betrieb, Metriken & Sicherheit

## Metriken (`ctx.metrics.increment`)

`SidelineOS-calendar` emittiert folgende zählerbasierte Fachmetriken (ohne personenbezogene Daten in den Tags):

| Metrik-Name | Auslöser | Tags |
|---|---|---|
| `calendar.event.created` | Neuer Termin gespeichert | `scopeType`, `category`, `recurring` |
| `calendar.event.updated` | Termin bearbeitet | `scopeType`, `status` |
| `calendar.event.cancelled` | Termin abgesagt | `scopeType` |
| `calendar.event.deleted` | Termin gelöscht | `scopeType` |
| `calendar.ical.exported` | `.ics`-Export ausgelöst | `mode` (`single` / `scope`), `scopeType` |
| `calendar.feed.created` | Abo-Feed erzeugt | `scopeType` |
| `calendar.feed.revoked` | Abo-Feed widerrufen | `scopeType` |
| `calendar.feed.polled` | Öffentlicher Feed abgerufen | `scopeType` |
| `calendar.search.executed` | `searchEntities` ausgeführt | `hitCount` |

## Benachrichtigungen (`ctx.notifications.send`)

Bei Erstellung, Änderung und Absage eines Termins versendet das Plugin eine Benachrichtigung an den jeweiligen Scope inklusive `entityUri: 'sideline://calendar/event/<id>'`, sodass Empfänger per Klick direkt im Termin landen.

## Sicherheit & Datenschutz

1. **Parametrisierte SQL-Abfragen**: Alle Queries in `CalendarRepository` nutzen strikte Positions-Parameter (`$1`, `$2`, …). Keine String-Interpolation von Benutzereingaben.
2. **Strikte Mandantentrennung**: Keine Cross-Schema-JOINs auf `core.*` oder fremde Plugin-Schemas. Die Sichtbarkeit eines Events wird bei jedem Lese- und Schreibzugriff gegen `currentUser.userId`, `ctx.memberSpaces` und explizite `ctx.grants` geprüft.
3. **Gehashte iCal-Feed-Tokens**: Rohe Feed-Tokens werden nur einmalig bei der Erstellung angezeigt. In `plugin_calendar.ical_feeds.token_hash` landet ausschließlich der SHA-256-Hash. Widerrufene Feeds (`active = FALSE`) liefern sofort keinen Inhalt mehr.
4. **Lifecycle-Schutz**: Schreiboperationen auf archivierten oder gesperrten Spaces werden deterministisch mit `409 Conflict` (`ARCHIVED`) bzw. `423 Locked` (`LOCKED`) abgewiesen.
