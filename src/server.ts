import manifest from './plugin/manifest';
import {
  definiereBackendPlugin,
  type CalendarEvent,
  type CalendarEventCategory,
  type CalendarEventStatus,
  type EntityPresetSubjectMode,
  type EntitySummaryField,
  type MemberSpaceSummary,
  type PickableEntityItem,
  type PluginBackendKontext,
  type PluginHttpRequest,
  type PluginHttpResponse,
  type PluginMigrationDef,
  type PluginSearchResultItem,
  type PrincipalRef,
  type ResolvedEntitySummary,
  type ScopeTyp,
  type SeriesMutationScope,
} from './plugin/sdk-types';
import { formatRRuleHumanDe } from './plugin/backend/rrule';
import { CalendarRepository } from './plugin/backend/repository';
import {
  assertCanManageFeeds,
  assertCanWriteEvents,
  CalendarPermissionError,
  type PermissionCheckContext,
} from './plugin/backend/permissions';
import {
  generateSecureFeedToken,
  hashFeedToken,
  serializeEventsToIcs,
} from './plugin/backend/ical';

/**
 * Eingebettete SQL-Migration 001 für `plugin_calendar` (synchron mit `migrations/001_init_plugin_calendar.sql`).
 */
export const migrations: ReadonlyArray<PluginMigrationDef> = [
  {
    id: '001_init_plugin_calendar',
    name: 'Initiales Schema plugin_calendar (events & ical_feeds)',
    sql: `
CREATE SCHEMA IF NOT EXISTS plugin_calendar;

CREATE TABLE IF NOT EXISTS plugin_calendar.events (
  id TEXT PRIMARY KEY,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
  rrule TEXT,
  recurrence_parent_id TEXT REFERENCES plugin_calendar.events(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'SCHEDULED'
    CHECK (status IN ('SCHEDULED', 'CANCELLED', 'TENTATIVE')),
  accent_color TEXT,
  created_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_scope_time
  ON plugin_calendar.events (owner_scope_type, owner_scope_id, starts_at);

CREATE INDEX IF NOT EXISTS idx_calendar_events_search_text
  ON plugin_calendar.events USING GIN (
    to_tsvector('german', coalesce(title, '') || ' ' || coalesce(location, '') || ' ' || coalesce(description, ''))
  );

CREATE TABLE IF NOT EXISTS plugin_calendar.ical_feeds (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Kalender-Abo',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calendar_ical_feeds_scope
  ON plugin_calendar.ical_feeds (owner_scope_type, owner_scope_id, active);
`,
  },
  {
    id: '002_ical_single_feed_per_scope',
    name: 'Persistenter Einzel-Feed pro Scope (feed_token & member_space_ids)',
    sql: `
ALTER TABLE plugin_calendar.ical_feeds
  ADD COLUMN IF NOT EXISTS feed_token TEXT,
  ADD COLUMN IF NOT EXISTS member_space_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_calendar_ical_feeds_token
  ON plugin_calendar.ical_feeds (feed_token)
  WHERE active = TRUE;
`,
  },
  {
    id: '003_series_materialized_flag',
    name: 'Persistente Materialisierung von Serienterminen (series_materialized)',
    sql: `
ALTER TABLE plugin_calendar.events
  ADD COLUMN IF NOT EXISTS series_materialized BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_calendar_events_recurrence_parent
  ON plugin_calendar.events (recurrence_parent_id)
  WHERE recurrence_parent_id IS NOT NULL;
`,
  },
];

function parseSeriesMutationScope(raw: unknown): SeriesMutationScope {
  if (raw === 'future' || raw === 'all') return raw;
  return 'single';
}

function createId(prefix: string): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function normalizePath(req: PluginHttpRequest): string {
  const raw = req.subPath ?? req.path ?? req.url ?? '/';
  const withoutQuery = raw.split('?')[0] ?? '/';
  const trimmed = withoutQuery.replace(/^\/+/, '').replace(/\/+$/, '');
  return trimmed;
}

function getQueryParam(
  req: PluginHttpRequest,
  key: string,
): string | undefined {
  const value = req.query?.[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseJsonBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (raw instanceof Uint8Array) {
    try {
      const text = new TextDecoder().decode(raw);
      const parsed = JSON.parse(text) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function jsonResponse(status: number, body: unknown): PluginHttpResponse {
  return {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body,
  };
}

function icsResponse(
  filename: string,
  content: string,
  inline = false,
): PluginHttpResponse {
  return {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
      'cache-control': inline ? 'no-cache, must-revalidate' : 'no-store',
    },
    body: content,
  };
}

function resolveUserId(ctx: {
  user?: { id?: string; uuid?: string; userId?: string };
  activeScope?: { userId?: string };
}): string {
  return ctx.user?.id ?? ctx.user?.uuid ?? ctx.user?.userId ?? ctx.activeScope?.userId ?? '';
}

function resolveScope(
  req: PluginHttpRequest,
  ctx: PluginBackendKontext,
): { scopeType: ScopeTyp; scopeId: string; userUuid: string } {
  const userUuid = resolveUserId(ctx);
  if (ctx.activeScope?.type === 'space' && ctx.activeScope.spaceId) {
    return { scopeType: 'space', scopeId: ctx.activeScope.spaceId, userUuid };
  }
  if (req.scope === 'space' && ctx.space?.id) {
    return { scopeType: 'space', scopeId: ctx.space.id, userUuid };
  }
  return { scopeType: 'user', scopeId: userUuid, userUuid };
}

function buildPermissionContext(
  scopeType: ScopeTyp,
  scopeId: string,
  userUuid: string,
  ctx: PluginBackendKontext,
): PermissionCheckContext {
  const memberSpace =
    ctx.memberSpaces?.find((s) => s.spaceId === scopeId) ?? null;
  return {
    scopeType,
    scopeId,
    currentUserId: userUuid,
    currentSpace: memberSpace,
    effectiveRole: ctx.effectiveRole ?? memberSpace?.effectiveRole ?? null,
    spaceStatus: ctx.space?.status ?? memberSpace?.status ?? null,
    isReadOnly: ctx.isReadOnly,
    lockInfo: ctx.lockInfo ?? null,
  };
}

function formatDateTimeDe(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(iso));
}

function formatDateRangeSummaryDe(ev: CalendarEvent): string {
  if (ev.allDay) {
    return `${new Intl.DateTimeFormat('de-DE', {
      dateStyle: 'medium',
      timeZone: 'Europe/Berlin',
    }).format(new Date(ev.startsAt))} · Ganztägig`;
  }
  const start = new Date(ev.startsAt);
  const end = new Date(ev.endsAt);
  const datePart = new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Berlin',
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Berlin',
  });
  return `${datePart}, ${timeFmt.format(start)}–${timeFmt.format(end)}`;
}

const EVENT_CATEGORY_LABELS_DE: Record<CalendarEventCategory, string> = {
  training: 'Training',
  match: 'Spiel',
  meeting: 'Meeting',
  tournament: 'Turnier',
  general: 'Allgemein',
};

const EVENT_STATUS_LABELS_DE: Record<CalendarEventStatus, string> = {
  SCHEDULED: 'Geplant',
  TENTATIVE: 'Vorläufig',
  CANCELLED: 'Abgesagt',
};

function buildEventSummaryFields(
  ev: CalendarEvent,
  space: MemberSpaceSummary | null,
): EntitySummaryField[] {
  const fields: EntitySummaryField[] = [
    { label: 'Zeitraum', value: formatDateRangeSummaryDe(ev) },
    { label: 'Kategorie', value: EVENT_CATEGORY_LABELS_DE[ev.category] ?? ev.category },
    { label: 'Bereich', value: space?.name ?? 'Persönlich' },
    { label: 'Status', value: EVENT_STATUS_LABELS_DE[ev.status] ?? ev.status },
  ];
  if (ev.location) {
    fields.push({ label: 'Ort', value: ev.location });
  }
  if (ev.rrule) {
    fields.push({ label: 'Wiederholung', value: formatRRuleHumanDe(ev.rrule) });
  }
  return fields.slice(0, 6);
}

function parseEventIdFromUri(uri: string, fallbackId: string): string {
  const match = /\/calendar\/event\/([^/?#]+)/i.exec(uri);
  return match?.[1] ? decodeURIComponent(match[1]) : fallbackId;
}

function parsePresetIdFromUri(uri: string, fallbackId: string): string {
  const match = /\/calendar\/preset\/([^/?#]+)/i.exec(uri);
  return match?.[1] ? decodeURIComponent(match[1]) : fallbackId;
}

async function emitMetricSafe(
  ctx: PluginBackendKontext,
  key: string,
  amount = 1,
): Promise<void> {
  try {
    await ctx.metrics?.increment(key, amount);
  } catch {
    // Metrik-Fehler dürfen niemals Fachaktionen blockieren
  }
}

async function sendCalendarNotificationSafe(
  ctx: PluginBackendKontext,
  input: {
    title: string;
    text: string;
    eventId: string;
    scopeType: ScopeTyp;
    scopeId: string;
    userUuid: string;
    category: string;
  },
): Promise<void> {
  if (!ctx.notifications?.send) return;
  const safeTitle = input.title.trim().slice(0, 200) || 'Kalender-Benachrichtigung';
  const safeMessage =
    input.text.trim().slice(0, 3900) || safeTitle;
  const uri = `sideline://calendar/event/${input.eventId}`;
  try {
    await ctx.notifications.send({
      title: safeTitle,
      titel: safeTitle,
      message: safeMessage,
      body: safeMessage,
      nachricht: safeMessage,
      entityUri: uri,
      linkUri: uri,
      spaceId: input.scopeType === 'space' ? input.scopeId : null,
      ...(input.scopeType === 'user' && input.userUuid
        ? { recipientUserIds: [input.userUuid] }
        : {}),
      category: input.category,
    });
  } catch {
    // Benachrichtigungsfehler dürfen das Speichern/Ändern eines Termins niemals verhindern
  }
}

function handleError(err: unknown): PluginHttpResponse {
  if (err instanceof CalendarPermissionError) {
    return jsonResponse(err.statusCode, {
      fehler: err.message,
      code: err.code,
      ...(err.lockOwnerNode ? { lockOwnerNode: err.lockOwnerNode } : {}),
      ...(err.lockExpiresAt ? { lockExpiresAt: err.lockExpiresAt } : {}),
    });
  }
  const message =
    err instanceof Error ? err.message : 'Unbekannter Fehler im Kalender-Plugin.';
  return jsonResponse(400, { fehler: message });
}

/**
 * Offizielles Backend-Plugin (`dist/server.js`) für `@sidelineos/plugin-sdk` v3.0.
 */
const calendarBackendPlugin = definiereBackendPlugin({
  manifest,
  migrations,

  async handleRequest(
    req: PluginHttpRequest,
    ctx: PluginBackendKontext,
  ): Promise<PluginHttpResponse> {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const path = normalizePath(req);
      const repo = new CalendarRepository(ctx.db);
      const { scopeType, scopeId, userUuid } = resolveScope(req, ctx);
      const memberSpaceIds = (ctx.memberSpaces ?? []).map((s) => s.spaceId);
      const permCtx = buildPermissionContext(scopeType, scopeId, userUuid, ctx);

      const accessibleGrants = ctx.grants
        ? await ctx.grants.listAccessibleForCurrentUser('event')
        : [];
      const grantedEventIds = accessibleGrants.map((g) => g.resourceId);

      // GET /events
      if (method === 'GET' && (path === '' || path === 'events')) {
        const range = {
          from: getQueryParam(req, 'from'),
          to: getQueryParam(req, 'to'),
        };
        const rawEvents =
          scopeType === 'user'
            ? await repo.listUserAggregatedEvents(
                userUuid,
                memberSpaceIds,
                grantedEventIds,
                range,
              )
            : await repo.listSpaceEvents(scopeId, grantedEventIds, range);

        const materialized = await repo.materializeLegacySeries(rawEvents, () =>
          createId('evt'),
        );

        const fromMs = range.from ? new Date(range.from).getTime() : null;
        const toMs = range.to ? new Date(range.to).getTime() : null;
        const events = materialized.filter((ev) => {
          if (fromMs !== null && !Number.isNaN(fromMs) && new Date(ev.endsAt).getTime() < fromMs) {
            return false;
          }
          if (toMs !== null && !Number.isNaN(toMs) && new Date(ev.startsAt).getTime() > toMs) {
            return false;
          }
          return true;
        });

        if (scopeType === 'user' && userUuid) {
          try {
            await repo.syncUserFeedMemberSpaces(userUuid, memberSpaceIds);
          } catch {
            // Optionale Feed-Sync-Aktualisierung darf Events-Abruf nicht blockieren
          }
        }

        return jsonResponse(200, {
          scope: { type: scopeType, id: scopeId },
          events,
          grantedEventIds,
        });
      }

      // POST /events
      if (method === 'POST' && (path === '' || path === 'events')) {
        assertCanWriteEvents(permCtx);
        const body = parseJsonBody(req.body);
        const title = String(body.title ?? '').trim();
        const startsAt = String(body.startsAt ?? '');
        const endsAt = String(body.endsAt ?? '');
        if (!title || !startsAt || !endsAt) {
          return jsonResponse(400, {
            fehler: 'Felder title, startsAt und endsAt sind erforderlich.',
          });
        }

        const createdEvents = await repo.createEventSeries(
          {
            ownerScopeType: scopeType,
            ownerScopeId: scopeId,
            title,
            description: typeof body.description === 'string' ? body.description : '',
            location: typeof body.location === 'string' ? body.location : '',
            category: (body.category as CalendarEventCategory) ?? 'general',
            startsAt,
            endsAt,
            allDay: Boolean(body.allDay),
            timezone:
              typeof body.timezone === 'string' ? body.timezone : 'Europe/Berlin',
            rrule: typeof body.rrule === 'string' ? body.rrule : null,
            status: (body.status as CalendarEventStatus) ?? 'SCHEDULED',
            accentColor:
              typeof body.accentColor === 'string' ? body.accentColor : null,
          },
          userUuid,
          () => createId('evt'),
        );
        const created = createdEvents[0];

        await emitMetricSafe(ctx, 'calendar.event.created', createdEvents.length);
        await sendCalendarNotificationSafe(ctx, {
          title:
            createdEvents.length > 1
              ? `Neue Terminserie (${createdEvents.length} Termine): ${created.title}`
              : `Neuer Termin: ${created.title}`,
          text: `${formatDateTimeDe(created.startsAt)}${created.location ? ` · ${created.location}` : ''}`,
          eventId: created.id,
          scopeType,
          scopeId,
          userUuid,
          category: 'event.created',
        });

        return jsonResponse(201, {
          event: created,
          createdEvents,
          seriesCount: createdEvents.length,
        });
      }

      // GET /export.ics
      if (method === 'GET' && path === 'export.ics') {
        const rawEvents =
          scopeType === 'user'
            ? await repo.listUserAggregatedEvents(
                userUuid,
                memberSpaceIds,
                grantedEventIds,
              )
            : await repo.listSpaceEvents(scopeId, grantedEventIds);

        const events = await repo.materializeLegacySeries(rawEvents, () =>
          createId('evt'),
        );

        await ctx.metrics?.increment('calendar.ical.exported', 1);
        const calendarName =
          scopeType === 'user'
            ? 'SidelineOS – Mein Kalender'
            : `SidelineOS – ${ctx.space?.name ?? scopeId}`;
        const ics = serializeEventsToIcs(events, { calendarName });
        return icsResponse(`sidelineos-${scopeType}-${scopeId}.ics`, ics);
      }

      // GET /feed | GET /feeds — liefert (oder erstellt automatisch) den einen Feed der Instanz
      if (method === 'GET' && (path === 'feed' || path === 'feeds')) {
        const defaultLabel =
          scopeType === 'user'
            ? 'SidelineOS – Mein Kalender'
            : `SidelineOS – ${ctx.space?.name ?? scopeId}`;
        const feed = await repo.getOrCreateScopeFeed({
          id: createId('feed'),
          ownerScopeType: scopeType,
          ownerScopeId: scopeId,
          createdBy: userUuid || scopeId,
          label: defaultLabel,
          memberSpaceIds,
          generateToken: async () => {
            const generated = await generateSecureFeedToken();
            return { rawToken: generated.rawToken, tokenHash: generated.tokenHash };
          },
        });
        const publicPath = feed.feedToken
          ? `/api/v3/public/plugins/calendar/ical/${feed.feedToken}.ics`
          : null;
        return jsonResponse(200, {
          feed,
          publicPath,
          feeds: [feed],
        });
      }

      // POST /feed/rotate | POST /feeds — rotiert den iCal-Abo-Link der aktuellen Instanz
      if (method === 'POST' && (path === 'feed/rotate' || path === 'feeds')) {
        assertCanManageFeeds(permCtx);
        const defaultLabel =
          scopeType === 'user'
            ? 'SidelineOS – Mein Kalender'
            : `SidelineOS – ${ctx.space?.name ?? scopeId}`;
        const feed = await repo.rotateScopeFeed({
          id: createId('feed'),
          ownerScopeType: scopeType,
          ownerScopeId: scopeId,
          createdBy: userUuid || scopeId,
          label: defaultLabel,
          memberSpaceIds,
          generateToken: async () => {
            const generated = await generateSecureFeedToken();
            return { rawToken: generated.rawToken, tokenHash: generated.tokenHash };
          },
        });
        await emitMetricSafe(ctx, 'calendar.feed.created', 1);
        const publicPath = feed.feedToken
          ? `/api/v3/public/plugins/calendar/ical/${feed.feedToken}.ics`
          : null;
        return jsonResponse(201, {
          feed,
          rawToken: feed.feedToken ?? undefined,
          publicPath,
        });
      }

      // POST /feeds/:feedId/revoke or DELETE /feeds/:feedId
      const feedRevokeMatch = /^feeds\/([^/]+)(?:\/revoke)?$/.exec(path);
      if (feedRevokeMatch && (method === 'POST' || method === 'DELETE')) {
        assertCanManageFeeds(permCtx);
        const revoked = await repo.revokeFeed(
          feedRevokeMatch[1],
          scopeType,
          scopeId,
        );
        if (!revoked) {
          return jsonResponse(404, { fehler: 'iCal-Feed nicht gefunden.' });
        }
        await emitMetricSafe(ctx, 'calendar.feed.revoked', 1);
        return jsonResponse(200, { revoked: true });
      }

      // Event-spezifische Routen: /events/:id[...]
      const eventMatch = /^events\/([^/]+)(?:\/(.*))?$/.exec(path);
      if (eventMatch) {
        const eventId = decodeURIComponent(eventMatch[1]);
        const action = eventMatch[2] ?? '';

        // GET /events/:id/export.ics
        if (method === 'GET' && action === 'export.ics') {
          const event = await repo.getEventById(eventId, {
            userId: userUuid,
            memberSpaceIds,
            grantedEventIds,
          });
          if (!event) return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          await ctx.metrics?.increment('calendar.ical.exported', 1);
          const ics = serializeEventsToIcs([event], { calendarName: event.title });
          return icsResponse(`${event.id}.ics`, ics);
        }

        // POST /events/:id/cancel
        if (method === 'POST' && action === 'cancel') {
          assertCanWriteEvents(permCtx);
          const body = parseJsonBody(req.body);
          const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
          const applyToSeries = parseSeriesMutationScope(
            body.applyToSeries ?? body.scope ?? getQueryParam(req, 'scope'),
          );
          const result = await repo.updateEventWithScope(
            eventId,
            scopeType,
            scopeId,
            { status: 'CANCELLED' },
            applyToSeries,
          );
          if (!result) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          const cancelled = result.event;
          await emitMetricSafe(ctx, 'calendar.event.cancelled', result.affectedCount);
          await sendCalendarNotificationSafe(ctx, {
            title:
              result.affectedCount > 1
                ? `Terminserie abgesagt (${result.affectedCount} Termine): ${cancelled.title}`
                : `Termin abgesagt: ${cancelled.title}`,
            text: reason
              ? `${formatDateTimeDe(cancelled.startsAt)} · Grund: ${reason}`
              : `${formatDateTimeDe(cancelled.startsAt)} wurde abgesagt.`,
            eventId: cancelled.id,
            scopeType,
            scopeId,
            userUuid,
            category: 'event.cancelled',
          });
          return jsonResponse(200, {
            event: cancelled,
            affectedCount: result.affectedCount,
          });
        }

        // POST /events/:id/grants | DELETE /events/:id/grants
        if (action === 'grants' && ctx.grants) {
          assertCanWriteEvents(permCtx);
          const body = parseJsonBody(req.body);
          const grantee = String(body.grantee ?? '') as PrincipalRef;
          if (!grantee) {
            return jsonResponse(400, { fehler: 'grantee (PrincipalRef) erforderlich.' });
          }
          if (method === 'POST') {
            const grant = await ctx.grants.grant({
              resourceType: 'event',
              resourceId: eventId,
              grantee,
              permission: 'read',
            });
            return jsonResponse(201, { grant });
          }
          if (method === 'DELETE') {
            const removed = await ctx.grants.revoke({
              resourceType: 'event',
              resourceId: eventId,
              grantee,
            });
            return jsonResponse(200, { revoked: removed });
          }
        }

        // GET /events/:id
        if (method === 'GET' && action === '') {
          const event = await repo.getEventById(eventId, {
            userId: userUuid,
            memberSpaceIds,
            grantedEventIds,
          });
          if (!event) return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          const grants = ctx.grants
            ? await ctx.grants.listForResource('event', event.id)
            : [];
          return jsonResponse(200, { event, grants });
        }

        // PATCH / PUT /events/:id
        if ((method === 'PATCH' || method === 'PUT') && action === '') {
          assertCanWriteEvents(permCtx);
          const body = parseJsonBody(req.body);
          const applyToSeries = parseSeriesMutationScope(
            body.applyToSeries ?? body.scope ?? getQueryParam(req, 'scope'),
          );
          const result = await repo.updateEventWithScope(
            eventId,
            scopeType,
            scopeId,
            {
              ...(typeof body.title === 'string' ? { title: body.title } : {}),
              ...(typeof body.description === 'string'
                ? { description: body.description }
                : {}),
              ...(typeof body.location === 'string' ? { location: body.location } : {}),
              ...(typeof body.category === 'string'
                ? { category: body.category as CalendarEventCategory }
                : {}),
              ...(typeof body.startsAt === 'string' ? { startsAt: body.startsAt } : {}),
              ...(typeof body.endsAt === 'string' ? { endsAt: body.endsAt } : {}),
              ...(typeof body.allDay === 'boolean' ? { allDay: body.allDay } : {}),
              ...(typeof body.timezone === 'string' ? { timezone: body.timezone } : {}),
              ...(body.rrule !== undefined
                ? { rrule: typeof body.rrule === 'string' ? body.rrule : null }
                : {}),
              ...(typeof body.status === 'string'
                ? { status: body.status as CalendarEventStatus }
                : {}),
            },
            applyToSeries,
          );
          if (!result) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          const updated = result.event;
          await emitMetricSafe(ctx, 'calendar.event.updated', result.affectedCount);
          await sendCalendarNotificationSafe(ctx, {
            title:
              result.affectedCount > 1
                ? `Terminserie aktualisiert (${result.affectedCount} Termine): ${updated.title}`
                : `Termin aktualisiert: ${updated.title}`,
            text: `${formatDateTimeDe(updated.startsAt)}${updated.location ? ` · ${updated.location}` : ''}`,
            eventId: updated.id,
            scopeType,
            scopeId,
            userUuid,
            category: 'event.updated',
          });
          return jsonResponse(200, {
            event: updated,
            affectedCount: result.affectedCount,
          });
        }

        // DELETE /events/:id
        if (method === 'DELETE' && action === '') {
          assertCanWriteEvents(permCtx);
          const body = parseJsonBody(req.body);
          const deleteScope = parseSeriesMutationScope(
            getQueryParam(req, 'scope') ?? body.applyToSeries ?? body.scope,
          );
          const deleted = await repo.deleteEventWithScope(
            eventId,
            scopeType,
            scopeId,
            deleteScope,
          );
          if (!deleted.deleted) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          await emitMetricSafe(ctx, 'calendar.event.deleted', deleted.deletedCount);
          return jsonResponse(200, {
            deleted: true,
            deletedCount: deleted.deletedCount,
          });
        }
      }

      return jsonResponse(404, { fehler: `Unbekannte Kalender-Route: ${method} /${path}` });
    } catch (err) {
      return handleError(err);
    }
  },

  async handlePublicRequest(
    req: PluginHttpRequest,
    ctx: PluginBackendKontext,
  ): Promise<PluginHttpResponse> {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse(405, { fehler: 'Öffentliche iCal-Feeds sind rein lesend.' });
      }
      const path = normalizePath(req);
      const tokenMatch =
        /(?:^|\/)(?:ical\/)?([^/]+?)(?:\.ics)?$/i.exec(path);
      if (!tokenMatch || !tokenMatch[1]) {
        return jsonResponse(404, { fehler: 'Ungültiger iCal-Feed-Pfad.' });
      }

      const rawToken = decodeURIComponent(tokenMatch[1]);
      const tokenHash = await hashFeedToken(rawToken);
      const repo = new CalendarRepository(ctx.db);
      const feed = await repo.findActiveFeedByToken(rawToken, tokenHash);
      if (!feed) {
        return jsonResponse(404, {
          fehler: 'Kalender-Feed nicht gefunden oder widerrufen.',
        });
      }

      const persistedSpaceIds =
        feed.memberSpaceIds && feed.memberSpaceIds.length > 0
          ? feed.memberSpaceIds
          : (ctx.memberSpaces ?? []).map((s) => s.spaceId);

      const rawEvents =
        feed.ownerScopeType === 'space'
          ? await repo.listSpaceEvents(feed.ownerScopeId)
          : await repo.listUserAggregatedEvents(
              feed.ownerScopeId,
              persistedSpaceIds,
            );

      const events = await repo.materializeLegacySeries(rawEvents, () =>
        createId('evt'),
      );

      await emitMetricSafe(ctx, 'calendar.feed.polled', 1);
      const ics = serializeEventsToIcs(events, { calendarName: feed.label });
      return icsResponse(`${feed.id}.ics`, method === 'HEAD' ? '' : ics, true);
    } catch (err) {
      return handleError(err);
    }
  },

  async searchEntities(query, ctx): Promise<readonly PluginSearchResultItem[]> {
    const cleaned = query.trim();
    if (!cleaned) return [];

    const repo = new CalendarRepository(ctx.db);
    const userUuid = resolveUserId(ctx);
    const memberSpaceIds = ctx.memberSpaces.map((s) => s.spaceId);
    const accessibleGrants = ctx.grants
      ? await ctx.grants.listAccessibleForCurrentUser('event')
      : [];

    const matches = await repo.searchEvents(
      cleaned,
      {
        userId: userUuid,
        memberSpaceIds,
        grantedEventIds: accessibleGrants.map((g) => g.resourceId),
      },
      10,
    );

    const spaceById = new Map(ctx.memberSpaces.map((s) => [s.spaceId, s]));

    return matches.map((ev) => {
      const space =
        ev.ownerScopeType === 'space' ? spaceById.get(ev.ownerScopeId) : null;
      return {
        id: ev.id,
        entityType: 'event',
        title: ev.title,
        subtitle: `${formatDateTimeDe(ev.startsAt)}${ev.location ? ` · ${ev.location}` : ''}`,
        uri: `sideline://calendar/event/${ev.id}`,
        spaceId: space?.spaceId ?? null,
        badge: space?.name ?? 'Persönlich',
      };
    });
  },

  async listPickableEntities(params, ctx): Promise<readonly PickableEntityItem[]> {
    if (params.entityType && params.entityType !== 'event') {
      return [];
    }

    const repo = new CalendarRepository(ctx.db);
    const userUuid = resolveUserId(ctx);
    const memberSpaces = ctx.memberSpaces ?? [];
    const memberSpaceIds = memberSpaces.map((s) => s.spaceId);
    const accessibleGrants = ctx.grants
      ? await ctx.grants.listAccessibleForCurrentUser('event')
      : [];
    const grantedEventIds = accessibleGrants.map((g) => g.resourceId);

    const scopeType: ScopeTyp =
      ctx.activeScope?.type === 'space' && (ctx.activeScope.spaceId || ctx.space?.id)
        ? 'space'
        : 'user';
    const scopeId =
      scopeType === 'space'
        ? ctx.activeScope?.spaceId ?? ctx.space?.id ?? ''
        : userUuid;

    const rawPickable = await repo.listPickableEvents(
      {
        query: params.query ?? '',
        limit: params.limit ?? 20,
        scopeType,
        scopeId,
      },
      {
        userId: userUuid,
        memberSpaceIds,
        grantedEventIds,
      },
    );
    const events = (
      await repo.materializeLegacySeries(rawPickable, () => createId('evt'))
    ).slice(0, Math.min(Math.max(1, params.limit || 20), 50));

    const spaceById = new Map(memberSpaces.map((s) => [s.spaceId, s]));

    return events.map((ev): PickableEntityItem => {
      const space =
        ev.ownerScopeType === 'space' ? spaceById.get(ev.ownerScopeId) ?? null : null;
      return {
        uri: `sideline://calendar/event/${ev.id}`,
        pluginId: 'calendar',
        entityType: 'event',
        kind: 'item',
        id: ev.id,
        title: ev.title,
        subtitle: `${formatDateRangeSummaryDe(ev)}${ev.location ? ` · ${ev.location}` : ''}`,
        badge: EVENT_CATEGORY_LABELS_DE[ev.category] ?? ev.category,
        icon: 'calendar',
        thumbnailUrl: null,
        accentColor: ev.accentColor ?? space?.accentColor ?? '#475569',
        spaceId: ev.ownerScopeType === 'space' ? ev.ownerScopeId : null,
        updatedAt: ev.updatedAt,
      };
    });
  },

  async resolveEntities(params, ctx): Promise<readonly ResolvedEntitySummary[]> {
    const requests = (params.requests ?? []).slice(0, 50);
    if (requests.length === 0) return [];

    const repo = new CalendarRepository(ctx.db);
    const userUuid = resolveUserId(ctx);
    const memberSpaces = ctx.memberSpaces ?? [];
    const memberSpaceIds = memberSpaces.map((s) => s.spaceId);
    const accessibleGrants = ctx.grants
      ? await ctx.grants.listAccessibleForCurrentUser('event')
      : [];
    const grantedEventIds = accessibleGrants.map((g) => g.resourceId);
    const spaceById = new Map(memberSpaces.map((s) => [s.spaceId, s]));

    const eventIdsToFetch = Array.from(
      new Set(
        requests
          .filter(
            (r) =>
              r.entityType === 'event' ||
              /\/calendar\/event\//i.test(r.uri),
          )
          .map((r) => parseEventIdFromUri(r.uri, r.id))
          .filter(Boolean),
      ),
    );

    const [accessibleEvents, existingEventIds] =
      eventIdsToFetch.length > 0
        ? await Promise.all([
            repo.listEventsByIds(eventIdsToFetch, {
              userId: userUuid,
              memberSpaceIds,
              grantedEventIds,
            }),
            repo.findExistingEventIds(eventIdsToFetch),
          ])
        : [[], new Set<string>()];

    const accessibleById = new Map(accessibleEvents.map((ev) => [ev.id, ev]));

    const activeScopeType: ScopeTyp =
      ctx.activeScope?.type === 'space' && (ctx.activeScope.spaceId || ctx.space?.id)
        ? 'space'
        : 'user';
    const activeScopeId =
      activeScopeType === 'space'
        ? ctx.activeScope?.spaceId ?? ctx.space?.id ?? ''
        : userUuid;

    const results: ResolvedEntitySummary[] = [];

    for (const req of requests) {
      const isPreset =
        req.entityType === 'preset' || /\/calendar\/preset\//i.test(req.uri);

      if (isPreset) {
        const presetId = parsePresetIdFromUri(req.uri, req.id);
        if (presetId !== 'upcoming-events') {
          results.push({
            uri: req.uri,
            pluginId: 'calendar',
            entityType: 'preset',
            kind: 'preset',
            id: presetId,
            accessible: false,
            title: 'Unbekannte Kalender-Ansicht',
            unavailableReason: 'NOT_FOUND',
          });
          continue;
        }

        const effectiveSubjectMode: EntityPresetSubjectMode =
          req.subjectMode ?? (activeScopeType === 'space' ? 'space' : 'viewer');

        const rawUpcoming = await repo.listUpcomingEventsForPreset(
          {
            scopeType: activeScopeType,
            scopeId: activeScopeId,
            subjectMode: effectiveSubjectMode,
            subjectUserUuid: req.subjectUserUuid ?? null,
            limit: 5,
          },
          {
            userId: userUuid,
            memberSpaceIds,
            grantedEventIds,
          },
        );

        const materializedUpcoming = await repo.materializeLegacySeries(
          rawUpcoming,
          () => createId('evt'),
        );
        const nowMs = Date.now();
        const upcoming = materializedUpcoming
          .filter(
            (ev) =>
              ev.status !== 'CANCELLED' &&
              new Date(ev.endsAt).getTime() >= nowMs,
          )
          .sort(
            (a, b) =>
              new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
          )
          .slice(0, 5);

        const summaryFields: EntitySummaryField[] = upcoming.map((ev) => ({
          label: formatDateTimeDe(ev.startsAt),
          value: ev.location ? `${ev.title} · ${ev.location}` : ev.title,
        }));

        const scopeLabel =
          activeScopeType === 'space'
            ? ctx.space?.name ?? spaceById.get(activeScopeId)?.name ?? 'Kalender'
            : 'Mein Kalender';

        results.push({
          uri: req.uri || 'sideline://calendar/preset/upcoming-events',
          pluginId: 'calendar',
          entityType: 'preset',
          kind: 'preset',
          id: 'upcoming-events',
          accessible: true,
          title: 'Nächste Termine',
          subtitle:
            upcoming.length === 0
              ? 'Keine anstehenden Termine'
              : `${upcoming.length} anstehende ${upcoming.length === 1 ? 'Termin' : 'Termine'} · ${scopeLabel}`,
          badge: scopeLabel,
          icon: 'calendar',
          thumbnailUrl: null,
          accentColor:
            activeScopeType === 'space'
              ? ctx.space?.accentColor ?? spaceById.get(activeScopeId)?.accentColor ?? '#1d4ed8'
              : '#475569',
          spaceId: activeScopeType === 'space' ? activeScopeId : null,
          summaryFields,
          data: {
            presetId: 'upcoming-events',
            scopeType: activeScopeType,
            scopeLabel,
            subjectMode: effectiveSubjectMode,
            events: upcoming,
          },
        });
        continue;
      }

      // Standard-Item: Termin (`event`)
      const eventId = parseEventIdFromUri(req.uri, req.id);
      const ev = accessibleById.get(eventId);
      if (!ev) {
        const exists = existingEventIds.has(eventId);
        results.push({
          uri: req.uri || `sideline://calendar/event/${eventId}`,
          pluginId: 'calendar',
          entityType: 'event',
          kind: 'item',
          id: eventId,
          accessible: false,
          title: exists ? 'Geschützter Inhalt' : 'Termin nicht gefunden',
          unavailableReason: exists ? 'FORBIDDEN' : 'NOT_FOUND',
        });
        continue;
      }

      const space =
        ev.ownerScopeType === 'space' ? spaceById.get(ev.ownerScopeId) ?? null : null;

      results.push({
        uri: `sideline://calendar/event/${ev.id}`,
        pluginId: 'calendar',
        entityType: 'event',
        kind: 'item',
        id: ev.id,
        accessible: true,
        title: ev.title,
        subtitle: `${formatDateRangeSummaryDe(ev)}${ev.location ? ` · ${ev.location}` : ''}`,
        badge:
          ev.status === 'CANCELLED'
            ? 'Abgesagt'
            : EVENT_CATEGORY_LABELS_DE[ev.category] ?? ev.category,
        icon: 'calendar',
        thumbnailUrl: null,
        accentColor: ev.accentColor ?? space?.accentColor ?? '#475569',
        spaceId: ev.ownerScopeType === 'space' ? ev.ownerScopeId : null,
        summaryFields: buildEventSummaryFields(ev, space),
        data: {
          event: ev,
          spaceName: space?.name ?? 'Persönlich',
        },
      });
    }

    return results;
  },
});

export const backendPlugin = calendarBackendPlugin;
export { manifest };
export default backendPlugin;
