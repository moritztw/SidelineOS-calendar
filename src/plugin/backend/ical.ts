import type { CalendarEvent } from '../sdk-types';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function formatAllDayDate(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let cursor = 0;
  chunks.push(line.slice(0, 75));
  cursor = 75;
  while (cursor < line.length) {
    chunks.push(` ${line.slice(cursor, cursor + 74)}`);
    cursor += 74;
  }
  return chunks.join('\r\n');
}

function mapStatusToIcs(status: CalendarEvent['status']): string {
  switch (status) {
    case 'CANCELLED':
      return 'CANCELLED';
    case 'TENTATIVE':
      return 'TENTATIVE';
    default:
      return 'CONFIRMED';
  }
}

/**
 * Erzeugt eine RFC-5545-konforme iCalendar (.ics) Datei für einen einzelnen Termin
 * oder einen vollständigen Space-/User-Abo-Feed.
 */
export function serializeEventsToIcs(
  events: ReadonlyArray<CalendarEvent>,
  options: { calendarName: string; prodId?: string },
): string {
  const nowStamp = formatUtcTimestamp(new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${options.prodId ?? '-//SidelineOS//SidelineOS-calendar 1.0.0//DE'}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(options.calendarName)}`,
    'X-WR-TIMEZONE:Europe/Berlin',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
  ];

  for (const event of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id}@calendar.sidelineos.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatAllDayDate(event.startsAt)}`);
      const endExclusive = new Date(event.endsAt);
      endExclusive.setDate(endExclusive.getDate() + 1);
      lines.push(`DTEND;VALUE=DATE:${formatAllDayDate(endExclusive.toISOString())}`);
    } else {
      lines.push(`DTSTART:${formatUtcTimestamp(event.startsAt)}`);
      lines.push(`DTEND:${formatUtcTimestamp(event.endsAt)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    lines.push(`STATUS:${mapStatusToIcs(event.status)}`);
    lines.push(`CATEGORIES:${escapeIcsText(event.category.toUpperCase())}`);
    lines.push(`URL:sideline://calendar/event/${event.id}`);
    if (event.rrule && !event.seriesMaterialized && !event.recurrenceParentId) {
      lines.push(`RRULE:${event.rrule.replace(/^RRULE:/i, '')}`);
    }
    lines.push(`LAST-MODIFIED:${formatUtcTimestamp(event.updatedAt)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/**
 * Erzeugt einen kryptographisch starken Feed-Token und dessen SHA-256 Hash.
 * Nur der Hash wird in `plugin_calendar.ical_feeds.token_hash` persistiert.
 */
export async function generateSecureFeedToken(): Promise<{
  rawToken: string;
  tokenHash: string;
  tokenPreview: string;
}> {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  const rawToken = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const tokenHash = await hashFeedToken(rawToken);
  return {
    rawToken,
    tokenHash,
    tokenPreview: `${rawToken.slice(0, 6)}…${rawToken.slice(-4)}`,
  };
}

export async function hashFeedToken(rawToken: string): Promise<string> {
  const encoded = new TextEncoder().encode(rawToken);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
