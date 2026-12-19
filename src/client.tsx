import './client.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import manifest from './plugin/manifest';
import {
  definierePlugin,
  type CalendarEvent,
  type GrantRecord,
  type PluginAnsichtProps,
  type PluginEntityEmbedProps,
  type PluginLaufzeitKontext,
  type ResourceGrantRecord,
  type ScopeTyp,
  type SeriesMutationScope,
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
import { CalendarEntityEmbed } from './plugin/ui/CalendarEntityEmbed';
import {
  EventFormModal,
  type EventFormSubmitPayload,
} from './plugin/ui/EventFormModal';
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
  const headers: Record<string, string> = {};
  if (init?.headers instanceof Headers) {
    init.headers.forEach((value, key) => {
      headers[key] = value;
    });
  } else if (Array.isArray(init?.headers)) {
    for (const [key, value] of init.headers) {
      headers[key] = value;
    }
  } else if (init?.headers) {
    Object.assign(headers, init.headers);
  }
  const hasContentType = Object.keys(headers).some(
    (k) => k.toLowerCase() === 'content-type',
  );
  if (typeof init?.body === 'string' && !hasContentType) {
    headers['Content-Type'] = 'application/json';
  }
  const requestInit: RequestInit = {
    ...init,
    headers,
  };
  if (typeof ctx.apiFetch === 'function') {
    return ctx.apiFetch(normalized, requestInit);
  }
  return fetch(`${getApiBasePath(ctx)}${normalized}`, {
    credentials: 'include',
    ...requestInit,
  });
}

function parseActiveView(
  view: string | undefined,
): {
  mode: 'agenda' | 'week' | 'month' | 'feeds' | 'detail';
  eventId: string | null;
  openNewModal: boolean;
} {
  const cleaned = (view ?? '').replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned === 'agenda') {
    return { mode: 'agenda', eventId: null, openNewModal: false };
  }
  if (cleaned === 'new') {
    return { mode: 'agenda', eventId: null, openNewModal: true };
  }
  if (cleaned === 'week') return { mode: 'week', eventId: null, openNewModal: false };
  if (cleaned === 'month') return { mode: 'month', eventId: null, openNewModal: false };
  if (cleaned === 'feeds') return { mode: 'feeds', eventId: null, openNewModal: false };
  const detailMatch = /^event\/(.+)$/.exec(cleaned);
  if (detailMatch) {
    return {
      mode: 'detail',
      eventId: decodeURIComponent(detailMatch[1]),
      openNewModal: false,
    };
  }
  return { mode: 'agenda', eventId: null, openNewModal: false };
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
  const scopeType: ScopeTyp = ctx.activeScope.type === 'space' ? 'space' : 'user';
  const currentUserId =
    ctx.user?.id ?? ctx.user?.uuid ?? ctx.user?.userId ?? ctx.activeScope.userId ?? 'me';
  const scopeId =
    scopeType === 'space'
      ? ctx.activeScope.spaceId ?? ctx.space?.id ?? ''
      : currentUserId;
  const scopeLabel =
    scopeType === 'user' ? 'Mein Kalender' : ctx.space?.name ?? 'Kalender';

  const rawRoute = ctx.viewSubPath || ctx.activeView || ctx.subPath || '';
  const parsedInitial = parseActiveView(rawRoute);
  const [localView, setLocalView] = useState<'agenda' | 'week' | 'month' | 'feeds' | 'detail'>(
    parsedInitial.mode,
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    parsedInitial.eventId,
  );

  useEffect(() => {
    const next = parseActiveView(ctx.viewSubPath || ctx.activeView || ctx.subPath || '');
    setLocalView(next.mode);
    if (next.eventId) setSelectedEventId(next.eventId);
    if (next.openNewModal && !ctx.isReadOnly) {
      setFormModal({ open: true, editingEvent: null, error: null });
    }
  }, [ctx.viewSubPath, ctx.activeView, ctx.subPath, ctx.isReadOnly]);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [grantedEventIds, setGrantedEventIds] = useState<Set<string>>(new Set());
  const [eventGrants, setEventGrants] = useState<GrantRecord[]>([]);
  const [feedUrl, setFeedUrl] = useState<string | null>(null);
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
      currentUserId,
      currentSpace: currentMemberSpace,
      effectiveRole: ctx.effectiveRole,
      spaceStatus: ctx.space?.status ?? currentMemberSpace?.status ?? null,
      isReadOnly: ctx.isReadOnly,
      lockInfo: ctx.lockInfo ?? null,
    }),
    [scopeType, scopeId, currentUserId, ctx, currentMemberSpace],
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
      return 'Dieser Bereich ist derzeit schreibgeschützt.';
    }
    if (!canWrite && scopeType === 'space' && ctx.effectiveRole) {
      return `Lesemodus: Die Rolle „${ROLE_LABELS_DE[ctx.effectiveRole]}“ darf in diesem Bereich keine Termine bearbeiten.`;
    }
    return null;
  }, [lifecycleBlock, ctx.isReadOnly, canWrite, scopeType, ctx.effectiveRole]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [eventsRes, feedRes] = await Promise.all([
        pluginFetch(ctx, '/events'),
        pluginFetch(ctx, '/feed'),
      ]);
      if (!eventsRes.ok) {
        const err = (await eventsRes.json().catch(() => ({}))) as { fehler?: string };
        throw new Error(err.fehler ?? `Termine konnten nicht geladen werden (${eventsRes.status}).`);
      }
      const eventsPayload = (await eventsRes.json()) as {
        events?: CalendarEvent[];
        grantedEventIds?: string[];
      };
      setEvents(eventsPayload.events ?? []);
      setGrantedEventIds(new Set(eventsPayload.grantedEventIds ?? []));

      if (feedRes.ok) {
        const feedPayload = (await feedRes.json()) as { publicPath?: string | null };
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        setFeedUrl(feedPayload.publicPath ? `${origin}${feedPayload.publicPath}` : null);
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

  const handleSaveEvent = async (payload: EventFormSubmitPayload) => {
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
        seriesCount?: number;
        affectedCount?: number;
        fehler?: string;
      };
      if (!res.ok || !data.event) {
        throw new Error(data.fehler ?? `Speichern fehlgeschlagen (${res.status}).`);
      }
      setFormModal({ open: false, editingEvent: null, error: null });
      await loadData();
      if (editing) {
        setStatusNotice(
          data.affectedCount && data.affectedCount > 1
            ? `${data.affectedCount} Termine der Serie aktualisiert.`
            : 'Termin aktualisiert.',
        );
      } else {
        setStatusNotice(
          data.seriesCount && data.seriesCount > 1
            ? `Terminserie mit ${data.seriesCount} Einzelterminen erstellt.`
            : 'Termin erstellt.',
        );
      }
      handleOpenEvent(data.event.id);
    } catch (err) {
      setFormModal((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.',
      }));
    }
  };

  const handleCancelEvent = async (scope: SeriesMutationScope = 'single') => {
    if (!selectedEvent) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}/cancel`,
      { method: 'POST', body: JSON.stringify({ applyToSeries: scope }) },
    );
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { affectedCount?: number };
      await loadData();
      setStatusNotice(
        data.affectedCount && data.affectedCount > 1
          ? `${data.affectedCount} Termine der Serie abgesagt.`
          : 'Termin abgesagt.',
      );
    }
  };

  const handleDeleteEvent = async (scope: SeriesMutationScope = 'single') => {
    if (!selectedEvent) return;
    const res = await pluginFetch(
      ctx,
      `/events/${encodeURIComponent(selectedEvent.id)}?scope=${encodeURIComponent(scope)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { deletedCount?: number };
      await loadData();
      navigateView('agenda');
      setStatusNotice(
        data.deletedCount && data.deletedCount > 1
          ? `${data.deletedCount} Termine der Serie entfernt.`
          : 'Termin entfernt.',
      );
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

  const handleRotateFeed = async () => {
    const res = await pluginFetch(ctx, '/feed/rotate', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      publicPath?: string | null;
      fehler?: string;
    };
    if (!res.ok || !data.publicPath) {
      throw new Error(data.fehler ?? 'Kalender-Link konnte nicht erneuert werden.');
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    setFeedUrl(`${origin}${data.publicPath}`);
    setStatusNotice('Neuer iCal-Link erzeugt. Der bisherige Link ist ab sofort ungültig.');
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
      setStatusNotice('Termin für ausgewählten Bereich freigegeben.');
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
      setStatusNotice('Freigabe entfernt.');
    }
  };

  return (
    <div className="sl-p-calendar-root sl-p-calendar-stack-lg w-full">
      {localView !== 'detail' && (
        <div className="sl-p-calendar-stack-md">
          <div className="sl-p-calendar-header">
            <div>
              <h1 className="sl-p-calendar-heading font-display text-2xl font-semibold tracking-tight text-sl-heading">
                {scopeLabel}
              </h1>
              <p className="mt-1 text-sm text-sl-muted">
                {scopeType === 'user'
                  ? `Alle persönlichen Termine sowie Termine aus ${ctx.memberSpaces.length} Bereichen.`
                  : [
                      ctx.effectiveRole ? ROLE_LABELS_DE[ctx.effectiveRole] : null,
                      ctx.space?.status && ctx.space.status !== 'ACTIVE'
                        ? LIFECYCLE_LABELS_DE[ctx.space.status]
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Trainings, Spiele und gemeinsame Termine.'}
              </p>
            </div>

            <div className="sl-p-calendar-header-actions">
              <div className="sl-p-calendar-segmented">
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
                    className={`sl-p-calendar-segmented-btn ${
                      localView === tab.id ? 'sl-p-calendar-segmented-btn-active' : ''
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
                className="sl-btn-secondary"
              >
                <Download className="h-3.5 w-3.5" />
                .ics
              </button>

              {!ctx.isReadOnly && (
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() =>
                    setFormModal({ open: true, editingEvent: null, error: null })
                  }
                  title={writeBlockedReason ?? 'Neuen Termin anlegen'}
                  className="sl-btn-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Neuer Termin
                </button>
              )}
            </div>
          </div>
          <hr className="border-sl-border" />
        </div>
      )}

      {writeBlockedReason && localView !== 'detail' && (
        <div className="sl-p-calendar-alert">
          {writeBlockedReason}
        </div>
      )}

      {errorMessage && (
        <div className="sl-p-calendar-alert sl-p-calendar-alert-danger">
          {errorMessage}
        </div>
      )}

      {statusNotice && (
        <div className="sl-p-calendar-alert sl-p-calendar-alert-success">
          {statusNotice}
        </div>
      )}

      {loading ? (
        <div className="sl-panel space-y-3 p-5">
          <div className="h-4 w-48 animate-pulse rounded bg-sl-surface-2" />
          <div className="h-12 w-full animate-pulse rounded bg-sl-surface-2" />
          <div className="h-12 w-full animate-pulse rounded bg-sl-surface-2" />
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
              canWrite={canWrite && !ctx.isReadOnly}
              renderEntitySlots={
                ctx.renderEntitySlots
                  ? (params) => ctx.renderEntitySlots!(params)
                  : undefined
              }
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
                canWrite && !ctx.isReadOnly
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
              feedUrl={feedUrl}
              canRotateFeed={canManage && !ctx.isReadOnly}
              onRotateFeed={handleRotateFeed}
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
              canWrite={canWrite && !ctx.isReadOnly}
              writeBlockedReason={canWrite && !ctx.isReadOnly ? null : writeBlockedReason}
              renderEntitySlots={
                ctx.renderEntitySlots
                  ? (params) => ctx.renderEntitySlots!(params)
                  : undefined
              }
              renderEntityAttachments={
                ctx.renderEntityAttachments
                  ? (options) => ctx.renderEntityAttachments!(options)
                  : undefined
              }
              onBack={() => navigateView('agenda')}
              onEdit={() =>
                setFormModal({
                  open: true,
                  editingEvent: selectedEvent,
                  error: null,
                })
              }
              onCancelEvent={(scope) => void handleCancelEvent(scope)}
              onDeleteEvent={(scope) => void handleDeleteEvent(scope)}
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

export function EntityEmbed(props: PluginEntityEmbedProps) {
  return <CalendarEntityEmbed {...props} />;
}

export const plugin = definierePlugin({
  manifest,
  HauptAnsicht,
  EntityEmbed,
});

export const frontendPlugin = plugin;
export { manifest };
export default plugin;
