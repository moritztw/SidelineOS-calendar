import type { CalendarEvent, CalendarEventOccurrence } from '../sdk-types';

export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface ParsedRRule {
  freq: RecurrenceFrequency;
  interval: number;
  byDay: string[];
  count?: number;
  until?: Date;
}

const WEEKDAY_TO_JS: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

const JS_TO_WEEKDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

const WEEKDAY_LABELS_DE: Record<string, string> = {
  MO: 'Mo',
  TU: 'Di',
  WE: 'Mi',
  TH: 'Do',
  FR: 'Fr',
  SA: 'Sa',
  SU: 'So',
};

export function parseRRule(rrule: string | null | undefined): ParsedRRule | null {
  if (!rrule || !rrule.trim()) return null;
  const cleaned = rrule.trim().replace(/^RRULE:/i, '');
  const parts = cleaned.split(';');
  const map = new Map<string, string>();
  for (const part of parts) {
    const [rawKey, rawVal] = part.split('=');
    if (rawKey && rawVal) {
      map.set(rawKey.trim().toUpperCase(), rawVal.trim().toUpperCase());
    }
  }

  const freq = map.get('FREQ');
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') {
    return null;
  }

  const interval = Math.max(1, Number.parseInt(map.get('INTERVAL') ?? '1', 10) || 1);
  const byDay = (map.get('BYDAY') ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter((d) => d in WEEKDAY_TO_JS);

  const countRaw = map.get('COUNT');
  const count = countRaw ? Math.max(1, Number.parseInt(countRaw, 10) || 1) : undefined;

  let until: Date | undefined;
  const untilRaw = map.get('UNTIL');
  if (untilRaw) {
    const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(untilRaw);
    if (match) {
      const [, y, m, d, hh = '23', mm = '59', ss = '59'] = match;
      until = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    }
  }

  return { freq, interval, byDay, count, until };
}

export function buildRRule(params: {
  freq: RecurrenceFrequency | 'NONE';
  interval?: number;
  byDay?: string[];
  count?: number;
}): string | null {
  if (params.freq === 'NONE') return null;
  const segments: string[] = [`FREQ=${params.freq}`];
  if (params.interval && params.interval > 1) {
    segments.push(`INTERVAL=${params.interval}`);
  }
  if (params.freq === 'WEEKLY' && params.byDay && params.byDay.length > 0) {
    segments.push(`BYDAY=${params.byDay.join(',')}`);
  }
  if (params.count && params.count > 0) {
    segments.push(`COUNT=${params.count}`);
  }
  return segments.join(';');
}

export function formatRRuleHumanDe(rrule: string | null | undefined): string {
  const parsed = parseRRule(rrule);
  if (!parsed) return 'Einmalig';

  const every =
    parsed.interval === 1
      ? parsed.freq === 'DAILY'
        ? 'Täglich'
        : parsed.freq === 'WEEKLY'
          ? 'Wöchentlich'
          : 'Monatlich'
      : parsed.freq === 'DAILY'
        ? `Alle ${parsed.interval} Tage`
        : parsed.freq === 'WEEKLY'
          ? `Alle ${parsed.interval} Wochen`
          : `Alle ${parsed.interval} Monate`;

  const days =
    parsed.byDay.length > 0
      ? ` (${parsed.byDay.map((d) => WEEKDAY_LABELS_DE[d] ?? d).join(', ')})`
      : '';

  const limit = parsed.count ? `, ${parsed.count} Termine` : '';
  return `${every}${days}${limit}`;
}

export interface SeriesOccurrenceWindow {
  startsAt: string;
  endsAt: string;
}

/**
 * Erzeugt die konkreten Einzeltermin-Zeitfenster für die persistente
 * Materialisierung einer Terminserie (jeder Termin erhält eine eigene DB-Zeile & ID).
 */
export function generateSeriesOccurrenceDates(
  startsAt: string,
  endsAt: string,
  rrule: string | null | undefined,
  maxDefault = 52,
): SeriesOccurrenceWindow[] {
  const baseStart = new Date(startsAt);
  const baseEnd = new Date(endsAt);
  const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());

  const parsed = parseRRule(rrule);
  if (!parsed) {
    return [{ startsAt: baseStart.toISOString(), endsAt: baseEnd.toISOString() }];
  }

  const maxOccurrences = Math.min(Math.max(1, parsed.count ?? maxDefault), 104);
  const defaultHardEnd = new Date(baseStart);
  defaultHardEnd.setFullYear(defaultHardEnd.getFullYear() + 2);
  const hardEnd = parsed.until && parsed.until < defaultHardEnd ? parsed.until : defaultHardEnd;

  const windows: SeriesOccurrenceWindow[] = [];

  if (parsed.freq === 'WEEKLY') {
    const activeDays =
      parsed.byDay.length > 0
        ? parsed.byDay.map((d) => WEEKDAY_TO_JS[d])
        : [baseStart.getDay()];

    const cursorWeekStart = new Date(baseStart);
    const dayOffset = (cursorWeekStart.getDay() + 6) % 7;
    cursorWeekStart.setDate(cursorWeekStart.getDate() - dayOffset);

    let weekGuard = 0;
    while (windows.length < maxOccurrences && weekGuard < 200) {
      weekGuard += 1;
      for (let d = 0; d < 7; d += 1) {
        const candidate = new Date(cursorWeekStart);
        candidate.setDate(cursorWeekStart.getDate() + d);
        candidate.setHours(
          baseStart.getHours(),
          baseStart.getMinutes(),
          baseStart.getSeconds(),
          baseStart.getMilliseconds(),
        );

        if (candidate < baseStart) continue;
        if (!activeDays.includes(candidate.getDay())) continue;
        if (candidate > hardEnd) {
          weekGuard = 999;
          break;
        }

        const candidateEnd = new Date(candidate.getTime() + durationMs);
        windows.push({
          startsAt: candidate.toISOString(),
          endsAt: candidateEnd.toISOString(),
        });
        if (windows.length >= maxOccurrences) break;
      }
      cursorWeekStart.setDate(cursorWeekStart.getDate() + 7 * parsed.interval);
    }

    return windows.length > 0
      ? windows
      : [{ startsAt: baseStart.toISOString(), endsAt: baseEnd.toISOString() }];
  }

  const cursor = new Date(baseStart);
  let guard = 0;
  while (windows.length < maxOccurrences && guard < 260) {
    guard += 1;
    if (cursor > hardEnd) break;
    const candidateEnd = new Date(cursor.getTime() + durationMs);
    windows.push({
      startsAt: cursor.toISOString(),
      endsAt: candidateEnd.toISOString(),
    });
    if (parsed.freq === 'DAILY') {
      cursor.setDate(cursor.getDate() + parsed.interval);
    } else {
      cursor.setMonth(cursor.getMonth() + parsed.interval);
    }
  }

  return windows.length > 0
    ? windows
    : [{ startsAt: baseStart.toISOString(), endsAt: baseEnd.toISOString() }];
}

/**
 * Expandiert wiederkehrende RFC-5545-Termine sauber innerhalb eines Zielzeitraums.
 * Bereits persistierte Einzeltermine (`seriesMaterialized` oder `recurrenceParentId`)
 * werden nicht erneut virtuell dupliziert.
 */
export function expandEventOccurrences(
  event: CalendarEvent,
  rangeStart: Date,
  rangeEnd: Date,
  grantedViaSpaceId?: string | null,
): CalendarEventOccurrence[] {
  const baseStart = new Date(event.startsAt);
  const baseEnd = new Date(event.endsAt);
  const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());

  if (event.seriesMaterialized || event.recurrenceParentId) {
    if (baseEnd < rangeStart || baseStart > rangeEnd) return [];
    return [
      {
        ...event,
        occurrenceId: event.id,
        occurrenceStart: baseStart.toISOString(),
        occurrenceEnd: baseEnd.toISOString(),
        isRecurringInstance: Boolean(event.recurrenceParentId),
        grantedViaSpaceId: grantedViaSpaceId ?? null,
      },
    ];
  }

  const parsed = parseRRule(event.rrule);
  if (!parsed) {
    if (baseEnd < rangeStart || baseStart > rangeEnd) return [];
    return [
      {
        ...event,
        occurrenceId: event.id,
        occurrenceStart: baseStart.toISOString(),
        occurrenceEnd: baseEnd.toISOString(),
        isRecurringInstance: false,
        grantedViaSpaceId: grantedViaSpaceId ?? null,
      },
    ];
  }

  const results: CalendarEventOccurrence[] = [];
  const maxOccurrences = Math.min(parsed.count ?? 64, 120);
  const hardEnd = parsed.until && parsed.until < rangeEnd ? parsed.until : rangeEnd;

  let produced = 0;

  if (parsed.freq === 'WEEKLY') {
    const activeDays =
      parsed.byDay.length > 0
        ? parsed.byDay.map((d) => WEEKDAY_TO_JS[d])
        : [baseStart.getDay()];

    // Start from Monday of the week of baseStart
    const cursorWeekStart = new Date(baseStart);
    const dayOffset = (cursorWeekStart.getDay() + 6) % 7;
    cursorWeekStart.setDate(cursorWeekStart.getDate() - dayOffset);

    let weekGuard = 0;
    while (produced < maxOccurrences && weekGuard < 150) {
      weekGuard += 1;
      for (let d = 0; d < 7; d += 1) {
        const candidate = new Date(cursorWeekStart);
        candidate.setDate(cursorWeekStart.getDate() + d);
        candidate.setHours(
          baseStart.getHours(),
          baseStart.getMinutes(),
          baseStart.getSeconds(),
          baseStart.getMilliseconds(),
        );

        if (candidate < baseStart) continue;
        if (!activeDays.includes(candidate.getDay())) continue;
        if (candidate > hardEnd) {
          weekGuard = 999;
          break;
        }

        produced += 1;
        const candidateEnd = new Date(candidate.getTime() + durationMs);
        if (candidateEnd >= rangeStart && candidate <= rangeEnd) {
          results.push({
            ...event,
            occurrenceId: `${event.id}::${candidate.toISOString().slice(0, 10)}`,
            occurrenceStart: candidate.toISOString(),
            occurrenceEnd: candidateEnd.toISOString(),
            isRecurringInstance: candidate.getTime() !== baseStart.getTime(),
            grantedViaSpaceId: grantedViaSpaceId ?? null,
          });
        }
        if (produced >= maxOccurrences) break;
      }
      cursorWeekStart.setDate(cursorWeekStart.getDate() + 7 * parsed.interval);
    }

    return results;
  }

  const cursor = new Date(baseStart);
  let guard = 0;
  while (produced < maxOccurrences && guard < 200) {
    guard += 1;
    if (cursor > hardEnd) break;
    produced += 1;
    const candidateEnd = new Date(cursor.getTime() + durationMs);
    if (candidateEnd >= rangeStart && cursor <= rangeEnd) {
      results.push({
        ...event,
        occurrenceId: `${event.id}::${cursor.toISOString().slice(0, 10)}`,
        occurrenceStart: cursor.toISOString(),
        occurrenceEnd: candidateEnd.toISOString(),
        isRecurringInstance: cursor.getTime() !== baseStart.getTime(),
        grantedViaSpaceId: grantedViaSpaceId ?? null,
      });
    }
    if (parsed.freq === 'DAILY') {
      cursor.setDate(cursor.getDate() + parsed.interval);
    } else {
      cursor.setMonth(cursor.getMonth() + parsed.interval);
    }
  }

  return results;
}

export function getWeekdayCodeForDate(date: Date): string {
  return JS_TO_WEEKDAY[date.getDay()];
}
