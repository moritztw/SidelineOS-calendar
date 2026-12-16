import manifest from './plugin/manifest';
import {
  definiereBackendPlugin,
  type CalendarEventCategory,
  type CalendarEventStatus,
  type PluginBackendKontext,
  type PluginHttpRequest,
  type PluginHttpResponse,
  type PluginMigrationDef,
  type PluginSearchResultItem,
  type PrincipalRef,
  type ScopeTyp,
} from './plugin/sdk-types';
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
];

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
        const events =
          scopeType === 'user'
            ? await repo.listUserAggregatedEvents(
                userUuid,
                memberSpaceIds,
                grantedEventIds,
                range,
              )
            : await repo.listSpaceEvents(scopeId, grantedEventIds, range);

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

        const created = await repo.createEvent(
          createId('evt'),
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
        );

        await emitMetricSafe(ctx, 'calendar.event.created', 1);
        await sendCalendarNotificationSafe(ctx, {
          title: `Neuer Termin: ${created.title}`,
          text: `${formatDateTimeDe(created.startsAt)}${created.location ? ` · ${created.location}` : ''}`,
          eventId: created.id,
          scopeType,
          scopeId,
          userUuid,
          category: 'event.created',
        });

        return jsonResponse(201, { event: created });
      }

      // GET /export.ics
      if (method === 'GET' && path === 'export.ics') {
        const events =
          scopeType === 'user'
            ? await repo.listUserAggregatedEvents(
                userUuid,
                memberSpaceIds,
                grantedEventIds,
              )
            : await repo.listSpaceEvents(scopeId, grantedEventIds);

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
          const cancelled = await repo.updateEvent(eventId, scopeType, scopeId, {
            status: 'CANCELLED',
          });
          if (!cancelled) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          await emitMetricSafe(ctx, 'calendar.event.cancelled', 1);
          await sendCalendarNotificationSafe(ctx, {
            title: `Termin abgesagt: ${cancelled.title}`,
            text: reason
              ? `${formatDateTimeDe(cancelled.startsAt)} · Grund: ${reason}`
              : `${formatDateTimeDe(cancelled.startsAt)} wurde abgesagt.`,
            eventId: cancelled.id,
            scopeType,
            scopeId,
            userUuid,
            category: 'event.cancelled',
          });
          return jsonResponse(200, { event: cancelled });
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
          const updated = await repo.updateEvent(eventId, scopeType, scopeId, {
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
          });
          if (!updated) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          await emitMetricSafe(ctx, 'calendar.event.updated', 1);
          await sendCalendarNotificationSafe(ctx, {
            title: `Termin aktualisiert: ${updated.title}`,
            text: `${formatDateTimeDe(updated.startsAt)}${updated.location ? ` · ${updated.location}` : ''}`,
            eventId: updated.id,
            scopeType,
            scopeId,
            userUuid,
            category: 'event.updated',
          });
          return jsonResponse(200, { event: updated });
        }

        // DELETE /events/:id
        if (method === 'DELETE' && action === '') {
          assertCanWriteEvents(permCtx);
          const deleted = await repo.deleteEvent(eventId, scopeType, scopeId);
          if (!deleted) {
            return jsonResponse(404, { fehler: 'Termin nicht gefunden.' });
          }
          await ctx.metrics?.increment('calendar.event.deleted', 1);
          return jsonResponse(200, { deleted: true });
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

      const events =
        feed.ownerScopeType === 'space'
          ? await repo.listSpaceEvents(feed.ownerScopeId)
          : await repo.listUserAggregatedEvents(
              feed.ownerScopeId,
              persistedSpaceIds,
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
});

export const backendPlugin = calendarBackendPlugin;
export { manifest };
export default backendPlugin;
