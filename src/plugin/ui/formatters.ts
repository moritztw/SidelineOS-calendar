import type {
  CalendarEventCategory,
  CalendarEventStatus,
  MemberSpaceContext,
} from '../sdk-types';

export const CATEGORY_LABELS_DE: Record<CalendarEventCategory, string> = {
  match: 'Spiel',
  training: 'Training',
  meeting: 'Besprechung',
  tournament: 'Turnier',
  general: 'Allgemein',
};

export const STATUS_LABELS_DE: Record<CalendarEventStatus, string> = {
  SCHEDULED: 'Geplant',
  TENTATIVE: 'Vorläufig',
  CANCELLED: 'Abgesagt',
};

export const ROLE_LABELS_DE = {
  SPACE_ADMIN: 'Space-Admin',
  STAFF: 'Staff / Trainer',
  MEMBER: 'Mitglied',
  GUEST: 'Gast',
} as const;

export const LIFECYCLE_LABELS_DE = {
  ACTIVE: 'Aktiv',
  ARCHIVED: 'Archiviert (409)',
  LOCKED: 'Gesperrt (423)',
} as const;

export function formatTimeRangeDe(
  startIso: string,
  endIso: string,
  allDay: boolean,
): string {
  if (allDay) return 'Ganztägig';
  const start = new Date(startIso);
  const end = new Date(endIso);
  const fmt = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function formatDayHeadingDe(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDateDe(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(iso));
}

export function formatFullDateTimeDe(
  startIso: string,
  endIso: string,
  allDay: boolean,
): string {
  const start = new Date(startIso);
  const datePart = new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(start);
  if (allDay) return `${datePart} · Ganztägig`;
  return `${datePart} · ${formatTimeRangeDe(startIso, endIso, false)}`;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfMondayWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

export function buildMonthGridDays(year: number, monthIndex: number): Date[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const gridStart = startOfMondayWeek(firstOfMonth);
  const days: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  return days;
}

export function resolveEventSpace(
  ownerScopeType: 'user' | 'space',
  ownerScopeId: string,
  memberSpaces: ReadonlyArray<MemberSpaceContext>,
): { label: string; accentColor: string } {
  if (ownerScopeType === 'user') {
    return { label: 'Persönlich', accentColor: '#475569' };
  }
  const match = memberSpaces.find((s) => s.spaceId === ownerScopeId);
  if (match) {
    return { label: match.name, accentColor: match.accentColor };
  }
  return { label: ownerScopeId, accentColor: '#64748B' };
}
