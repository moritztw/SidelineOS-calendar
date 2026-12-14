import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventOccurrence,
  MemberSpaceContext,
  PluginScopeType,
} from '../sdk-types';
import { expandEventOccurrences } from '../backend/rrule';
import {
  buildMonthGridDays,
  formatTimeRangeDe,
  resolveEventSpace,
  startOfMondayWeek,
  toLocalDateKey,
} from './formatters';

interface MonthWeekViewProps {
  mode: 'month' | 'week';
  scopeType: PluginScopeType;
  events: ReadonlyArray<CalendarEvent>;
  grantedEventIds: ReadonlySet<string>;
  memberSpaces: ReadonlyArray<MemberSpaceContext>;
  enabledSpaceFilterIds: ReadonlySet<string>;
  onOpenEvent: (eventId: string) => void;
  onQuickCreateForDate?: (dateIso: string) => void;
}

const WEEKDAY_HEADERS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
const WEEK_HOURS = Array.from({ length: 15 }, (_, idx) => idx + 7); // 07:00 - 21:00

export function MonthWeekView({
  mode,
  scopeType,
  events,
  grantedEventIds,
  memberSpaces,
  enabledSpaceFilterIds,
  onOpenEvent,
  onQuickCreateForDate,
}: MonthWeekViewProps) {
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());

  const monthDays = useMemo(
    () => buildMonthGridDays(anchorDate.getFullYear(), anchorDate.getMonth()),
    [anchorDate],
  );

  const weekDays = useMemo(() => {
    const start = startOfMondayWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const activeRange = useMemo(() => {
    const days = mode === 'month' ? monthDays : weekDays;
    const start = new Date(days[0]);
    start.setHours(0, 0, 0, 0);
    const end = new Date(days[days.length - 1]);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }, [mode, monthDays, weekDays]);

  const occurrencesByDay = useMemo(() => {
    const map = new Map<string, CalendarEventOccurrence[]>();
    for (const ev of events) {
      const spaceKey = ev.ownerScopeType === 'user' ? 'personal' : ev.ownerScopeId;
      if (scopeType === 'user' && !enabledSpaceFilterIds.has(spaceKey)) {
        continue;
      }
      const list = expandEventOccurrences(
        ev,
        activeRange.start,
        activeRange.end,
        grantedEventIds.has(ev.id) ? ev.ownerScopeId : null,
      );
      for (const occ of list) {
        const key = toLocalDateKey(new Date(occ.occurrenceStart));
        const bucket = map.get(key) ?? [];
        bucket.push(occ);
        map.set(key, bucket);
      }
    }
    for (const bucket of map.values()) {
      bucket.sort(
        (a, b) =>
          new Date(a.occurrenceStart).getTime() - new Date(b.occurrenceStart).getTime(),
      );
    }
    return map;
  }, [events, scopeType, enabledSpaceFilterIds, activeRange, grantedEventIds]);

  const handleStep = (delta: number) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (mode === 'month') {
        next.setMonth(prev.getMonth() + delta);
      } else {
        next.setDate(prev.getDate() + delta * 7);
      }
      return next;
    });
  };

  const periodLabel = useMemo(() => {
    if (mode === 'month') {
      return new Intl.DateTimeFormat('de-DE', {
        month: 'long',
        year: 'numeric',
      }).format(anchorDate);
    }
    const first = weekDays[0];
    const last = weekDays[6];
    const fmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short' });
    return `${fmt.format(first)} – ${fmt.format(last)} ${last.getFullYear()}`;
  }, [mode, anchorDate, weekDays]);

  const todayKey = toLocalDateKey(new Date());

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Navigationsleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            aria-label="Zurück"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date())}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Heute
          </button>
          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Weiter"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h3 className="ml-2 text-sm font-semibold text-slate-900 capitalize tabular-nums">
            {periodLabel}
          </h3>
        </div>

        <span className="text-xs text-slate-500">Zeitzone: Europe/Berlin</span>
      </div>

      {mode === 'month' ? (
        <div>
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
            {WEEKDAY_HEADERS.map((label) => (
              <div key={label} className="px-3 py-2 text-left">
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {monthDays.map((day) => {
              const key = toLocalDateKey(day);
              const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
              const isToday = key === todayKey;
              const dayItems = occurrencesByDay.get(key) ?? [];

              return (
                <div
                  key={key}
                  className={`min-h-[116px] p-2 transition-colors ${
                    isCurrentMonth ? 'bg-white' : 'bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => onQuickCreateForDate?.(day.toISOString())}
                      title="Neuen Termin an diesem Tag anlegen"
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-medium tabular-nums cursor-pointer ${
                        isToday
                          ? 'bg-blue-700 text-white'
                          : isCurrentMonth
                            ? 'text-slate-800 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {day.getDate()}
                    </button>
                    {dayItems.length > 0 && (
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {dayItems.length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayItems.slice(0, 3).map((occ) => {
                      const spaceInfo = resolveEventSpace(
                        occ.ownerScopeType,
                        occ.ownerScopeId,
                        memberSpaces,
                      );
                      const cancelled = occ.status === 'CANCELLED';
                      return (
                        <button
                          key={occ.occurrenceId}
                          type="button"
                          onClick={() => onOpenEvent(occ.id)}
                          className="flex w-full items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/90 px-1.5 py-1 text-left text-[11px] hover:border-slate-300 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <span
                            className="h-2 w-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: spaceInfo.accentColor }}
                            aria-hidden="true"
                          />
                          <span
                            className={`truncate font-medium ${
                              cancelled ? 'text-slate-400 line-through' : 'text-slate-800'
                            }`}
                          >
                            {occ.title}
                          </span>
                        </button>
                      );
                    })}
                    {dayItems.length > 3 && (
                      <div className="px-1 text-[11px] font-medium text-slate-500 tabular-nums">
                        +{dayItems.length - 3} weitere
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[780px]">
            {/* Wochen-Kopfzeile */}
            <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-slate-200 bg-slate-50/80">
              <div className="px-2 py-2.5 text-[11px] text-slate-400">Zeit</div>
              {weekDays.map((day, idx) => {
                const key = toLocalDateKey(day);
                const isToday = key === todayKey;
                return (
                  <div
                    key={key}
                    className="border-l border-slate-200/80 px-2.5 py-2 text-left"
                  >
                    <div className="text-[11px] font-medium text-slate-500">
                      {WEEKDAY_HEADERS[idx]}
                    </div>
                    <div
                      className={`mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums ${
                        isToday ? 'bg-blue-700 text-white' : 'text-slate-900'
                      }`}
                    >
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Ganztägig-Zeile */}
            <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-slate-200 bg-slate-50/40">
              <div className="px-2 py-2 text-[11px] text-slate-400">Tag</div>
              {weekDays.map((day) => {
                const key = toLocalDateKey(day);
                const allDayEvents = (occurrencesByDay.get(key) ?? []).filter(
                  (e) => e.allDay,
                );
                return (
                  <div
                    key={key}
                    className="min-h-[34px] border-l border-slate-200/70 p-1 space-y-1"
                  >
                    {allDayEvents.map((occ) => {
                      const spaceInfo = resolveEventSpace(
                        occ.ownerScopeType,
                        occ.ownerScopeId,
                        memberSpaces,
                      );
                      return (
                        <button
                          key={occ.occurrenceId}
                          type="button"
                          onClick={() => onOpenEvent(occ.id)}
                          className="flex w-full items-center gap-1.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-left text-[11px] font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <span
                            className="h-2 w-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: spaceInfo.accentColor }}
                          />
                          <span className="truncate">{occ.title}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Stundenraster 07:00 – 21:00 */}
            <div className="relative grid grid-cols-[64px_repeat(7,1fr)]">
              <div className="divide-y divide-slate-100">
                {WEEK_HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="h-12 px-2 pt-1 font-mono text-[11px] text-slate-400 tabular-nums"
                  >
                    {String(hour).padStart(2, '0')}:00
                  </div>
                ))}
              </div>

              {weekDays.map((day) => {
                const key = toLocalDateKey(day);
                const timedEvents = (occurrencesByDay.get(key) ?? []).filter(
                  (e) => !e.allDay,
                );
                return (
                  <div
                    key={key}
                    className="relative border-l border-slate-100 divide-y divide-slate-100"
                  >
                    {WEEK_HOURS.map((hour) => (
                      <div key={hour} className="h-12" />
                    ))}

                    {timedEvents.map((occ) => {
                      const start = new Date(occ.occurrenceStart);
                      const end = new Date(occ.occurrenceEnd);
                      const startMinutes = start.getHours() * 60 + start.getMinutes();
                      const endMinutes = end.getHours() * 60 + end.getMinutes();
                      const topPx = Math.max(0, ((startMinutes - 7 * 60) / 60) * 48);
                      const heightPx = Math.max(
                        34,
                        ((Math.max(endMinutes - startMinutes, 45)) / 60) * 48,
                      );
                      const spaceInfo = resolveEventSpace(
                        occ.ownerScopeType,
                        occ.ownerScopeId,
                        memberSpaces,
                      );
                      const cancelled = occ.status === 'CANCELLED';

                      return (
                        <button
                          key={occ.occurrenceId}
                          type="button"
                          onClick={() => onOpenEvent(occ.id)}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          className="absolute inset-x-1 overflow-hidden rounded-md border border-slate-200 bg-white px-2 py-1 text-left shadow-xs hover:border-blue-400 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-[2px] shrink-0"
                              style={{ backgroundColor: spaceInfo.accentColor }}
                            />
                            <span
                              className={`truncate text-[11px] font-semibold ${
                                cancelled
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-900'
                              }`}
                            >
                              {occ.title}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500 tabular-nums">
                            {formatTimeRangeDe(
                              occ.occurrenceStart,
                              occ.occurrenceEnd,
                              false,
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
