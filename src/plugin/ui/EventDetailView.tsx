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
  RenderEntitySlotsParams,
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
  renderEntitySlots: (params: RenderEntitySlotsParams) => React.ReactNode;
  onBack: () => void;
  onEdit: () => void;
  onCancelEvent: () => void;
  onDeleteEvent: () => void;
  onExportIcs: () => void;
  onGrantToSpace: (targetSpaceId: string) => void;
  onRevokeGrant: (grantId: string) => void;
}

/**
 * Event-Detail-Hostseite (`/spaces/:spaceId/calendar/event/:eventId`).
 * Rendert die Termin-Stammdaten und bettet direkt darunter
 * `ctx.renderEntitySlots({ entityType: 'event', entityUri: 'sideline://calendar/event/<id>', entityMeta })` ein.
 */
export function EventDetailView({
  event,
  memberSpaces,
  grants,
  canWrite,
  writeBlockedReason,
  renderEntitySlots,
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

  const entityUri = `sideline://calendar/event/${event.id}`;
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

  const renderedSlots = renderEntitySlots({
    entityType: 'event',
    entityUri,
    entityMeta: {
      eventId: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      location: event.location,
      status: event.status,
      spaceId: event.ownerScopeType === 'space' ? event.ownerScopeId : null,
      category: event.category,
      allDay: event.allDay,
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Zurück zum Kalender
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportIcs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            .ics laden
          </button>

          {canWrite && (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Bearbeiten
              </button>
              {event.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={onCancelEvent}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Absagen
                </button>
              )}
              <button
                type="button"
                onClick={onDeleteEvent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Löschen
              </button>
            </>
          )}
        </div>
      </div>

      {writeBlockedReason && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {writeBlockedReason}
        </div>
      )}

      {/* Stammdaten */}
      <article className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: spaceInfo.accentColor }}
              />
              {spaceInfo.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{CATEGORY_LABELS_DE[event.category]}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                event.status === 'CANCELLED'
                  ? 'font-medium text-rose-700'
                  : event.status === 'TENTATIVE'
                    ? 'font-medium text-amber-700'
                    : 'font-medium text-emerald-700'
              }
            >
              {STATUS_LABELS_DE[event.status]}
            </span>
          </div>

          <h1
            className={`text-2xl font-bold tracking-tight ${
              event.status === 'CANCELLED'
                ? 'text-slate-400 line-through'
                : 'text-slate-900'
            }`}
          >
            {event.title}
          </h1>
        </div>

        <dl className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Zeitraum ({event.timezone})</dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">
              {formatFullDateTimeDe(event.startsAt, event.endsAt, event.allDay)}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-500">Ort</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-medium text-slate-900">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{event.location || 'Kein Ort hinterlegt'}</span>
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-500">Wiederholung</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-medium text-slate-900">
              <Repeat className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{formatRRuleHumanDe(event.rrule)}</span>
            </dd>
            {event.rrule && (
              <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                RRULE:{event.rrule}
              </div>
            )}
          </div>
        </dl>

        {event.description && (
          <div>
            <h2 className="text-xs font-medium text-slate-500">Beschreibung</h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {event.description}
            </p>
          </div>
        )}

        {/* Normierte Entity-URI & Space-Freigaben (`ctx.grants`) */}
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
            <Link2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="text-slate-500 shrink-0">Entity-URI:</span>
            <code className="truncate rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-800">
              {entityUri}
            </code>
            <button
              type="button"
              onClick={handleCopyUri}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUri ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedUri ? 'Kopiert' : 'Kopieren'}
            </button>
          </div>

          {event.ownerScopeType === 'space' && (
            <div className="flex flex-wrap items-center gap-2">
              {eventGrants.map((grant) => {
                const target = memberSpaces.find((s) => s.spaceId === grant.targetSpaceId);
                return (
                  <span
                    key={grant.id}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-600"
                  >
                    <Share2 className="h-3 w-3 text-slate-400" />
                    Freigegeben für {target?.name ?? grant.targetSpaceId}
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => onRevokeGrant(grant.id)}
                        className="text-rose-600 hover:underline cursor-pointer"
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
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                  >
                    <option value="">An Space freigeben…</option>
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
                      className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Generische Core Entity-Slots (gibt null zurück, wenn keine aktiven Plugins angedockt sind) */}
      {renderedSlots}
    </div>
  );
}
