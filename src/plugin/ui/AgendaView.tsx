import React, { useMemo, useState } from 'react';
import { Calendar, Download, Plus, Repeat, Search } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventOccurrence,
  MemberSpaceContext,
  PluginScopeType,
  RenderEntitySlotsParams,
} from '../sdk-types';
import { expandEventOccurrences, formatRRuleHumanDe } from '../backend/rrule';
import {
  CATEGORY_LABELS_DE,
  formatDayHeadingDe,
  formatTimeRangeDe,
  resolveEventSpace,
  STATUS_LABELS_DE,
  toLocalDateKey,
} from './formatters';

interface AgendaViewProps {
  scopeType: PluginScopeType;
  events: ReadonlyArray<CalendarEvent>;
  grantedEventIds: ReadonlySet<string>;
  memberSpaces: ReadonlyArray<MemberSpaceContext>;
  enabledSpaceFilterIds: ReadonlySet<string>;
  onToggleSpaceFilter: (spaceKey: string) => void;
  canWrite: boolean;
  renderEntitySlots?: (params: RenderEntitySlotsParams) => React.ReactNode;
  onOpenEvent: (eventId: string) => void;
  onExportEventIcs: (event: CalendarEvent) => void;
  onCreateEvent: () => void;
}

export function AgendaView({
  scopeType,
  events,
  grantedEventIds,
  memberSpaces,
  enabledSpaceFilterIds,
  onToggleSpaceFilter,
  canWrite,
  renderEntitySlots,
  onOpenEvent,
  onExportEventIcs,
  onCreateEvent,
}: AgendaViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CalendarEventCategory | 'all'>('all');
  const [showCancelled, setShowCancelled] = useState(true);

  const expanded = useMemo(() => {
    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14);
    const rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 45);

    const list: CalendarEventOccurrence[] = [];
    for (const ev of events) {
      const spaceKey =
        ev.ownerScopeType === 'user' ? 'personal' : ev.ownerScopeId;
      if (scopeType === 'user' && !enabledSpaceFilterIds.has(spaceKey)) {
        continue;
      }
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) {
        continue;
      }
      if (!showCancelled && ev.status === 'CANCELLED') {
        continue;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${ev.title} ${ev.location} ${ev.description}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      const occurrences = expandEventOccurrences(
        ev,
        rangeStart,
        rangeEnd,
        grantedEventIds.has(ev.id) ? ev.ownerScopeId : null,
      );
      list.push(...occurrences);
    }

    return list.sort(
      (a, b) =>
        new Date(a.occurrenceStart).getTime() - new Date(b.occurrenceStart).getTime(),
    );
  }, [
    events,
    scopeType,
    enabledSpaceFilterIds,
    categoryFilter,
    showCancelled,
    searchTerm,
    grantedEventIds,
  ]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { date: Date; items: CalendarEventOccurrence[] }>();
    for (const occ of expanded) {
      const startDate = new Date(occ.occurrenceStart);
      const key = toLocalDateKey(startDate);
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(occ);
      } else {
        groups.set(key, { date: startDate, items: [occ] });
      }
    }
    return Array.from(groups.entries());
  }, [expanded]);

  return (
    <div className="sl-p-calendar-stack-lg">
      <div className="sl-panel p-4 sl-p-calendar-stack-sm">
        <div className="sl-p-calendar-filter-top">
          <div className="sl-p-calendar-search-wrap">
            <Search className="sl-p-calendar-search-icon" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Termine, Orte oder Beschreibungen filtern…"
              className="sl-input sl-p-calendar-search-input"
            />
          </div>

          <div className="sl-p-calendar-filter-controls">
            <div className="sl-p-calendar-segmented">
              {(
                [
                  { id: 'all', label: 'Alle' },
                  { id: 'match', label: 'Spiele' },
                  { id: 'training', label: 'Training' },
                  { id: 'meeting', label: 'Meetings' },
                  { id: 'tournament', label: 'Turniere' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`sl-p-calendar-segmented-btn ${
                    categoryFilter === cat.id ? 'sl-p-calendar-segmented-btn-active' : ''
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <label className="sl-p-calendar-check-label sl-p-calendar-check-label-muted">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-sl-border-strong"
              />
              <span>Abgesagte anzeigen</span>
            </label>
          </div>
        </div>

        {scopeType === 'user' && (
          <div className="sl-p-calendar-space-filters">
            <span className="text-xs font-medium text-sl-muted">Bereiche:</span>
            <label className="sl-p-calendar-check-label">
              <input
                type="checkbox"
                checked={enabledSpaceFilterIds.has('personal')}
                onChange={() => onToggleSpaceFilter('personal')}
                className="h-3.5 w-3.5 rounded border-sl-border-strong"
              />
              <span
                className="sl-p-calendar-swatch-md"
                style={{ backgroundColor: '#475569' }}
                aria-hidden="true"
              />
              <span>Persönlich</span>
            </label>
            {memberSpaces.map((space) => (
              <label
                key={space.spaceId}
                className="sl-p-calendar-check-label"
              >
                <input
                  type="checkbox"
                  checked={enabledSpaceFilterIds.has(space.spaceId)}
                  onChange={() => onToggleSpaceFilter(space.spaceId)}
                  className="h-3.5 w-3.5 rounded border-sl-border-strong"
                />
                <span
                  className="sl-p-calendar-swatch-md"
                  style={{ backgroundColor: space.accentColor }}
                  aria-hidden="true"
                />
                <span>{space.name}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {groupedByDay.length === 0 ? (
        <div className="sl-panel px-6 py-12 text-center">
          <Calendar className="mx-auto h-6 w-6 text-sl-subtle" />
          <h3 className="mt-3 text-base font-semibold text-sl-heading">
            Keine Termine im gewählten Filter
          </h3>
          <p className="mt-1 text-sm text-sl-muted">
            Passe die Filterkriterien an oder lege einen neuen Termin an.
          </p>
          {canWrite && (
            <button
              type="button"
              onClick={onCreateEvent}
              className="sl-btn-primary mt-4"
            >
              <Plus className="h-4 w-4" />
              Ersten Termin erstellen
            </button>
          )}
        </div>
      ) : (
        <div className="sl-p-calendar-stack-lg">
          {groupedByDay.map(([dayKey, group]) => {
            const isToday = dayKey === toLocalDateKey(new Date());
            return (
              <section key={dayKey} className="sl-p-calendar-stack-sm">
                <div className="flex items-baseline justify-between px-1">
                  <h3 className="text-sm font-semibold text-sl-heading">
                    {formatDayHeadingDe(group.date)}
                    {isToday && (
                      <span className="sl-p-calendar-today-tag">· Heute</span>
                    )}
                  </h3>
                  <span className="text-xs text-sl-subtle tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'Termin' : 'Termine'}
                  </span>
                </div>

                <div className="sl-panel overflow-hidden">
                  {group.items.map((occ) => {
                    const spaceInfo = resolveEventSpace(
                      occ.ownerScopeType,
                      occ.ownerScopeId,
                      memberSpaces,
                    );
                    const isCancelled = occ.status === 'CANCELLED';

                    return (
                      <div
                        key={occ.occurrenceId}
                        className="sl-p-calendar-agenda-row"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenEvent(occ.id)}
                          className="sl-p-calendar-agenda-main"
                        >
                          <div className="sl-p-calendar-time-col font-mono text-xs text-sl-muted">
                            {formatTimeRangeDe(
                              occ.occurrenceStart,
                              occ.occurrenceEnd,
                              occ.allDay,
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="sl-p-calendar-swatch-md"
                                style={{ backgroundColor: spaceInfo.accentColor }}
                                aria-hidden="true"
                              />
                              <span
                                className={`truncate text-sm font-semibold ${
                                  isCancelled
                                    ? 'text-sl-subtle line-through'
                                    : 'text-sl-heading'
                                }`}
                              >
                                {occ.title}
                              </span>
                            </div>

                            <div className="sl-p-calendar-inline-meta mt-1 text-xs text-sl-muted">
                              <span>{spaceInfo.label}</span>
                              <span aria-hidden="true">·</span>
                              <span>{CATEGORY_LABELS_DE[occ.category]}</span>
                              {occ.location && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{occ.location}</span>
                                </>
                              )}
                              {occ.status !== 'SCHEDULED' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    style={{
                                      color:
                                        occ.status === 'CANCELLED'
                                          ? 'var(--sl-danger, #b91c1c)'
                                          : 'var(--sl-warning, #b45309)',
                                      fontWeight: 500,
                                    }}
                                  >
                                    {STATUS_LABELS_DE[occ.status]}
                                  </span>
                                </>
                              )}
                              {occ.rrule && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-sl-muted">
                                    <Repeat className="h-3 w-3" />
                                    {formatRRuleHumanDe(occ.rrule)}
                                  </span>
                                </>
                              )}
                              {occ.grantedViaSpaceId && scopeType === 'space' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-sl-accent">Freigegeben (Lesend)</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="sl-p-calendar-header-actions shrink-0">
                          {renderEntitySlots && (
                            <div className="sl-p-calendar-slot-row">
                              {renderEntitySlots({
                                entityType: 'event',
                                entityUri: `sideline://calendar/event/${occ.id}`,
                                entityId: occ.id,
                                entityTitle: occ.title,
                                spaceId:
                                  occ.ownerScopeType === 'space'
                                    ? occ.ownerScopeId
                                    : null,
                                region: 'badge',
                                entityMeta: {
                                  eventId: occ.id,
                                  title: occ.title,
                                  startsAt: occ.occurrenceStart,
                                  endsAt: occ.occurrenceEnd,
                                  location: occ.location,
                                  status: occ.status,
                                  spaceId:
                                    occ.ownerScopeType === 'space'
                                      ? occ.ownerScopeId
                                      : null,
                                  category: occ.category,
                                  allDay: occ.allDay,
                                  rrule: occ.rrule,
                                  recurrenceParentId: occ.recurrenceParentId,
                                },
                              })}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => onExportEventIcs(occ)}
                            title="Als .ics-Datei herunterladen"
                            className="sl-btn-secondary py-1.5 px-2.5 text-xs"
                          >
                            <Download className="h-3.5 w-3.5" />
                            .ics
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEvent(occ.id)}
                            className="sl-btn-secondary py-1.5 px-3 text-xs"
                          >
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
