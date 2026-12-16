import type {
  CalendarEvent,
  CreateCalendarEventInput,
  IcalFeedRecord,
  PluginBackendKontext,
  PluginSearchResultItem,
  ScopeTyp,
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
  type PermissionCheckContext,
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
  createEvent: (
    input: Omit<CreateCalendarEventInput, 'ownerScopeType' | 'ownerScopeId'>,
  ) => Promise<CalendarEvent>;
  updateEvent: (eventId: string, patch: UpdateCalendarEventInput) => Promise<CalendarEvent>;
  cancelEvent: (eventId: string, reason?: string) => Promise<CalendarEvent>;
  deleteEvent: (eventId: string) => Promise<void>;
  exportEventIcs: (eventId: string) => Promise<{ filename: string; content: string }>;
  exportScopeIcs: () => Promise<{ filename: string; content: string }>;
  listFeeds: () => Promise<IcalFeedRecord[]>;
  createFeed: (
    label: string,
  ) => Promise<{ feed: IcalFeedRecord; rawToken: string; publicPath: string }>;
  revokeFeed: (feedId: string) => Promise<void>;
  resolvePublicFeedIcs: (
    rawToken: string,
  ) => Promise<{ filename: string; content: string } | null>;
}

/**
 * Programmierbarer Backend-Service-Wrapper auf Basis von `PluginBackendKontext` (SDK v3.0).
 */
export function createCalendarBackend(ctx: PluginBackendKontext): CalendarBackendService {
  const repo = new CalendarRepository(ctx.db);
  const userUuid =
    ctx.user?.id ?? ctx.user?.uuid ?? ctx.user?.userId ?? ctx.activeScope?.userId ?? '';
  const scopeType: ScopeTyp =
    ctx.activeScope?.type === 'space' ? 'space' : 'user';
  const scopeId =
    scopeType === 'space'
      ? ctx.activeScope?.spaceId ?? ctx.space?.id ?? ''
      : userUuid;
  const memberSpaces = ctx.memberSpaces ?? [];
  const currentSpace =
    memberSpaces.find((s) => s.spaceId === scopeId) ?? null;

  const permCtx: PermissionCheckContext = {
    scopeType,
    scopeId,
    currentUserId: userUuid,
    currentSpace,
    effectiveRole: ctx.effectiveRole ?? currentSpace?.effectiveRole ?? null,
    spaceStatus: ctx.space?.status ?? currentSpace?.status ?? null,
    isReadOnly: ctx.isReadOnly,
    lockInfo: ctx.lockInfo ?? null,
  };

  return {
    async listEvents(range) {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(
          403,
          'FORBIDDEN',
          'Kein Lesezugriff auf diesen Kalender-Scope.',
        );
      }
      const grants = ctx.grants
        ? await ctx.grants.listAccessibleForCurrentUser('event')
        : [];
      const grantedEventIds = grants.map((g) => g.resourceId);
      if (scopeType === 'user') {
        const spaceIds = memberSpaces.map((s) => s.spaceId);
        return repo.listUserAggregatedEvents(userUuid, spaceIds, grantedEventIds, range);
      }
      return repo.listSpaceEvents(scopeId, grantedEventIds, range);
    },

    async getEvent(eventId) {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(403, 'FORBIDDEN', 'Kein Lesezugriff auf diesen Termin.');
      }
      const grants = ctx.grants
        ? await ctx.grants.listAccessibleForCurrentUser('event')
        : [];
      return repo.getEventById(eventId, {
        userId: userUuid,
        memberSpaceIds: memberSpaces.map((s) => s.spaceId),
        grantedEventIds: grants.map((g) => g.resourceId),
      });
    },

    async createEvent(input) {
      assertCanWriteEvents(permCtx);
      const created = await repo.createEvent(
        createId('evt'),
        { ...input, ownerScopeType: scopeType, ownerScopeId: scopeId },
        userUuid,
      );
      await ctx.metrics?.increment('calendar.event.created', 1);
      await ctx.notifications?.send({
        title: `Neuer Termin: ${created.title}`,
        body: `${formatDateTimeDe(created.startsAt)}${created.location ? ` · ${created.location}` : ''}`,
        entityUri: `sideline://calendar/event/${created.id}`,
        spaceId: scopeType === 'space' ? scopeId : null,
        category: 'event.created',
      });
      return created;
    },

    async updateEvent(eventId, patch) {
      assertCanWriteEvents(permCtx);
      const updated = await repo.updateEvent(eventId, scopeType, scopeId, patch);
      if (!updated) throw new Error('Termin wurde im aktuellen Scope nicht gefunden.');
      await ctx.metrics?.increment('calendar.event.updated', 1);
      await ctx.notifications?.send({
        title: `Termin aktualisiert: ${updated.title}`,
        body: `${formatDateTimeDe(updated.startsAt)}${updated.location ? ` · ${updated.location}` : ''}`,
        entityUri: `sideline://calendar/event/${updated.id}`,
        spaceId: scopeType === 'space' ? scopeId : null,
        category: 'event.updated',
      });
      return updated;
    },

    async cancelEvent(eventId, reason) {
      assertCanWriteEvents(permCtx);
      const cancelled = await repo.updateEvent(eventId, scopeType, scopeId, {
        status: 'CANCELLED',
      });
      if (!cancelled) throw new Error('Termin wurde im aktuellen Scope nicht gefunden.');
      await ctx.metrics?.increment('calendar.event.cancelled', 1);
      await ctx.notifications?.send({
        title: `Termin abgesagt: ${cancelled.title}`,
        body: reason?.trim()
          ? `${formatDateTimeDe(cancelled.startsAt)} · Grund: ${reason.trim()}`
          : `${formatDateTimeDe(cancelled.startsAt)} wurde abgesagt.`,
        entityUri: `sideline://calendar/event/${cancelled.id}`,
        spaceId: scopeType === 'space' ? scopeId : null,
        category: 'event.cancelled',
      });
      return cancelled;
    },

    async deleteEvent(eventId) {
      assertCanWriteEvents(permCtx);
      const deleted = await repo.deleteEvent(eventId, scopeType, scopeId);
      if (!deleted) throw new Error('Termin konnte nicht gelöscht werden.');
      await ctx.metrics?.increment('calendar.event.deleted', 1);
    },

    async exportEventIcs(eventId) {
      const event = await this.getEvent(eventId);
      if (!event) throw new Error('Termin nicht gefunden.');
      await ctx.metrics?.increment('calendar.ical.exported', 1);
      return {
        filename: `${event.id}.ics`,
        content: serializeEventsToIcs([event], { calendarName: event.title }),
      };
    },

    async exportScopeIcs() {
      const events = await this.listEvents();
      const calName =
        scopeType === 'user'
          ? 'SidelineOS – Mein Kalender'
          : `SidelineOS – ${ctx.space?.name ?? scopeId}`;
      await ctx.metrics?.increment('calendar.ical.exported', 1);
      return {
        filename: `sidelineos-${scopeType}-${scopeId}.ics`,
        content: serializeEventsToIcs(events, { calendarName: calName }),
      };
    },

    async listFeeds() {
      if (!canReadEvents(permCtx)) {
        throw new CalendarPermissionError(403, 'FORBIDDEN', 'Kein Zugriff auf iCal-Feeds.');
      }
      return repo.listFeeds(scopeType, scopeId);
    },

    async createFeed(label) {
      assertCanManageFeeds(permCtx);
      const { rawToken, tokenHash, tokenPreview } = await generateSecureFeedToken();
      const feed = await repo.createFeed({
        id: createId('feed'),
        tokenHash,
        ownerScopeType: scopeType,
        ownerScopeId: scopeId,
        createdBy: userUuid,
        label,
      });
      await ctx.metrics?.increment('calendar.feed.created', 1);
      return {
        feed: { ...feed, tokenPreview },
        rawToken,
        publicPath: `/api/v3/public/plugins/calendar/ical/${rawToken}.ics`,
      };
    },

    async revokeFeed(feedId) {
      assertCanManageFeeds(permCtx);
      const revoked = await repo.revokeFeed(feedId, scopeType, scopeId);
      if (!revoked) throw new Error('iCal-Feed wurde nicht gefunden.');
      await ctx.metrics?.increment('calendar.feed.revoked', 1);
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
              memberSpaces.map((s) => s.spaceId),
            );
      await ctx.metrics?.increment('calendar.feed.polled', 1);
      return {
        filename: `${feed.id}.ics`,
        content: serializeEventsToIcs(events, { calendarName: feed.label }),
      };
    },
  };
}

/**
 * Globaler Core-Such-Hook (`⌘K`, 800 ms Timeout, max. 10 Treffer).
 */
export async function searchEntities(
  query: string,
  ctx: PluginBackendKontext,
): Promise<readonly PluginSearchResultItem[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  const repo = new CalendarRepository(ctx.db);
  const userUuid = ctx.user?.uuid ?? ctx.user?.userId ?? '';
  const memberSpaces = ctx.memberSpaces ?? [];
  const grants = ctx.grants
    ? await ctx.grants.listAccessibleForCurrentUser('event')
    : [];

  const matches = await repo.searchEvents(
    cleaned,
    {
      userId: userUuid,
      memberSpaceIds: memberSpaces.map((s) => s.spaceId),
      grantedEventIds: grants.map((g) => g.resourceId),
    },
    10,
  );

  await ctx.metrics?.increment('calendar.search.executed', 1);

  const spaceById = new Map(memberSpaces.map((s) => [s.spaceId, s]));

  return matches.map((ev) => {
    const space = ev.ownerScopeType === 'space' ? spaceById.get(ev.ownerScopeId) : null;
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
}
