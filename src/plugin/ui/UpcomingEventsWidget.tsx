import { ArrowRight, Calendar } from 'lucide-react';
import type {
  CalendarEvent,
  MemberSpaceContext,
  PluginScopeType,
} from '../sdk-types';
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
}

/**
 * Offizielles Start-Hub-Widget `upcoming-events` (`ui:home-widget`) für `/me` und `/spaces/:spaceId`.
 */
export function UpcomingEventsWidget({
  scopeType,
  scopeLabel,
  events,
  memberSpaces,
  onOpenEvent,
  onOpenCalendar,
}: UpcomingEventsWidgetProps) {
  const now = Date.now();
  const upcoming = events
    .filter((ev) => ev.status !== 'CANCELLED' && new Date(ev.endsAt).getTime() >= now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, 5);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Start-Hub Widget · {scopeType === 'user' ? 'Mein Kalender' : scopeLabel}
          </p>
          <h3 className="mt-0.5 text-base font-semibold text-slate-900">Nächste Termine</h3>
        </div>
        <button
          type="button"
          onClick={onOpenCalendar}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Alle öffnen
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {upcoming.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center">
          <Calendar className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Keine anstehenden Termine
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Neue Trainings, Spiele oder Meetings erscheinen hier automatisch.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {upcoming.map((ev) => {
            const spaceInfo = resolveEventSpace(
              ev.ownerScopeType,
              ev.ownerScopeId,
              memberSpaces,
            );
            return (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onOpenEvent(ev.id)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-slate-50/80 -mx-2 px-2 rounded-lg cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: spaceInfo.accentColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium text-slate-900">
                        {ev.title}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                      <span>{formatShortDateDe(ev.startsAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimeRangeDe(ev.startsAt, ev.endsAt, ev.allDay)}</span>
                      {ev.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[200px]">{ev.location}</span>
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
                  <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                    {CATEGORY_LABELS_DE[ev.category]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
