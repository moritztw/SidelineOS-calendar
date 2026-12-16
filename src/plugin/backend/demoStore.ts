import type {
  CalendarEvent,
  CalendarEventCategory,
  CreateCalendarEventInput,
  GrantRecord,
  IcalFeedRecord,
  MemberSpaceContext,
  PluginScopeType,
  SearchEntityResult,
  UpdateCalendarEventInput,
} from '../sdk-types';
import {
  generateSecureFeedToken,
  serializeEventsToIcs,
} from './ical';
import {
  assertCanManageFeeds,
  assertCanWriteEvents,
  canReadEvents,
  type PermissionCheckContext,
} from './permissions';

export const DEMO_CURRENT_USER = {
  userId: 'usr_coach_moritz',
  displayName: 'Moritz Weber',
  email: 'moritz@sidelineos.de',
};

export const INITIAL_MEMBER_SPACES: MemberSpaceContext[] = [
  {
    spaceId: 'spc_herren_1',
    name: '1. Herren',
    kind: 'team',
    accentColor: '#1D4ED8',
    effectiveRole: 'SPACE_ADMIN',
    lifecycleState: 'ACTIVE',
    tags: ['Regionalliga', 'Senioren'],
    allowMemberEventCreation: false,
  },
  {
    spaceId: 'spc_u19_junioren',
    name: 'U19 Junioren',
    kind: 'team',
    accentColor: '#0F766E',
    effectiveRole: 'STAFF',
    lifecycleState: 'ACTIVE',
    tags: ['Nachwuchs', 'Leistungsbereich'],
    allowMemberEventCreation: false,
  },
  {
    spaceId: 'spc_verein_haupt',
    name: 'SV Nordstern Gesamtverein',
    kind: 'club',
    accentColor: '#B45309',
    effectiveRole: 'MEMBER',
    lifecycleState: 'ACTIVE',
    tags: ['Vorstand', 'Spielplan'],
    allowMemberEventCreation: false,
  },
  {
    spaceId: 'spc_saison_2025',
    name: 'Saison-Archiv 2025/26',
    kind: 'unit',
    accentColor: '#64748B',
    effectiveRole: 'SPACE_ADMIN',
    lifecycleState: 'ARCHIVED',
    tags: ['Archiv'],
    allowMemberEventCreation: false,
  },
];

function makeIsoOffset(dayOffset: number, hour: number, minute: number): string {
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + dayOffset,
    hour,
    minute,
    0,
    0,
  );
  return target.toISOString();
}

export function createSeedEvents(): CalendarEvent[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'evt_match_nordstern_hsv',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Punktspiel: SV Nordstern vs. Eintracht Süd',
      description:
        '14. Spieltag der Regionalliga. Treffpunkt 90 Minuten vor Anpfiff in Kabine 2. Taktikbesprechung & Warm-up gemäß verknüpftem Ablaufplan.',
      location: 'Stadion am Ring · Platz 1',
      category: 'match',
      startsAt: makeIsoOffset(2, 15, 0),
      endsAt: makeIsoOffset(2, 17, 15),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_training_taktik',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Mannschaftstraining · Pressing & Standards',
      description:
        'Schwerpunkt kompaktes Mittelfeldpressing sowie Freistoß-Varianten offensiv/defensiv. GPS-Westen 15 Minuten vorher abholen.',
      location: 'Sportpark Nord · Kunstrasen B',
      category: 'training',
      startsAt: makeIsoOffset(0, 18, 30),
      endsAt: makeIsoOffset(0, 20, 15),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=12',
      recurrenceParentId: null,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_u19_video_session',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_u19_junioren',
      title: 'U19 Videoanalyse & Athletik-Block',
      description:
        'Auswertung der letzten Pokalrunde (Umschaltmomente) im Seminarraum, danach 45 Min. Schnelligkeitszirkel.',
      location: 'Leistungszentrum · Raum 1.04',
      category: 'training',
      startsAt: makeIsoOffset(1, 17, 0),
      endsAt: makeIsoOffset(1, 19, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;COUNT=8',
      recurrenceParentId: null,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_club_turnier',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_verein_haupt',
      title: 'Vereins-Hallenmasters & Jugendtag',
      description:
        'Ganztägiges Hallenturnier aller Abteilungen inklusive Schiedsrichter-Briefing und Vereinsversammlung am Abend.',
      location: 'Sporthalle Mitte',
      category: 'tournament',
      startsAt: makeIsoOffset(5, 9, 0),
      endsAt: makeIsoOffset(5, 19, 0),
      allDay: true,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_vorstand_clara',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_personal_lizenz',
      ownerScopeType: 'user',
      ownerScopeId: DEMO_CURRENT_USER.userId,
      title: 'DFB-B+ Fortbildung: Spielanalyse kompakt',
      description: 'Persönlicher Fortbildungstermin (nur im eigenen User-Scope sichtbar).',
      location: 'Sportschule Barsinghausen / Online',
      category: 'meeting',
      startsAt: makeIsoOffset(3, 10, 0),
      endsAt: makeIsoOffset(3, 12, 30),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      status: 'TENTATIVE',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_herren_testspiel_abgesagt',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Testspiel gegen VfL Ost (Witterungsabsage)',
      description: 'Wegen Platzsperre nach Dauerregen abgesagt. Ersatztermin folgt.',
      location: 'Nebenplatz 3',
      category: 'match',
      startsAt: makeIsoOffset(4, 19, 0),
      endsAt: makeIsoOffset(4, 21, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      status: 'CANCELLED',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_archiv_abschluss',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_saison_2025',
      title: 'Saisonabschluss & Rückblick 2025/26',
      description: 'Archivierter Termin zur Demonstration des 409-Schreibschutzes bei ARCHIVED Spaces.',
      location: 'Vereinsheim Nordstern',
      category: 'meeting',
      startsAt: makeIsoOffset(-10, 18, 0),
      endsAt: makeIsoOffset(-10, 21, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: DEMO_CURRENT_USER.userId,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
  ];
}

export function createSeedFeeds(): IcalFeedRecord[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'feed_herren_public',
      tokenHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      tokenPreview: '9f41a8…7c2e',
      feedToken: '9f41a8c3b2e74d5a10f6e892a34c5d6e7f8091a2b3c47c2e',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      createdBy: DEMO_CURRENT_USER.userId,
      label: '1. Herren Spiel- & Trainingsplan',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'feed_user_personal',
      tokenHash: '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
      tokenPreview: '4b19d2…e01a',
      feedToken: '4b19d2e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3e01a',
      ownerScopeType: 'user',
      ownerScopeId: DEMO_CURRENT_USER.userId,
      createdBy: DEMO_CURRENT_USER.userId,
      label: 'Mein Kalender (Alle Spaces)',
      active: true,
      createdAt: nowIso,
    },
  ];
}

export function createSeedGrants(): GrantRecord[] {
  return [
    {
      id: 'grt_club_turnier_herren',
      entityType: 'event',
      entityId: 'evt_club_turnier',
      sourceSpaceId: 'spc_verein_haupt',
      targetSpaceId: 'spc_herren_1',
      accessLevel: 'READ',
      createdBy: 'usr_vorstand_clara',
      createdAt: new Date().toISOString(),
    },
  ];
}

export interface LocalCalendarStoreState {
  events: CalendarEvent[];
  feeds: IcalFeedRecord[];
  grants: GrantRecord[];
}

const STORAGE_KEY = 'sidelineos_calendar_plugin_v1';

export function loadLocalCalendarState(): LocalCalendarStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        events: createSeedEvents(),
        feeds: createSeedFeeds(),
        grants: createSeedGrants(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalCalendarStoreState>;
    if (!Array.isArray(parsed.events) || parsed.events.length === 0) {
      return {
        events: createSeedEvents(),
        feeds: createSeedFeeds(),
        grants: createSeedGrants(),
      };
    }
    return {
      events: parsed.events,
      feeds: Array.isArray(parsed.feeds) ? parsed.feeds : createSeedFeeds(),
      grants: Array.isArray(parsed.grants) ? parsed.grants : createSeedGrants(),
    };
  } catch {
    return {
      events: createSeedEvents(),
      feeds: createSeedFeeds(),
      grants: createSeedGrants(),
    };
  }
}

export function saveLocalCalendarState(state: LocalCalendarStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted iframe sandboxes
  }
}

export function queryScopedEvents(
  state: LocalCalendarStoreState,
  scopeType: PluginScopeType,
  scopeId: string,
  userId: string,
  memberSpaces: ReadonlyArray<MemberSpaceContext>,
): { events: CalendarEvent[]; grantedIds: Set<string> } {
  const memberSpaceIds = new Set(memberSpaces.map((s) => s.spaceId));
  const grantedIds = new Set(
    state.grants
      .filter((g) =>
        scopeType === 'space'
          ? g.targetSpaceId === scopeId
          : memberSpaceIds.has(g.targetSpaceId),
      )
      .map((g) => g.entityId),
  );

  const events = state.events.filter((ev) => {
    if (scopeType === 'user') {
      if (ev.ownerScopeType === 'user' && ev.ownerScopeId === userId) return true;
      if (ev.ownerScopeType === 'space' && memberSpaceIds.has(ev.ownerScopeId)) return true;
      return grantedIds.has(ev.id);
    }
    if (ev.ownerScopeType === 'space' && ev.ownerScopeId === scopeId) return true;
    return grantedIds.has(ev.id);
  });

  return {
    events: [...events].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    ),
    grantedIds,
  };
}

export function searchLocalEntities(
  state: LocalCalendarStoreState,
  query: string,
  userId: string,
  memberSpaces: ReadonlyArray<MemberSpaceContext>,
): SearchEntityResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const { events } = queryScopedEvents(state, 'user', userId, userId, memberSpaces);
  const spaceMap = new Map(memberSpaces.map((s) => [s.spaceId, s]));

  return events
    .filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q),
    )
    .slice(0, 10)
    .map((ev) => {
      const space = ev.ownerScopeType === 'space' ? spaceMap.get(ev.ownerScopeId) : null;
      const dateStr = new Intl.DateTimeFormat('de-DE', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(ev.startsAt));
      return {
        entityType: 'event',
        entityUri: `sideline://calendar/event/${ev.id}`,
        title: ev.title,
        subtitle: `${dateStr}${ev.location ? ` · ${ev.location}` : ''}`,
        spaceId: space?.spaceId ?? null,
        spaceName: space?.name ?? 'Persönlich',
        accentColor: space?.accentColor ?? '#475569',
        startsAt: ev.startsAt,
      };
    });
}

export async function createLocalFeedWithGuard(
  permCtx: PermissionCheckContext,
  label: string,
): Promise<{ feed: IcalFeedRecord; rawToken: string; feedUrl: string }> {
  assertCanManageFeeds(permCtx);
  const { rawToken, tokenHash, tokenPreview } = await generateSecureFeedToken();
  const feed: IcalFeedRecord = {
    id: `feed_${Date.now().toString(36)}`,
    tokenHash,
    tokenPreview,
    ownerScopeType: permCtx.scopeType,
    ownerScopeId: permCtx.scopeId,
    createdBy: permCtx.currentUserId,
    label: label.trim() || 'Kalender-Abo',
    active: true,
    createdAt: new Date().toISOString(),
  };
  return {
    feed: { ...feed, feedToken: rawToken },
    rawToken,
    feedUrl: `https://alpha.sidelineos.de/api/v3/public/plugins/calendar/ical/${rawToken}.ics`,
  };
}

export function createLocalEventWithGuard(
  permCtx: PermissionCheckContext,
  input: Omit<CreateCalendarEventInput, 'ownerScopeType' | 'ownerScopeId'>,
): CalendarEvent {
  assertCanWriteEvents(permCtx);
  if (new Date(input.endsAt).getTime() < new Date(input.startsAt).getTime()) {
    throw new Error('Endzeitpunkt muss nach dem Startzeitpunkt liegen.');
  }
  const nowIso = new Date().toISOString();
  return {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ownerScopeType: permCtx.scopeType,
    ownerScopeId: permCtx.scopeId,
    title: input.title.trim(),
    description: (input.description ?? '').trim(),
    location: (input.location ?? '').trim(),
    category: (input.category ?? 'general') as CalendarEventCategory,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    allDay: Boolean(input.allDay),
    timezone: input.timezone ?? 'Europe/Berlin',
    rrule: input.rrule ?? null,
    recurrenceParentId: null,
    status: input.status ?? 'SCHEDULED',
    accentColor: input.accentColor ?? null,
    createdBy: permCtx.currentUserId,
    updatedAt: nowIso,
    createdAt: nowIso,
  };
}

export function updateLocalEventWithGuard(
  permCtx: PermissionCheckContext,
  existing: CalendarEvent,
  patch: UpdateCalendarEventInput,
): CalendarEvent {
  assertCanWriteEvents(permCtx);
  const nextStarts = patch.startsAt ?? existing.startsAt;
  const nextEnds = patch.endsAt ?? existing.endsAt;
  if (new Date(nextEnds).getTime() < new Date(nextStarts).getTime()) {
    throw new Error('Endzeitpunkt muss nach dem Startzeitpunkt liegen.');
  }
  return {
    ...existing,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    description:
      patch.description !== undefined ? patch.description.trim() : existing.description,
    location: patch.location !== undefined ? patch.location.trim() : existing.location,
    updatedAt: new Date().toISOString(),
  };
}

export function triggerIcsFileDownload(
  events: ReadonlyArray<CalendarEvent>,
  calendarName: string,
  filename: string,
  permCtx: PermissionCheckContext,
): string {
  if (!canReadEvents(permCtx)) {
    throw new Error('Kein Lesezugriff zum Exportieren der .ics-Datei.');
  }
  const content = serializeEventsToIcs(events, { calendarName });
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return content;
}
