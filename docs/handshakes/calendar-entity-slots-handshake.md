# AI-Handshake: `SidelineOS-calendar` & generische Core `ui:entity-slot`-Architektur

> **Zweck:** Verbindlicher Architektur- & Schnittstellenvertrag zwischen `SidelineOS-core` (v0.3.0) und dem neuen offiziellen Fach-Plugin `SidelineOS-calendar` sowie allen Modulen, die sich an Termine andocken (`attendance`, `timetable`, `video`, `tendency`, `stats`).  
> **Prinzip:** Der Core bleibt **100 % termin- und sportartagnostisch**. Die gesamte Kalender- & Event-Domäne liegt in `SidelineOS-calendar`. Die Verzahnung zwischen Plugins erfolgt generisch über `ui:entity-slot` und `sideline://`-URIs.

---

## 1. Klare Verantwortungstrennung (Core vs. `SidelineOS-calendar`)

### Was `SidelineOS-core` (v0.3.0) bereitstellt (generisch, fachneutral)
1. **Unified Space Context & `ctx.memberSpaces`:**
   - Im `user`-Scope (`/me/calendar`) übergibt Core automatisch `ctx.memberSpaces` (Liste aller aktiven Spaces des eingeloggten Nutzers inkl. `spaceId`, `name`, `kind`, `accentColor`, `effectiveRole`, `tags`).
   - Damit kann `SidelineOS-calendar` **„Mein Kalender“** (alle Termine aus allen eigenen Spaces + persönliche Termine) in **einer einzigen** mandantensicheren SQL-Abfrage auf `plugin_calendar.events` aggregieren — ohne Cross-Schema-JOIN auf `core.*`!
2. **Generische Entity-Slots (`ui:entity-slot`):**
   - Plugins deklarieren im Manifest `entitySlots: [{ id, targetEntityType, label, order, placement }]` und exportieren `EntitySlot`.
   - Core stellt im `PluginLaufzeitKontext` die Funktion `ctx.renderEntitySlots({ entityType, entityUri, entityMeta, placement })` bereit (sowie als React-Helfer `<CoreEntitySlots />`).
   - Core filtert automatisch nur Plugins, die im aktuellen Space (bzw. `user`-Scope) **aktiviert** sind, und rendert sie fehlertolerant (ErrorBoundary pro Slot).
3. **Globale Suche (`searchEntities`, 800 ms Timeout):**
   - Core ruft bei `⌘K` den optionalen Backend-Hook `searchEntities(query, ctx)` von `SidelineOS-calendar` auf und zeigt passende Termine direkt in den Suchergebnissen an.
4. **URI-Auflösung (`sideline://calendar/event/<eventId>`):**
   - `SidelineOS-calendar` deklariert `entityRoutes: [{ entityType: 'event', routeTemplate: 'event/:id' }]`.
   - Klicks aus der Suche, Benachrichtigungen, `timetable` oder `video` auf `sideline://calendar/event/<id>` navigieren direkt in die Event-Detailansicht des Ziel-Spaces.
5. **Start-Hub-Widgets (`ui:home-widget`):**
   - `SidelineOS-calendar` liefert ein Widget „Nächste Termine“ für `/me` und `/spaces/:spaceId`.

### Was `SidelineOS-calendar` vollständig verantwortet
- Eigenes Datenbankschema `plugin_calendar` (Events, Wiederholungsregeln/RRULE, Ausnahmen, Orte, Kategorien/Farben, Sichtbarkeit).
- Mandantensichere CRUD-API im `space`-Scope (`/spaces/:spaceId/calendar`) sowie aggregierte Lese-/Persönlich-API im `user`-Scope (`/me/calendar`).
- Monats-, Wochen-, Listen- und Agenda-Ansicht (Desktop & Mobile).
- **Event-Detail-Hostseite** (`/spaces/:spaceId/calendar/event/:eventId`), die Stammdaten (Titel, Zeitraum, Ort, Beschreibung, Ziel-Spaces) rendert und darunter `<CoreEntitySlots entityType="event" entityUri="sideline://calendar/event/<eventId>" ... />` einbettet.
- Standard-`.ics` (iCalendar) Export & Abo-Feed-Link (via `share:public-links` mit widerrufbarem Token, rein lesend).
- Benachrichtigungen bei Terminerstellung / -änderung / -absage über `ctx.notifications.send(...)`.
- Optional: Freigabe einzelner Termine/Spielpläne an andere Spaces via `ctx.grants` (z. B. Vereinsspielplan lesend für eine Unter-Unit oder Gast-Gruppe).

---

## 2. Manifest-Vertrag für `SidelineOS-calendar`

Siehe [`src/plugin/manifest.ts`](../../src/plugin/manifest.ts).

## 3. Datenbankschema (`plugin_calendar`)

Siehe [`migrations/001_init_plugin_calendar.sql`](../../migrations/001_init_plugin_calendar.sql).

## 4. Verbindlicher `ui:entity-slot`-Vertrag

Siehe [`docs/03-api-and-entity-slots.md`](../03-api-and-entity-slots.md).
