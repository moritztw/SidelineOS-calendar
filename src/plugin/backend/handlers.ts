import type {
  CalendarBackendContext,
  CalendarEvent,
  CreateCalendarEventInput,
  IcalFeedRecord,
  SearchEntityResult,
  UpdateCalendarEventInput,
} from '../sdk-types';
import {
  generateSecureFeedToken,
  hashFeedToken,
  serializeEventsToIcs,
} from './ical';
import {
  assertCanManageFeeds,
  assertCanWriteEvents,
  CalendarPermissionError,
  canReadEvents,
} from './permissions';
import { CalendarRepository } from './repository';

function createId(prefix: string): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function formatDateTimeDe(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(iso));
}

export interface CalendarBackendService {
  listEvents: (range?: { from?: string; to?: string }) => Promise<CalendarEvent[]>;
  getEvent: (eventId: string) => Promise<CalendarEvent | null>;
  createEvent: (input: Omit<CreateCalendarEventInput, 'ownerScopeType' | 'ownerScopeId'>) => Promise<CalendarEvent>;
  updateEvent: (eventId: string, patch: UpdateCalendarEventInput) => Promise<CalendarEvent>;
  cancelEvent: (eventId: string, reason?: string) => Promise<CalendarEvent>;
  deleteEvent: (eventId: string) => Promise<void>;
  exportEventIcs: (eventId: string) => Promise<{ filename: string; content: string }>;
  exportScopeIcs: () => Promise<{ filename: string; content: string }>;
  listFeeds: () => Promise<IcalFeedRecord[]>;
  createFeed: (label: string) => Promise<{ feed: IcalFeedRecord; rawToken: string; feedUrl: string }>;
  revokeFeed: (feedId: string) => Promise<void>;
  resolvePublicFeedIcs: (rawToken: string) => Promise<{ filename: string; content: string } | null>;
}

/**
 * Kern-Backend-Service für `SidelineOS-calendar`.
 * Erzwingt Mandantentrennung, Rollen- & Lifecycle-Schutz (403/409/423),
 * sendet Benachrichtigungen über `ctx.notifications.send` und emittiert
 * Metriken über `ctx.metrics.increment`.
 */
export function createCalendarBackend(ctx: CalendarBackendContext): CalendarBackendService {
  const repo = new CalendarRepository(ctx.db);
  const permCtx = {
    scopeType: ctx.scopeType,
    scopeId: ctx.scopeId,
    currentUserId: ctx.currentUser.userId,
    currentSpace: ctx.currentSpace,
  };

  return {
    async listEvents(range) {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(403, 'FORBIDDEN', 'Kein Lesezugriff auf diesen Kalender-Scope.');
      }
      const grantedEventIds = await ctx.grants.listAccessibleForCurrentUser('event');
      if (ctx.scopeType === 'user') {
        const spaceIds = ctx.memberSpaces.map((s) => s.spaceId);
        return repo.listUserAggregatedEvents(
          ctx.currentUser.userId,
          spaceIds,
          grantedEventIds,
          range,
        );
      }
      return repo.listSpaceEvents(ctx.scopeId, grantedEventIds, range);
    },

    async getEvent(eventId) {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(403, 'FORBIDDEN', 'Kein Lesezugriff auf diesen Termin.');
      }
      const grantedEventIds = await ctx.grants.listAccessibleForCurrentUser('event');
      return repo.getEventById(eventId, {
        userId: ctx.currentUser.userId,
        memberSpaceIds: ctx.memberSpaces.map((s) => s.spaceId),
        grantedEventIds,
      });
    },

    async createEvent(input) {
      assertCanWriteEvents(permCtx);
      const created = await repo.createEvent(
        createId('evt'),
        {
          ...input,
          ownerScopeType: ctx.scopeType,
          ownerScopeId: ctx.scopeId,
        },
        ctx.currentUser.userId,
      );

      ctx.metrics.increment('calendar.event.created', {
        scopeType: ctx.scopeType,
        category: created.category,
        recurring: Boolean(created.rrule),
      });

      await ctx.notifications.send({
        scopeType: ctx.scopeType,
        scopeId: ctx.scopeId,
        title: `Neuer Termin: ${created.title}`,
        body: `${formatDateTimeDe(created.startsAt)}${created.location ? ` · ${created.location}` : ''}`,
        entityUri: `sideline://calendar/event/${created.id}`,
        category: 'event.created',
      });

      return created;
    },

    async updateEvent(eventId, patch) {
      assertCanWriteEvents(permCtx);
      const updated = await repo.updateEvent(eventId, ctx.scopeType, ctx.scopeId, patch);
      if (!updated) {
        throw new Error('Termin wurde im aktuellen Scope nicht gefunden.');
      }

      ctx.metrics.increment('calendar.event.updated', {
        scopeType: ctx.scopeType,
        status: updated.status,
      });

      await ctx.notifications.send({
        scopeType: ctx.scopeType,
        scopeId: ctx.scopeId,
        title: `Termin aktualisiert: ${updated.title}`,
        body: `${formatDateTimeDe(updated.startsAt)}${updated.location ? ` · ${updated.location}` : ''}`,
        entityUri: `sideline://calendar/event/${updated.id}`,
        category: 'event.updated',
      });

      return updated;
    },

    async cancelEvent(eventId, reason) {
      assertCanWriteEvents(permCtx);
      const cancelled = await repo.updateEvent(eventId, ctx.scopeType, ctx.scopeId, {
        status: 'CANCELLED',
      });
      if (!cancelled) {
        throw new Error('Termin wurde im aktuellen Scope nicht gefunden.');
      }

      ctx.metrics.increment('calendar.event.cancelled', {
        scopeType: ctx.scopeType,
      });

      await ctx.notifications.send({
        scopeType: ctx.scopeType,
        scopeId: ctx.scopeId,
        title: `Termin abgesagt: ${cancelled.title}`,
        body: reason?.trim()
          ? `${formatDateTimeDe(cancelled.startsAt)} · Grund: ${reason.trim()}`
          : `${formatDateTimeDe(cancelled.startsAt)} wurde abgesagt.`,
        entityUri: `sideline://calendar/event/${cancelled.id}`,
        category: 'event.cancelled',
      });

      return cancelled;
    },

    async deleteEvent(eventId) {
      assertCanWriteEvents(permCtx);
      const deleted = await repo.deleteEvent(eventId, ctx.scopeType, ctx.scopeId);
      if (!deleted) {
        throw new Error('Termin konnte nicht gelöscht werden.');
      }
      ctx.metrics.increment('calendar.event.deleted', { scopeType: ctx.scopeType });
    },

    async exportEventIcs(eventId) {
      const event = await this.getEvent(eventId);
      if (!event) {
        throw new Error('Termin nicht gefunden.');
      }
      ctx.metrics.increment('calendar.ical.exported', { mode: 'single' });
      const slug = event.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      return {
        filename: `${slug || event.id}.ics`,
        content: serializeEventsToIcs([event], { calendarName: event.title }),
      };
    },

    async exportScopeIcs() {
      const events = await this.listEvents();
      const calName =
        ctx.scopeType === 'user'
          ? `SidelineOS – Mein Kalender (${ctx.currentUser.displayName})`
          : `SidelineOS – ${ctx.currentSpace?.name ?? ctx.scopeId}`;
      ctx.metrics.increment('calendar.ical.exported', {
        mode: 'scope',
        scopeType: ctx.scopeType,
      });
      return {
        filename: `sidelineos-${ctx.scopeType}-${ctx.scopeId}.ics`,
        content: serializeEventsToIcs(events, { calendarName: calName }),
      };
    },

    async listFeeds() {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(403, 'FORBIDDEN', 'Kein Zugriff auf iCal-Feeds.');
      }
      return repo.listFeeds(ctx.scopeType, ctx.scopeId);
    },

    async createFeed(label) {
      assertCanManageFeeds(permCtx);
      const { rawToken, tokenHash, tokenPreview } = await generateSecureFeedToken();
      const feed = await repo.createFeed({
        id: createId('feed'),
        tokenHash,
        ownerScopeType: ctx.scopeType,
        ownerScopeId: ctx.scopeId,
        createdBy: ctx.currentUser.userId,
        label,
      });
      ctx.metrics.increment('calendar.feed.created', { scopeType: ctx.scopeType });
      return {
        feed: { ...feed, tokenPreview },
        rawToken,
        feedUrl: ctx.publicLinks.buildIcalFeedUrl(rawToken),
      };
    },

    async revokeFeed(feedId) {
      assertCanManageFeeds(permCtx);
      const revoked = await repo.revokeFeed(feedId, ctx.scopeType, ctx.scopeId);
      if (!revoked) {
        throw new Error('iCal-Feed wurde nicht gefunden.');
      }
      ctx.metrics.increment('calendar.feed.revoked', { scopeType: ctx.scopeType });
    },

    async resolvePublicFeedIcs(rawToken) {
      const tokenHash = await hashFeedToken(rawToken);
      const feed = await repo.findActiveFeedByTokenHash(tokenHash);
      if (!feed) return null;

      const events =
        feed.ownerScopeType === 'space'
          ? await repo.listSpaceEvents(feed.ownerScopeId)
          : await repo.listUserAggregatedEvents(
              feed.ownerScopeId,
              ctx.memberSpaces.map((s) => s.spaceId),
            );

      ctx.metrics.increment('calendar.feed.polled', { scopeType: feed.ownerScopeType });
      return {
        filename: `${feed.id}.ics`,
        content: serializeEventsToIcs(events, { calendarName: feed.label }),
      };
    },
  };
}

/**
 * Globaler Core-Such-Hook (`⌘K`, 800 ms Timeout, max. 10 Treffer) gemäß Abschnitt 1 & 6.
 */
export async function searchEntities(
  query: string,
  ctx: CalendarBackendContext,
): Promise<SearchEntityResult[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  const repo = new CalendarRepository(ctx.db);
  const grantedEventIds = await ctx.grants.listAccessibleForCurrentUser('event');
  const matches = await repo.searchEvents(
    cleaned,
    {
      userId: ctx.currentUser.userId,
      memberSpaceIds: ctx.memberSpaces.map((s) => s.spaceId),
      grantedEventIds,
    },
    10,
  );

  ctx.metrics.increment('calendar.search.executed', {
    hitCount: matches.length,
  });

  const spaceById = new Map(ctx.memberSpaces.map((s) => [s.spaceId, s]));

  return matches.map((ev) => {
    const space = ev.ownerScopeType === 'space' ? spaceById.get(ev.ownerScopeId) : null;
    return {
      entityType: 'event',
      entityUri: `sideline://calendar/event/${ev.id}`,
      title: ev.title,
      subtitle: `${formatDateTimeDe(ev.startsAt)}${ev.location ? ` · ${ev.location}` : ''}`,
      spaceId: space?.spaceId ?? null,
      spaceName: space?.name ?? 'Persönlich',
      accentColor: space?.accentColor ?? '#475569',
      startsAt: ev.startsAt,
    };
  });
}
