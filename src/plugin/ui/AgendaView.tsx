import { useMemo, useState } from 'react';
import { Calendar, Download, Plus, Repeat, Search } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventOccurrence,
  MemberSpaceContext,
  PluginScopeType,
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
    <div className="space-y-5">
      <div className="sl-panel p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sl-subtle" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Termine, Orte oder Beschreibungen filtern…"
              className="sl-input pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-sl-surface-2 p-1">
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
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-sl-surface text-sl-heading shadow-xs'
                      : 'text-sl-muted hover:text-sl-heading'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 px-2 text-xs text-sl-muted cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-sl-border-strong"
              />
              Abgesagte anzeigen
            </label>
          </div>
        </div>

        {scopeType === 'user' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-sl-border pt-3">
            <span className="text-xs font-medium text-sl-muted">Bereiche:</span>
            <label className="inline-flex items-center gap-2 text-xs text-sl-text cursor-pointer">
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
                className="inline-flex items-center gap-2 text-xs text-sl-text cursor-pointer"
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
        <div className="space-y-6">
          {groupedByDay.map(([dayKey, group]) => {
            const isToday = dayKey === toLocalDateKey(new Date());
            return (
              <section key={dayKey} className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                  <h3 className="text-sm font-semibold text-sl-heading">
                    {formatDayHeadingDe(group.date)}
                    {isToday && (
                      <span className="ml-2 text-xs font-medium text-sl-accent">Heute</span>
                    )}
                  </h3>
                  <span className="text-xs text-sl-subtle tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'Termin' : 'Termine'}
                  </span>
                </div>

                <div className="sl-panel divide-y divide-sl-border">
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
                        className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-sl-hover sm:flex-row sm:items-center sm:justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenEvent(occ.id)}
                          className="flex min-w-0 flex-1 items-start gap-4 text-left cursor-pointer"
                        >
                          <div className="w-28 shrink-0 pt-0.5 font-mono text-xs text-sl-muted tabular-nums">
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

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-sl-muted">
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

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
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
