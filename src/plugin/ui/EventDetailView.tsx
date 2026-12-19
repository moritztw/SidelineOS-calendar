import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit3,
  Link2,
  MapPin,
  Repeat,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CalendarEvent,
  GrantRecord,
  MemberSpaceContext,
  RenderEntityAttachmentsOptions,
  RenderEntitySlotsParams,
  SeriesMutationScope,
} from '../sdk-types';
import { formatRRuleHumanDe } from '../backend/rrule';
import {
  CATEGORY_LABELS_DE,
  formatFullDateTimeDe,
  resolveEventSpace,
  STATUS_LABELS_DE,
} from './formatters';

interface EventDetailViewProps {
  event: CalendarEvent;
  memberSpaces: ReadonlyArray<MemberSpaceContext>;
  grants: ReadonlyArray<GrantRecord>;
  canWrite: boolean;
  writeBlockedReason: string | null;
  renderEntitySlots?: (params: RenderEntitySlotsParams) => React.ReactNode;
  renderEntityAttachments?: (
    options: RenderEntityAttachmentsOptions,
  ) => React.ReactNode;
  onBack: () => void;
  onEdit: () => void;
  onCancelEvent: (scope?: SeriesMutationScope) => void;
  onDeleteEvent: (scope?: SeriesMutationScope) => void;
  onExportIcs: () => void;
  onGrantToSpace: (targetSpaceId: string) => void;
  onRevokeGrant: (grantId: string) => void;
}

export function EventDetailView({
  event,
  memberSpaces,
  grants,
  canWrite,
  writeBlockedReason,
  renderEntitySlots,
  renderEntityAttachments,
  onBack,
  onEdit,
  onCancelEvent,
  onDeleteEvent,
  onExportIcs,
  onGrantToSpace,
  onRevokeGrant,
}: EventDetailViewProps) {
  const [copiedUri, setCopiedUri] = useState(false);
  const [selectedShareSpace, setSelectedShareSpace] = useState<string>('');
  const [pendingSeriesAction, setPendingSeriesAction] = useState<'cancel' | 'delete' | null>(
    null,
  );

  const isPartOfSeries = Boolean(event.rrule || event.recurrenceParentId);
  const entityUri = `sideline://calendar/event/${event.id}`;
  const eventSpaceId =
    event.ownerScopeType === 'space' ? event.ownerScopeId : undefined;
  const spaceInfo = resolveEventSpace(
    event.ownerScopeType,
    event.ownerScopeId,
    memberSpaces,
  );

  const eventGrants = grants.filter((g) => g.entityId === event.id);
  const shareableTargetSpaces = memberSpaces.filter(
    (s) =>
      s.spaceId !== event.ownerScopeId &&
      !eventGrants.some((g) => g.targetSpaceId === s.spaceId),
  );

  const handleCopyUri = () => {
    void navigator.clipboard?.writeText(entityUri);
    setCopiedUri(true);
    window.setTimeout(() => setCopiedUri(false), 1800);
  };

  // Gemeinsamer Entity-Slot-Kontext (Säule 2: Kontext-Funktionen nach Region)
  const baseSlotParams: Omit<RenderEntitySlotsParams, 'region'> = {
    entityType: 'event',
    entityUri,
    entityId: event.id,
    entityTitle: event.title,
    ...(eventSpaceId ? { spaceId: eventSpaceId } : {}),
    entityMeta: {
      eventId: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      location: event.location,
      status: event.status,
      spaceId: eventSpaceId ?? null,
      category: event.category,
      allDay: event.allDay,
      rrule: event.rrule,
      recurrenceParentId: event.recurrenceParentId,
    },
  };

  const headerActionSlots = renderEntitySlots?.({
    ...baseSlotParams,
    region: 'header-action',
  });
  const badgeSlots = renderEntitySlots?.({
    ...baseSlotParams,
    region: 'badge',
  });
  const sidebarSlots = renderEntitySlots?.({
    ...baseSlotParams,
    region: 'sidebar',
  });
  const panelSlots = renderEntitySlots?.({
    ...baseSlotParams,
    region: 'panel',
  });
  const tabSlots = renderEntitySlots?.({
    ...baseSlotParams,
    region: 'tab',
  });

  // Säule 1: Einheitlicher Anhangs-Bereich über Core (`core.entity_links`)
  const attachmentsSection = renderEntityAttachments?.({
    sourceUri: entityUri,
    ...(eventSpaceId ? { spaceId: eventSpaceId } : {}),
    title: 'Anhänge',
    addButtonLabel: 'Anhang hinzufügen',
    allowedKinds: ['item'],
    editable: canWrite,
  });

  const hasSidebar = Boolean(sidebarSlots);

  return (
    <div className="sl-p-calendar-stack-lg">
      <div className="sl-p-calendar-header">
        <button
          type="button"
          onClick={onBack}
          className="sl-btn-ghost"
        >
          <ArrowLeft className="h-4 w-4" />
          Zurück zum Kalender
        </button>

        <div className="sl-p-calendar-header-actions">
          {headerActionSlots && (
            <div className="sl-p-calendar-slot-row">{headerActionSlots}</div>
          )}

          <button
            type="button"
            onClick={onExportIcs}
            className="sl-btn-secondary py-1.5 px-3 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            .ics laden
          </button>

          {canWrite && (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="sl-btn-secondary py-1.5 px-3 text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Bearbeiten
              </button>
              {event.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() =>
                    isPartOfSeries
                      ? setPendingSeriesAction((curr) =>
                          curr === 'cancel' ? null : 'cancel',
                        )
                      : onCancelEvent('single')
                  }
                  className="sl-btn-secondary py-1.5 px-3 text-xs"
                  style={{ color: 'var(--sl-warning, #b45309)' }}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Absagen
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  isPartOfSeries
                    ? setPendingSeriesAction((curr) =>
                        curr === 'delete' ? null : 'delete',
                      )
                    : onDeleteEvent('single')
                }
                className="sl-btn-secondary py-1.5 px-3 text-xs"
                style={{ color: 'var(--sl-danger, #b91c1c)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Löschen
              </button>
            </>
          )}
        </div>
      </div>

      {pendingSeriesAction && isPartOfSeries && canWrite && (
        <div className="sl-p-calendar-series-bar" role="region" aria-label="Serienaktion wählen">
          <p className="text-xs font-medium text-sl-heading">
            {pendingSeriesAction === 'cancel'
              ? 'Welchen Teil der Terminserie möchtest du absagen?'
              : 'Welchen Teil der Terminserie möchtest du entfernen?'}
          </p>
          <div className="sl-p-calendar-header-actions">
            <button
              type="button"
              onClick={() => {
                const action = pendingSeriesAction;
                setPendingSeriesAction(null);
                if (action === 'cancel') onCancelEvent('single');
                else onDeleteEvent('single');
              }}
              className="sl-btn-secondary py-1 px-2.5 text-xs"
            >
              Nur diesen Termin
            </button>
            <button
              type="button"
              onClick={() => {
                const action = pendingSeriesAction;
                setPendingSeriesAction(null);
                if (action === 'cancel') onCancelEvent('future');
                else onDeleteEvent('future');
              }}
              className="sl-btn-secondary py-1 px-2.5 text-xs"
            >
              Ab diesem Termin
            </button>
            <button
              type="button"
              onClick={() => {
                const action = pendingSeriesAction;
                setPendingSeriesAction(null);
                if (action === 'cancel') onCancelEvent('all');
                else onDeleteEvent('all');
              }}
              className="sl-btn-secondary py-1 px-2.5 text-xs"
              style={{
                color:
                  pendingSeriesAction === 'delete'
                    ? 'var(--sl-danger, #b91c1c)'
                    : 'var(--sl-warning, #b45309)',
              }}
            >
              Ganze Serie
            </button>
            <button
              type="button"
              onClick={() => setPendingSeriesAction(null)}
              className="sl-btn-ghost py-1 px-2 text-xs"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {writeBlockedReason && (
        <div className="sl-p-calendar-alert">
          {writeBlockedReason}
        </div>
      )}

      <div
        className={
          hasSidebar
            ? 'sl-p-calendar-detail-layout'
            : 'sl-p-calendar-stack-lg'
        }
      >
        <div className="sl-p-calendar-stack-lg min-w-0">
          <article className="sl-panel p-6 sl-p-calendar-stack-md">
            <div className="space-y-2">
              <div className="sl-p-calendar-inline-meta text-xs text-sl-muted">
                <span className="inline-flex items-center gap-1.5 font-medium text-sl-text">
                  <span
                    className="sl-p-calendar-swatch-md"
                    style={{ backgroundColor: spaceInfo.accentColor }}
                  />
                  {spaceInfo.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS_DE[event.category]}</span>
                <span aria-hidden="true">·</span>
                <span
                  style={{
                    fontWeight: 500,
                    color:
                      event.status === 'CANCELLED'
                        ? 'var(--sl-danger, #b91c1c)'
                        : event.status === 'TENTATIVE'
                          ? 'var(--sl-warning, #b45309)'
                          : 'var(--sl-success, #15803d)',
                  }}
                >
                  {STATUS_LABELS_DE[event.status]}
                </span>
                {badgeSlots && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="sl-p-calendar-slot-row">{badgeSlots}</span>
                  </>
                )}
              </div>

              <h1
                className={`font-display text-2xl font-semibold tracking-tight ${
                  event.status === 'CANCELLED'
                    ? 'text-sl-subtle line-through'
                    : 'text-sl-heading'
                }`}
              >
                {event.title}
              </h1>
            </div>

            <dl className="sl-p-calendar-meta-grid text-sm">
              <div>
                <dt className="text-xs text-sl-muted">Zeitraum ({event.timezone})</dt>
                <dd className="mt-1 font-medium text-sl-heading tabular-nums">
                  {formatFullDateTimeDe(event.startsAt, event.endsAt, event.allDay)}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-sl-muted">Ort</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-medium text-sl-heading">
                  <MapPin className="h-3.5 w-3.5 text-sl-subtle shrink-0" />
                  <span>{event.location || 'Kein Ort hinterlegt'}</span>
                </dd>
              </div>

              <div>
                <dt className="text-xs text-sl-muted">Wiederholung</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-medium text-sl-heading">
                  <Repeat className="h-3.5 w-3.5 text-sl-subtle shrink-0" />
                  <span>
                    {formatRRuleHumanDe(event.rrule)}
                    {isPartOfSeries ? ' (Einzeltermin)' : ''}
                  </span>
                </dd>
              </div>
            </dl>

            {event.description && (
              <div>
                <h2 className="text-xs font-medium text-sl-muted">Beschreibung</h2>
                <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-sl-text whitespace-pre-line">
                  {event.description}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-sl-border pt-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2 text-xs text-sl-muted min-w-0">
                <Link2 className="h-3.5 w-3.5 text-sl-subtle shrink-0" />
                <span className="shrink-0">Direktlink:</span>
                <code className="truncate rounded bg-sl-surface-2 px-2 py-0.5 font-mono text-xs text-sl-text">
                  {entityUri}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUri}
                  className="sl-btn-ghost py-1 px-2 text-xs text-sl-accent"
                >
                  {copiedUri ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedUri ? 'Kopiert' : 'Kopieren'}
                </button>
              </div>

              {event.ownerScopeType === 'space' && (
                <div className="flex flex-wrap items-center gap-2">
                  {eventGrants.map((grant) => {
                    const target = memberSpaces.find(
                      (s) => s.spaceId === grant.targetSpaceId,
                    );
                    return (
                      <span
                        key={grant.id}
                        className="inline-flex items-center gap-1.5 text-xs text-sl-muted"
                      >
                        <Share2 className="h-3 w-3 text-sl-subtle" />
                        Freigegeben für {target?.name ?? grant.targetSpaceId}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => onRevokeGrant(grant.id)}
                            className="hover:underline cursor-pointer"
                            style={{ color: 'var(--sl-danger, #b91c1c)' }}
                          >
                            (entfernen)
                          </button>
                        )}
                      </span>
                    );
                  })}

                  {canWrite && shareableTargetSpaces.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedShareSpace}
                        onChange={(e) => setSelectedShareSpace(e.target.value)}
                        className="sl-input sl-p-calendar-select-auto"
                      >
                        <option value="">Für Bereich freigeben…</option>
                        {shareableTargetSpaces.map((s) => (
                          <option key={s.spaceId} value={s.spaceId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      {selectedShareSpace && (
                        <button
                          type="button"
                          onClick={() => {
                            onGrantToSpace(selectedShareSpace);
                            setSelectedShareSpace('');
                          }}
                          className="sl-btn-primary py-1 px-2.5 text-xs"
                        >
                          Freigeben
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </article>

          {attachmentsSection}

          {panelSlots}

          {tabSlots}
        </div>

        {hasSidebar && (
          <aside className="sl-p-calendar-detail-sidebar sl-p-calendar-stack-md">
            {sidebarSlots}
          </aside>
        )}
      </div>
    </div>
  );
}
