import { useMemo } from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventOccurrence,
  MemberSpaceContext,
  PluginScopeType,
} from '../sdk-types';
import { expandEventOccurrences } from '../backend/rrule';
import {
  CATEGORY_LABELS_DE,
  formatShortDateDe,
  formatTimeRangeDe,
  resolveEventSpace,
} from './formatters';

export interface UpcomingEventsWidgetProps {
  scopeType: PluginScopeType;
  scopeLabel: string;
  events: ReadonlyArray<CalendarEvent>;
  memberSpaces: ReadonlyArray<MemberSpaceContext>;
  onOpenEvent: (eventId: string) => void;
  onOpenCalendar: () => void;
  /** Wenn true (im Core-Pin-Container), entfällt die doppelte äußere Karte & Überschrift. */
  embedded?: boolean;
}

export function UpcomingEventsWidget({
  scopeType,
  scopeLabel,
  events,
  memberSpaces,
  onOpenEvent,
  onOpenCalendar,
  embedded = false,
}: UpcomingEventsWidgetProps) {
  const upcoming = useMemo(() => {
    const nowMs = Date.now();
    const rangeStart = new Date(nowMs);
    const rangeEnd = new Date(nowMs + 120 * 24 * 60 * 60 * 1000);

    const list: CalendarEventOccurrence[] = [];
    for (const ev of events) {
      if (ev.status === 'CANCELLED') continue;
      const occurrences = expandEventOccurrences(ev, rangeStart, rangeEnd);
      for (const occ of occurrences) {
        if (new Date(occ.occurrenceEnd).getTime() >= nowMs) {
          list.push(occ);
        }
      }
    }

    return list
      .sort(
        (a, b) =>
          new Date(a.occurrenceStart).getTime() - new Date(b.occurrenceStart).getTime(),
      )
      .slice(0, 5);
  }, [events]);

  const listContent =
    upcoming.length === 0 ? (
      <div
        className={`${embedded ? '' : 'mt-4 '}rounded-lg border border-dashed border-sl-border p-5 text-center`}
      >
        <Calendar className="mx-auto h-5 w-5 text-sl-subtle" />
        <p className="mt-2 text-sm font-medium text-sl-heading">
          Keine anstehenden Termine
        </p>
        <p className="mt-0.5 text-xs text-sl-muted">
          Neue Trainings, Spiele oder Meetings erscheinen hier automatisch.
        </p>
      </div>
    ) : (
      <ul className={`${embedded ? '' : 'mt-4 '}divide-y divide-sl-border`}>
        {upcoming.map((occ) => {
          const spaceInfo = resolveEventSpace(
            occ.ownerScopeType,
            occ.ownerScopeId,
            memberSpaces,
          );
          return (
            <li key={occ.occurrenceId}>
              <button
                type="button"
                onClick={() => onOpenEvent(occ.id)}
                className="flex w-full items-center justify-between gap-4 py-2.5 text-left transition-colors hover:bg-sl-hover px-2 rounded-lg cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="sl-p-calendar-swatch"
                      style={{ backgroundColor: spaceInfo.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-medium text-sl-heading">
                      {occ.title}
                    </span>
                  </div>
                  <div className="sl-p-calendar-inline-meta mt-0.5 text-xs text-sl-muted tabular-nums">
                    <span>{formatShortDateDe(occ.occurrenceStart)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatTimeRangeDe(
                        occ.occurrenceStart,
                        occ.occurrenceEnd,
                        occ.allDay,
                      )}
                    </span>
                    {occ.location && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate" style={{ maxWidth: '12rem' }}>
                          {occ.location}
                        </span>
                      </>
                    )}
                    {scopeType === 'user' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{spaceInfo.label}</span>
                      </>
                    )}
                  </div>
                </div>
                <span className="text-xs text-sl-subtle whitespace-nowrap shrink-0">
                  {CATEGORY_LABELS_DE[occ.category]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );

  if (embedded) {
    return (
      <div className="sl-p-calendar-embed-upcoming">
        {listContent}
        <div className="sl-p-calendar-embed-upcoming-footer">
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1 text-xs font-medium text-sl-accent whitespace-nowrap shrink-0 cursor-pointer"
          >
            Alle Termine öffnen
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="sl-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-sl-muted">
            {scopeType === 'user' ? 'Mein Kalender' : scopeLabel}
          </p>
          <h3 className="mt-0.5 text-base font-semibold text-sl-heading">
            Nächste Termine
          </h3>
        </div>
        <button
          type="button"
          onClick={onOpenCalendar}
          className="inline-flex items-center gap-1 text-xs font-medium text-sl-accent whitespace-nowrap shrink-0 cursor-pointer"
        >
          Alle öffnen
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {listContent}
    </section>
  );
}
