import './client.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import manifest from './plugin/manifest';
import {
  definierePlugin,
  type CalendarEvent,
  type CreateCalendarEventInput,
  type GrantRecord,
  type IcalFeedRecord,
  type PluginAnsichtProps,
  type PluginHomeWidgetProps,
  type PluginLaufzeitKontext,
  type ResourceGrantRecord,
} from './plugin/sdk-types';
import {
  canManageFeeds,
  canWriteEvents,
  getLifecycleWriteBlock,
  type PermissionCheckContext,
} from './plugin/backend/permissions';
import { AgendaView } from './plugin/ui/AgendaView';
import { MonthWeekView } from './plugin/ui/MonthWeekView';
import { EventDetailView } from './plugin/ui/EventDetailView';
import { FeedsView } from './plugin/ui/FeedsView';
import { UpcomingEventsWidget } from './plugin/ui/UpcomingEventsWidget';
import { EventFormModal } from './plugin/ui/EventFormModal';
import { LIFECYCLE_LABELS_DE, ROLE_LABELS_DE } from './plugin/ui/formatters';

function getApiBasePath(ctx: PluginLaufzeitKontext): string {
  if (ctx.activeScope.type === 'space' && ctx.activeScope.spaceId) {
    return `/api/v3/plugins/${manifest.id}/spaces/${encodeURIComponent(ctx.activeScope.spaceId)}`;
  }
  return `/api/v3/plugins/${manifest.id}/me`;
}

async function pluginFetch(
  ctx: PluginLaufzeitKontext,
  subPath: string,
  init?: RequestInit,
): Promise<Response> {
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (typeof ctx.apiFetch === 'function') {
    return ctx.apiFetch(normalized, init);
  }
  return fetch(`${getApiBasePath(ctx)}${normalized}`, {
    credentials: 'include',
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
}

function parseActiveView(
  view: string | undefined,
): { mode: 'agenda' | 'week' | 'month' | 'feeds' | 'detail'; eventId: string | null } {
  const cleaned = (view ?? '').replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned === 'agenda') return { mode: 'agenda', eventId: null };
  if (cleaned === 'week') return { mode: 'week', eventId: null };
  if (cleaned === 'month') return { mode: 'month', eventId: null };
  if (cleaned === 'feeds') return { mode: 'feeds', eventId: null };
  const detailMatch = /^event\/(.+)$/.exec(cleaned);
  if (detailMatch) {
    return { mode: 'detail', eventId: decodeURIComponent(detailMatch[1]) };
  }
  return { mode: 'agenda', eventId: null };
}

function mapResourceGrants(
  grants: ReadonlyArray<ResourceGrantRecord>,
  sourceSpaceId: string,
): GrantRecord[] {
  return grants
    .filter((g) => g.granteePrincipal.startsWith('space:'))
    .map((g) => ({
      id: g.id,
      entityType: 'event',
      entityId: g.resourceId,
      sourceSpaceId,
      targetSpaceId: g.granteePrincipal.slice('space:'.length),
      accessLevel: 'READ',
      createdBy: g.grantedBy ?? '',
      createdAt: g.createdAt,
    }));
}

export function HauptAnsicht({ ctx }: PluginAnsichtProps) {
  const scopeType = ctx.activeScope.type;
  const scopeId =
    scopeType === 'space'
      ? ctx.activeScope.spaceId ?? ctx.space?.id ?? ''
      : ctx.user?.uuid ?? ctx.user?.userId ?? 'me';
  const scopeLabel =
    scopeType === 'user' ? 'Mein Kalender' : ctx.space?.name ?? scopeId;

  const parsedInitial = parseActiveView(ctx.activeView ?? ctx.subPath);
  const [localView, setLocalView] = useState<'agenda' | 'week' | 'month' | 'feeds' | 'detail'>(
    parsedInitial.mode,
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    parsedInitial.eventId,
  );

  useEffect(() => {
    const next = parseActiveView(ctx.activeView ?? ctx.subPath);
    setLocalView(next.mode);
    if (next.eventId) setSelectedEventId(next.eventId);
  }, [ctx.activeView, ctx.subPath]);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [grantedEventIds, setGrantedEventIds] = useState<Set<string>>(new Set());
  const [eventGrants, setEventGrants] = useState<GrantRecord[]>([]);
  const [feeds, setFeeds] = useState<IcalFeedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [enabledSpaceFilters, setEnabledSpaceFilters] = useState<Set<string>>(
    () => new Set(['personal', ...ctx.memberSpaces.map((s) => s.spaceId)]),
  );

  useEffect(() => {
    setEnabledSpaceFilters(
      new Set(['personal', ...ctx.memberSpaces.map((s) => s.spaceId)]),
    );
  }, [ctx.memberSpaces]);

  const [formModal, setFormModal] = useState<{
    open: boolean;
    editingEvent: CalendarEvent | null;
    defaultDateIso?: string;
    error: string | null;
  }>({ open: false, editingEvent: null, error: null });

  const currentMemberSpace = useMemo(
    () => ctx.memberSpaces.find((s) => s.spaceId === scopeId) ?? null,
    [ctx.memberSpaces, scopeId],
  );

  const permCtx: PermissionCheckContext = useMemo(
    () => ({
      scopeType,
      scopeId,
      currentUserId: ctx.user?.uuid ?? ctx.user?.userId ?? scopeId,
      currentSpace: currentMemberSpace,
      effectiveRole: ctx.effectiveRole,
      spaceStatus: ctx.space?.status ?? currentMemberSpace?.status ?? null,
      isReadOnly: ctx.isReadOnly,
      lockInfo: ctx.lockInfo ?? null,
    }),
    [scopeType, scopeId, ctx, currentMemberSpace],
  );

  const canWrite = canWriteEvents(permCtx);
  const canManage = canManageFeeds(permCtx);
  const lifecycleBlock =
    scopeType === 'space'
      ? getLifecycleWriteBlock(
          ctx.space?.status ?? currentMemberSpace?.status,
          ctx.lockInfo,
        )
      : null;

  const writeBlockedReason = useMemo(() => {
    if (lifecycleBlock) return lifecycleBlock.message;
    if (ctx.isReadOnly) {
      return 'Dieser Bereich befindet sich im reinen Lesemodus.';
    }
    if (!canWrite && scopeType === 'space' && ctx.effectiveRole) {
      return `Lesemodus: Rolle „${ROLE_LABELS_DE[ctx.effectiveRole]}“ darf in diesem Space keine Termine anlegen oder bearbeiten.`;
    }
    return null;
  }, [lifecycleBlock, ctx.isReadOnly, canWrite, scopeType, ctx.effectiveRole]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [eventsRes, feedsRes] = await Promise.all([
        pluginFetch(ctx, '/events'),
        pluginFetch(ctx, '/feeds'),
      ]);
      if (!eventsRes.ok) {
        const err = (await eventsRes.json().catch(() => ({}))) as { fehler?: string };
        throw new Error(err.fehler ?? `Fehler beim Laden der Termine (${eventsRes.status})`);
      }
      const eventsPayload = (await eventsRes.json()) as {
        events?: CalendarEvent[];
        grantedEventIds?: string[];
      };
      setEvents(eventsPayload.events ?? []);
      setGrantedEventIds(new Set(eventsPayload.grantedEventIds ?? []));

      if (feedsRes.ok) {
        const feedsPayload = (await feedsRes.json()) as { feeds?: IcalFeedRecord[] };
        setFeeds(feedsPayload.feeds ?? []);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Kalenderdaten konnten nicht geladen werden.',
      );
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void loadData();
  }, [loadData, scopeType, scopeId]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  useEffect(() => {
    if (localView !== 'detail' || !selectedEventId) return;
    let active = true;
    void pluginFetch(ctx, `/events/${encodeURIComponent(selectedEventId)}`)
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          event?: CalendarEvent;
          grants?: ResourceGrantRecord[];
        };
        if (data.event && active) {
          setEvents((prev) =>
            prev.some((e) => e.id === data.event!.id)
              ? prev.map((e) => (e.id === data.event!.id ? data.event! : e))
              : [...prev, data.event!],
          );
          if (data.grants) {
            setEventGrants(mapResourceGrants(data.grants, data.event.ownerScopeId));
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ctx, localView, selectedEventId]);

  const navigateView = (next: 'agenda' | 'week' | 'month' | 'feeds') => {
    setLocalView(next);
    setSelectedEventId(null);
    const segment = next === 'agenda' ? '' : next;
    ctx.navigateToView?.(segment);
  };

  const handleOpenEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setLocalView('detail');
    ctx.navigateToView?.(`event/${eventId}`);
  };

  const handleToggleSpaceFilter = (spaceKey: string) => {
    setEnabledSpaceFilters((prev) => {
      const next = new Set(prev);
      if (next.has(spaceKey)) next.delete(spaceKey);
      else next.add(spaceKey);
      return next;
    });
  };

  const handleSaveEvent = async (
    payload: Omit<CreateCalendarEventInput, 'ownerScopeType' | 'ownerScopeId'>,
  ) => {
    try {
      const editing = formModal.editingEvent;
      const res = await pluginFetch(
        ctx,
        editing ? `/events/${encodeURIComponent(editing.id)}` : '/events',
        {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        event?: CalendarEvent;
        fehler?: string;
      };
      if (!res.ok || !data.event) {
        throw new Error(data.fehler ?? `Speichern fehlgeschlagen (${res.status})`);
      }
      setFormModal({ open: false, editingEvent: null, error: null });
      await loadData();
      setStatusNotice(editing ? 'Termin aktualisiert.' : 'Termin erstellt.');
      handleOpenEvent(data.event.id);
    } catch (err) {
      setFormModal((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.',
      }));
    }
  };

  const handleCancelEvent = async () => {
    if (!selectedEvent) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}/cancel`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    if (res.ok) {
      await loadData();
      setStatusNotice('Termin abgesagt.');
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      await loadData();
      navigateView('agenda');
      setStatusNotice('Termin entfernt.');
    }
  };

  const triggerDownloadFromEndpoint = async (subPath: string, fallbackName: string) => {
    const res = await pluginFetch(ctx, subPath);
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCreateFeed = async (label: string) => {
    const res = await pluginFetch(ctx, '/feeds', {
      method: 'POST',
      body: JSON.stringify({ label }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      feed?: IcalFeedRecord;
      rawToken?: string;
      publicPath?: string;
      fehler?: string;
    };
    if (!res.ok || !data.rawToken || !data.publicPath) {
      throw new Error(data.fehler ?? 'Feed konnte nicht erstellt werden.');
    }
    await loadData();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return {
      rawToken: data.rawToken,
      feedUrl: `${origin}${data.publicPath}`,
    };
  };

  const handleRevokeFeed = async (feedId: string) => {
    const res = await pluginFetch(ctx, `/feeds/${encodeURIComponent(feedId)}/revoke`, {
      method: 'POST',
    });
    if (res.ok) {
      await loadData();
      setStatusNotice('iCal-Feed widerrufen.');
    }
  };

  const handleGrantToSpace = async (targetSpaceId: string) => {
    if (!selectedEvent) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}/grants`,
      {
        method: 'POST',
        body: JSON.stringify({ grantee: `space:${targetSpaceId}` }),
      },
    );
    if (res.ok) {
      setStatusNotice('Termin für Space freigegeben.');
      setSelectedEventId(selectedEvent.id);
    }
  };

  const handleRevokeGrant = async (grantId: string) => {
    if (!selectedEvent) return;
    const target = eventGrants.find((g) => g.id === grantId);
    if (!target) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}/grants`,
      {
        method: 'DELETE',
        body: JSON.stringify({ grantee: `space:${target.targetSpaceId}` }),
      },
    );
    if (res.ok) {
      setEventGrants((prev) => prev.filter((g) => g.id !== grantId));
      setStatusNotice('Space-Freigabe entfernt.');
    }
  };

  return (
    <div className="sl-calendar-root space-y-6">
      {localView !== 'detail' && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span>{scopeType === 'user' ? 'Persönlicher Bereich' : 'Space-Kalender'}</span>
              {ctx.effectiveRole && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{ROLE_LABELS_DE[ctx.effectiveRole]}</span>
                </>
              )}
              {ctx.space?.status && ctx.space.status !== 'ACTIVE' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{LIFECYCLE_LABELS_DE[ctx.space.status]}</span>
                </>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {scopeLabel}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              {(
                [
                  { id: 'agenda', label: 'Übersicht' },
                  { id: 'week', label: 'Woche' },
                  { id: 'month', label: 'Monat' },
                  { id: 'feeds', label: 'iCal-Feeds' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateView(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    localView === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                void triggerDownloadFromEndpoint(
                  '/export.ics',
                  `sidelineos-${scopeType}-${scopeId}.ics`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              .ics
            </button>

            <button
              type="button"
              disabled={!canWrite}
              onClick={() =>
                setFormModal({ open: true, editingEvent: null, error: null })
              }
              title={writeBlockedReason ?? 'Neuen Termin anlegen'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Neuer Termin
            </button>
          </div>
        </div>
      )}

      {writeBlockedReason && localView !== 'detail' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {writeBlockedReason}
        </div>
      )}

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {errorMessage}
        </div>
      )}

      {statusNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {statusNotice}
        </div>
      )}

      {loading ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
          <div className="h-12 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-12 w-full animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <>
          {localView === 'agenda' && (
            <AgendaView
              scopeType={scopeType}
              events={events}
              grantedEventIds={grantedEventIds}
              memberSpaces={ctx.memberSpaces}
              enabledSpaceFilterIds={enabledSpaceFilters}
              onToggleSpaceFilter={handleToggleSpaceFilter}
              canWrite={canWrite}
              onOpenEvent={handleOpenEvent}
              onExportEventIcs={(ev) =>
                void triggerDownloadFromEndpoint(
                  `/events/${encodeURIComponent(ev.id)}/export.ics`,
                  `${ev.id}.ics`,
                )
              }
              onCreateEvent={() =>
                setFormModal({ open: true, editingEvent: null, error: null })
              }
            />
          )}

          {(localView === 'month' || localView === 'week') && (
            <MonthWeekView
              mode={localView}
              scopeType={scopeType}
              events={events}
              grantedEventIds={grantedEventIds}
              memberSpaces={ctx.memberSpaces}
              enabledSpaceFilterIds={enabledSpaceFilters}
              onOpenEvent={handleOpenEvent}
              onQuickCreateForDate={
                canWrite
                  ? (dateIso) =>
                      setFormModal({
                        open: true,
                        editingEvent: null,
                        defaultDateIso: dateIso,
                        error: null,
                      })
                  : undefined
              }
            />
          )}

          {localView === 'feeds' && (
            <FeedsView
              scopeType={scopeType}
              scopeLabel={scopeLabel}
              feeds={feeds}
              canManageFeeds={canManage}
              manageBlockedReason={canManage ? null : writeBlockedReason}
              onCreateFeed={handleCreateFeed}
              onRevokeFeed={(id) => void handleRevokeFeed(id)}
              onExportScopeIcs={() =>
                void triggerDownloadFromEndpoint(
                  '/export.ics',
                  `sidelineos-${scopeType}-${scopeId}.ics`,
                )
              }
            />
          )}

          {localView === 'detail' && selectedEvent && (
            <EventDetailView
              event={selectedEvent}
              memberSpaces={ctx.memberSpaces}
              grants={eventGrants}
              canWrite={canWrite}
              writeBlockedReason={canWrite ? null : writeBlockedReason}
              renderEntitySlots={(params) =>
                ctx.renderEntitySlots ? ctx.renderEntitySlots(params) : null
              }
              onBack={() => navigateView('agenda')}
              onEdit={() =>
                setFormModal({
                  open: true,
                  editingEvent: selectedEvent,
                  error: null,
                })
              }
              onCancelEvent={() => void handleCancelEvent()}
              onDeleteEvent={() => void handleDeleteEvent()}
              onExportIcs={() =>
                void triggerDownloadFromEndpoint(
                  `/events/${encodeURIComponent(selectedEvent.id)}/export.ics`,
                  `${selectedEvent.id}.ics`,
                )
              }
              onGrantToSpace={(targetId) => void handleGrantToSpace(targetId)}
              onRevokeGrant={(grantId) => void handleRevokeGrant(grantId)}
            />
          )}
        </>
      )}

      {formModal.open && (
        <EventFormModal
          initialEvent={formModal.editingEvent}
          defaultDateIso={formModal.defaultDateIso}
          scopeLabel={scopeLabel}
          errorMessage={formModal.error}
          onClose={() =>
            setFormModal({ open: false, editingEvent: null, error: null })
          }
          onSubmit={(payload) => void handleSaveEvent(payload)}
        />
      )}
    </div>
  );
}

export function HomeWidget({ ctx }: PluginHomeWidgetProps) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    let active = true;
    void pluginFetch(ctx, '/events')
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as { events?: CalendarEvent[] };
        if (active) setEvents(data.events ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ctx]);

  const scopeLabel =
    ctx.activeScope.type === 'user'
      ? 'Mein Kalender'
      : ctx.space?.name ?? ctx.activeScope.spaceId ?? 'Space';

  return (
    <UpcomingEventsWidget
      scopeType={ctx.activeScope.type}
      scopeLabel={scopeLabel}
      events={events}
      memberSpaces={ctx.memberSpaces}
      onOpenEvent={(eventId) => {
        if (ctx.navigateToUri) {
          ctx.navigateToUri(`sideline://calendar/event/${eventId}`);
        } else {
          ctx.navigateToView?.(`event/${eventId}`);
        }
      }}
      onOpenCalendar={() => ctx.navigateToView?.('')}
    />
  );
}

const calendarFrontendPlugin = definierePlugin({
  manifest,
  HauptAnsicht,
  HomeWidget,
});

export { manifest };
export default calendarFrontendPlugin;
