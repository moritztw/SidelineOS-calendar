import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Code2,
  Download,
  LayoutGrid,
  Menu,
  Plus,
  Rss,
  Search,
  User,
  X,
} from 'lucide-react';
import type {
  CalendarEvent,
  EntitySlotEventMeta,
  GrantRecord,
  MemberSpaceContext,
  PluginScopeType,
  SeriesMutationScope,
  SpaceLifecycleState,
  SpaceRole,
} from './plugin/sdk-types';
import {
  createLocalEventSeriesWithGuard,
  createLocalFeedWithGuard,
  deleteLocalEventsWithScope,
  DEMO_CURRENT_USER,
  INITIAL_MEMBER_SPACES,
  loadLocalCalendarState,
  queryScopedEvents,
  saveLocalCalendarState,
  searchLocalEntities,
  triggerIcsFileDownload,
  updateLocalEventsWithScope,
  type LocalCalendarStoreState,
} from './plugin/backend/demoStore';
import {
  canManageFeeds,
  canWriteEvents,
  getLifecycleWriteBlock,
  type PermissionCheckContext,
} from './plugin/backend/permissions';
import { AgendaView } from './plugin/ui/AgendaView';
import { MonthWeekView } from './plugin/ui/MonthWeekView';
import { EventDetailView } from './plugin/ui/EventDetailView';
import { FeedsView } from './plugin/ui/FeedsView';
import {
  EventFormModal,
  type EventFormSubmitPayload,
} from './plugin/ui/EventFormModal';
import {
  COMPANION_SLOTS,
  CoreEntityAttachmentsPreview,
  CoreEntitySlotsHost,
  type CompanionPluginId,
} from './plugin/ui/EntitySlotsHost';
import { CalendarEntityEmbed } from './plugin/ui/CalendarEntityEmbed';
import { LIFECYCLE_LABELS_DE, ROLE_LABELS_DE } from './plugin/ui/formatters';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ContractInspectorModal } from './components/ContractInspectorModal';

type CalendarRoute = 'agenda' | 'week' | 'month' | 'feeds' | 'widget' | 'detail';

export default function App() {
  const [store, setStore] = useState<LocalCalendarStoreState>(() => loadLocalCalendarState());
  const [memberSpaces, setMemberSpaces] = useState<MemberSpaceContext[]>(INITIAL_MEMBER_SPACES);

  const [scopeType, setScopeType] = useState<PluginScopeType>('space');
  const [activeSpaceId, setActiveSpaceId] = useState<string>(INITIAL_MEMBER_SPACES[0].spaceId);
  const [activeRoute, setActiveRoute] = useState<CalendarRoute>('agenda');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [enabledSpaceFilters, setEnabledSpaceFilters] = useState<Set<string>>(
    () => new Set(['personal', ...INITIAL_MEMBER_SPACES.map((s) => s.spaceId)]),
  );
  const [activeCompanionPlugins, setActiveCompanionPlugins] = useState<CompanionPluginId[]>([
    'attendance',
    'timetable',
    'video',
    'tendency',
    'stats',
  ]);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    editingEvent: CalendarEvent | null;
    defaultDateIso?: string;
    error: string | null;
  }>({ open: false, editingEvent: null, error: null });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    saveLocalCalendarState(store);
  }, [store]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const currentSpace = useMemo(
    () =>
      scopeType === 'space'
        ? memberSpaces.find((s) => s.spaceId === activeSpaceId) ?? null
        : null,
    [scopeType, memberSpaces, activeSpaceId],
  );

  const scopeId = scopeType === 'user' ? DEMO_CURRENT_USER.userId : activeSpaceId;
  const scopeLabel =
    scopeType === 'user' ? 'Mein Kalender' : currentSpace?.name ?? activeSpaceId;

  const permCtx: PermissionCheckContext = useMemo(
    () => ({
      scopeType,
      scopeId,
      currentUserId: DEMO_CURRENT_USER.userId,
      currentSpace,
    }),
    [scopeType, scopeId, currentSpace],
  );

  const canWrite = canWriteEvents(permCtx);
  const canManage = canManageFeeds(permCtx);
  const lifecycleBlock =
    scopeType === 'space'
      ? getLifecycleWriteBlock(currentSpace?.lifecycleState)
      : null;

  const writeBlockedReason = useMemo(() => {
    if (lifecycleBlock) return lifecycleBlock.message;
    if (!canWrite && scopeType === 'space' && currentSpace) {
      return `Lesemodus: Rolle „${ROLE_LABELS_DE[currentSpace.effectiveRole]}“ darf in diesem Space keine Termine anlegen oder bearbeiten.`;
    }
    return null;
  }, [lifecycleBlock, canWrite, scopeType, currentSpace]);

  const { events: scopedEvents, grantedIds } = useMemo(
    () =>
      queryScopedEvents(
        store,
        scopeType,
        scopeId,
        DEMO_CURRENT_USER.userId,
        memberSpaces,
      ),
    [store, scopeType, scopeId, memberSpaces],
  );

  const activeScopeFeed = useMemo(
    () =>
      store.feeds.find(
        (f) => f.ownerScopeType === scopeType && f.ownerScopeId === scopeId && f.active,
      ) ?? null,
    [store.feeds, scopeType, scopeId],
  );

  const activeScopeFeedUrl = useMemo(() => {
    const token =
      activeScopeFeed?.feedToken ??
      `demo${scopeType}${scopeId}`.replace(/[^a-z0-9]/gi, '').padEnd(32, '0');
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://alpha.sidelineos.de';
    return `${origin}/api/v3/public/plugins/calendar/ical/${token}.ics`;
  }, [activeScopeFeed, scopeType, scopeId]);

  const selectedEvent = useMemo(
    () => store.events.find((e) => e.id === selectedEventId) ?? null,
    [store.events, selectedEventId],
  );

  const canWriteSelectedEvent = useMemo(() => {
    if (!selectedEvent) return false;
    if (selectedEvent.ownerScopeType === 'user') {
      return selectedEvent.ownerScopeId === DEMO_CURRENT_USER.userId;
    }
    const ownerSpace = memberSpaces.find((s) => s.spaceId === selectedEvent.ownerScopeId) ?? null;
    return canWriteEvents({
      scopeType: 'space',
      scopeId: selectedEvent.ownerScopeId,
      currentUserId: DEMO_CURRENT_USER.userId,
      currentSpace: ownerSpace,
    });
  }, [selectedEvent, memberSpaces]);

  const handleNavigateUri = (uri: string) => {
    const match = /^sideline:\/\/calendar\/event\/(.+)$/.exec(uri.trim());
    if (!match) return;
    const targetId = match[1];
    const target = store.events.find((e) => e.id === targetId);
    if (!target) return;

    if (target.ownerScopeType === 'space') {
      setScopeType('space');
      setActiveSpaceId(target.ownerScopeId);
    } else {
      setScopeType('user');
    }
    setSelectedEventId(target.id);
    setActiveRoute('detail');
  };

  const handleOpenEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveRoute('detail');
  };

  const handleToggleSpaceFilter = (key: string) => {
    setEnabledSpaceFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleCompanionPlugin = (pluginId: CompanionPluginId) => {
    setActiveCompanionPlugins((prev) =>
      prev.includes(pluginId)
        ? prev.filter((id) => id !== pluginId)
        : [...prev, pluginId],
    );
  };

  const handleSaveEvent = (payload: EventFormSubmitPayload) => {
    try {
      if (formModalState.editingEvent) {
        const target = formModalState.editingEvent;
        const targetSpace =
          target.ownerScopeType === 'space'
            ? memberSpaces.find((s) => s.spaceId === target.ownerScopeId) ?? null
            : null;
        const { applyToSeries = 'single', ...patch } = payload;
        const result = updateLocalEventsWithScope(
          {
            scopeType: target.ownerScopeType,
            scopeId: target.ownerScopeId,
            currentUserId: DEMO_CURRENT_USER.userId,
            currentSpace: targetSpace,
          },
          store.events,
          target,
          patch,
          applyToSeries,
        );
        setStore((prev) => ({
          ...prev,
          events: result.events,
        }));
        setFormModalState({ open: false, editingEvent: null, error: null });
        showToast(
          result.affectedCount > 1
            ? `${result.affectedCount} Termine der Serie aktualisiert.`
            : `Termin aktualisiert · Benachrichtigung an ${scopeLabel} gesendet.`,
        );
      } else {
        const createdList = createLocalEventSeriesWithGuard(permCtx, payload);
        setStore((prev) => ({
          ...prev,
          events: [...prev.events, ...createdList],
        }));
        setFormModalState({ open: false, editingEvent: null, error: null });
        setSelectedEventId(createdList[0].id);
        setActiveRoute('detail');
        showToast(
          createdList.length > 1
            ? `Terminserie mit ${createdList.length} Einzelterminen erstellt.`
            : `Termin erstellt · Benachrichtigung an ${scopeLabel} gesendet.`,
        );
      }
    } catch (err) {
      setFormModalState((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.',
      }));
    }
  };

  const handleCancelSelectedEvent = (scope: SeriesMutationScope = 'single') => {
    if (!selectedEvent) return;
    try {
      const targetSpace =
        selectedEvent.ownerScopeType === 'space'
          ? memberSpaces.find((s) => s.spaceId === selectedEvent.ownerScopeId) ?? null
          : null;
      const result = updateLocalEventsWithScope(
        {
          scopeType: selectedEvent.ownerScopeType,
          scopeId: selectedEvent.ownerScopeId,
          currentUserId: DEMO_CURRENT_USER.userId,
          currentSpace: targetSpace,
        },
        store.events,
        selectedEvent,
        { status: 'CANCELLED' },
        scope,
      );
      setStore((prev) => ({
        ...prev,
        events: result.events,
      }));
      showToast(
        result.affectedCount > 1
          ? `${result.affectedCount} Termine der Serie abgesagt.`
          : 'Termin abgesagt · Absage-Benachrichtigung versendet.',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Absage nicht möglich.');
    }
  };

  const handleDeleteSelectedEvent = (scope: SeriesMutationScope = 'single') => {
    if (!selectedEvent || !canWriteSelectedEvent) return;
    const { events: remaining, deletedIds } = deleteLocalEventsWithScope(
      store.events,
      selectedEvent,
      scope,
    );
    setStore((prev) => ({
      ...prev,
      events: remaining,
      grants: prev.grants.filter((g) => !deletedIds.has(g.entityId)),
    }));
    setSelectedEventId(null);
    setActiveRoute('agenda');
    showToast(
      deletedIds.size > 1
        ? `${deletedIds.size} Termine der Serie entfernt.`
        : 'Termin entfernt.',
    );
  };

  const handleGrantToSpace = (targetSpaceId: string) => {
    if (!selectedEvent || selectedEvent.ownerScopeType !== 'space') return;
    const newGrant: GrantRecord = {
      id: `grt_${Date.now().toString(36)}`,
      entityType: 'event',
      entityId: selectedEvent.id,
      sourceSpaceId: selectedEvent.ownerScopeId,
      targetSpaceId,
      accessLevel: 'READ',
      createdBy: DEMO_CURRENT_USER.userId,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, grants: [...prev.grants, newGrant] }));
    const targetName =
      memberSpaces.find((s) => s.spaceId === targetSpaceId)?.name ?? targetSpaceId;
    showToast(`Termin lesend für „${targetName}“ freigegeben (ctx.grants).`);
  };

  const handleRevokeGrant = (grantId: string) => {
    setStore((prev) => ({
      ...prev,
      grants: prev.grants.filter((g) => g.id !== grantId),
    }));
    showToast('Space-Freigabe entfernt.');
  };

  const handleRotateFeed = async () => {
    const result = await createLocalFeedWithGuard(permCtx, `${scopeLabel} Kalender-Abo`);
    setStore((prev) => ({
      ...prev,
      feeds: [
        result.feed,
        ...prev.feeds.map((f) =>
          f.ownerScopeType === scopeType && f.ownerScopeId === scopeId
            ? { ...f, active: false }
            : f,
        ),
      ],
    }));
    showToast('Neuer iCal-Link erzeugt. Der bisherige Link ist ab sofort ungültig.');
  };

  const handleExportSingleIcs = (event: CalendarEvent) => {
    const slug = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    triggerIcsFileDownload([event], event.title, `${slug || event.id}.ics`, permCtx);
    showToast(`iCalendar-Datei „${slug || event.id}.ics“ heruntergeladen.`);
  };

  const handleExportScopeIcs = () => {
    triggerIcsFileDownload(
      scopedEvents,
      `SidelineOS – ${scopeLabel}`,
      `sidelineos-${scopeType}-${scopeId}.ics`,
      permCtx,
    );
    showToast(`${scopedEvents.length} Termine als .ics exportiert.`);
  };

  const updateCurrentSpaceSim = (patch: Partial<MemberSpaceContext>) => {
    if (!currentSpace) return;
    setMemberSpaces((prev) =>
      prev.map((s) => (s.spaceId === currentSpace.spaceId ? { ...s, ...patch } : s)),
    );
  };

  const routeBreadcrumb =
    activeRoute === 'agenda'
      ? 'Übersicht'
      : activeRoute === 'week'
        ? 'Woche'
        : activeRoute === 'month'
          ? 'Monat'
          : activeRoute === 'feeds'
            ? 'iCal-Feeds'
            : activeRoute === 'widget'
              ? 'Start-Hub Widget'
              : selectedEvent?.title ?? 'Termindetails';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto px-3.5 py-4">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900 leading-none">
                SidelineOS
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 leading-none">
                calendar · SDK 3.0
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Menü schließen"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scope-Wechsel (/me vs /spaces/:spaceId) */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">
            Scope &amp; Spaces
          </div>

          <button
            type="button"
            onClick={() => {
              setScopeType('user');
              if (activeRoute === 'detail') setActiveRoute('agenda');
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer ${
              scopeType === 'user'
                ? 'bg-slate-900 text-white font-medium'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <User className="h-4 w-4 shrink-0 opacity-80" />
            <span className="truncate">Mein Kalender</span>
          </button>

          {memberSpaces.map((space) => {
            const isSelected = scopeType === 'space' && activeSpaceId === space.spaceId;
            return (
              <button
                key={space.spaceId}
                type="button"
                onClick={() => {
                  setScopeType('space');
                  setActiveSpaceId(space.spaceId);
                  if (activeRoute === 'detail') setActiveRoute('agenda');
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white font-medium'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: space.accentColor }}
                  />
                  <span className="truncate">{space.name}</span>
                </span>
                {space.lifecycleState && space.lifecycleState !== 'ACTIVE' && (
                  <span
                    className={`text-[10px] shrink-0 ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {space.lifecycleState === 'ARCHIVED' ? 'Archiv' : 'Gesperrt'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Navigation aus manifest.navigation.sidebarGroups */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">Kalender</div>
          {(
            [
              { id: 'agenda', label: 'Übersicht', icon: Calendar },
              { id: 'week', label: 'Woche', icon: CalendarRange },
              { id: 'month', label: 'Monat', icon: CalendarDays },
              { id: 'feeds', label: 'iCal-Feeds', icon: Rss },
              { id: 'widget', label: 'Start-Hub Widget', icon: LayoutGrid },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveRoute(item.id);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800 font-medium'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Core v0.3.0 Laufzeit-Teststeuerung (Rollen, Lifecycle, Entity-Slots) */}
        <div className="space-y-3 border-t border-slate-200 pt-4 px-2">
          <div className="text-[11px] font-medium text-slate-400">
            Core-Kontext testen
          </div>

          {scopeType === 'space' && currentSpace && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-slate-500">Effektive Rolle</label>
                <select
                  value={currentSpace.effectiveRole}
                  onChange={(e) =>
                    updateCurrentSpaceSim({ effectiveRole: e.target.value as SpaceRole })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
                >
                  {(Object.keys(ROLE_LABELS_DE) as SpaceRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS_DE[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500">Space-Status</label>
                <select
                  value={currentSpace.lifecycleState}
                  onChange={(e) =>
                    updateCurrentSpaceSim({
                      lifecycleState: e.target.value as SpaceLifecycleState,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
                >
                  {(Object.keys(LIFECYCLE_LABELS_DE) as SpaceLifecycleState[]).map((st) => (
                    <option key={st} value={st}>
                      {LIFECYCLE_LABELS_DE[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-slate-500">Aktive Entity-Slots</div>
            {COMPANION_SLOTS.map((slot) => (
              <label
                key={slot.id}
                className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer"
              >
                <span className="truncate">{slot.label}</span>
                <input
                  type="checkbox"
                  checked={activeCompanionPlugins.includes(slot.id)}
                  onChange={() => handleToggleCompanionPlugin(slot.id)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-200 pt-3 px-1">
        <button
          type="button"
          onClick={() => setInspectorOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <Code2 className="h-3.5 w-3.5" />
          Manifest &amp; SQL-Schema
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-900/40"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] bg-white h-full shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb left, Search + Primary CTA right */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Navigation öffnen"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-2 text-sm text-slate-500"
            >
              <span className="truncate font-medium text-slate-900">{scopeLabel}</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{routeBreadcrumb}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Suche</span>
              <kbd className="hidden sm:inline font-mono text-[10px] text-slate-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              disabled={!canWrite}
              onClick={() =>
                setFormModalState({ open: true, editingEvent: null, error: null })
              }
              title={writeBlockedReason ?? 'Neuen Termin anlegen'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Neuer Termin
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 space-y-6">
          {/* Sub-Header mit Scope-Infos & Ansichts-Wechsler */}
          {activeRoute !== 'detail' && (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="font-mono">
                    {scopeType === 'user'
                      ? '/me/calendar'
                      : `/spaces/${activeSpaceId}/calendar`}
                  </span>
                  {scopeType === 'space' && currentSpace && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Rolle: {ROLE_LABELS_DE[currentSpace.effectiveRole]}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {LIFECYCLE_LABELS_DE[currentSpace.lifecycleState ?? 'ACTIVE']}
                      </span>
                    </>
                  )}
                  {scopeType === 'user' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Aggregiert aus {memberSpaces.length} aktiven Spaces + Persönlich
                      </span>
                    </>
                  )}
                </div>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  {scopeLabel}
                </h1>
              </div>

              {(activeRoute === 'agenda' ||
                activeRoute === 'week' ||
                activeRoute === 'month') && (
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                    {(
                      [
                        { id: 'agenda', label: 'Übersicht' },
                        { id: 'week', label: 'Woche' },
                        { id: 'month', label: 'Monat' },
                      ] as const
                    ).map((view) => (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => setActiveRoute(view.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeRoute === view.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {view.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportScopeIcs}
                    title="Aktuelle Ansicht als .ics exportieren"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .ics
                  </button>
                </div>
              )}
            </div>
          )}

          {activeRoute !== 'detail' && writeBlockedReason && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              {writeBlockedReason}
            </div>
          )}

          {activeRoute === 'agenda' && (
            <AgendaView
              scopeType={scopeType}
              events={scopedEvents}
              grantedEventIds={grantedIds}
              memberSpaces={memberSpaces}
              enabledSpaceFilterIds={enabledSpaceFilters}
              onToggleSpaceFilter={handleToggleSpaceFilter}
              canWrite={canWrite}
              renderEntitySlots={(params) => (
                <CoreEntitySlotsHost
                  entityType={params.entityType}
                  entityUri={params.entityUri}
                  entityMeta={params.entityMeta as EntitySlotEventMeta}
                  region={params.region}
                  activeCompanionPlugins={activeCompanionPlugins}
                  currentUserName={DEMO_CURRENT_USER.displayName}
                />
              )}
              onOpenEvent={handleOpenEvent}
              onExportEventIcs={handleExportSingleIcs}
              onCreateEvent={() =>
                setFormModalState({ open: true, editingEvent: null, error: null })
              }
            />
          )}

          {(activeRoute === 'month' || activeRoute === 'week') && (
            <MonthWeekView
              mode={activeRoute}
              scopeType={scopeType}
              events={scopedEvents}
              grantedEventIds={grantedIds}
              memberSpaces={memberSpaces}
              enabledSpaceFilterIds={enabledSpaceFilters}
              onOpenEvent={handleOpenEvent}
              onQuickCreateForDate={
                canWrite
                  ? (dateIso) =>
                      setFormModalState({
                        open: true,
                        editingEvent: null,
                        defaultDateIso: dateIso,
                        error: null,
                      })
                  : undefined
              }
            />
          )}

          {activeRoute === 'feeds' && (
            <FeedsView
              scopeType={scopeType}
              scopeLabel={scopeLabel}
              feedUrl={activeScopeFeedUrl}
              canRotateFeed={canManage}
              onRotateFeed={handleRotateFeed}
              onExportScopeIcs={handleExportScopeIcs}
            />
          )}

          {activeRoute === 'widget' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-base font-semibold text-slate-900">
                      Nächste Termine
                    </h3>
                    <p className="text-xs text-slate-500">
                      {scopeLabel} · Angepinntes Preset (`upcoming-events`)
                    </p>
                  </div>
                  <CalendarEntityEmbed
                    uri="sideline://calendar/preset/upcoming-events"
                    entityType="preset"
                    id="upcoming-events"
                    presetId="upcoming-events"
                    mode="card"
                    resolved={{
                      uri: 'sideline://calendar/preset/upcoming-events',
                      pluginId: 'calendar',
                      entityType: 'preset',
                      kind: 'preset',
                      id: 'upcoming-events',
                      accessible: true,
                      title: 'Nächste Termine',
                      data: {
                        scopeType,
                        scopeLabel,
                        events: scopedEvents,
                      },
                    }}
                    ctx={{
                      activeScope:
                        scopeType === 'space'
                          ? { type: 'space', spaceId: activeSpaceId }
                          : { type: 'user', userId: DEMO_CURRENT_USER.userId },
                      space: null,
                      effectiveRole: currentSpace?.effectiveRole ?? null,
                      memberSpaces,
                      isReadOnly: !canWrite,
                      navigateToUri: handleNavigateUri,
                      navigateToView: (seg) => {
                        if (!seg) setActiveRoute('agenda');
                      },
                    }}
                  />
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      Säule 1 · EntityEmbed (`ui:entity-embed`)
                    </p>
                    <h3 className="text-base font-semibold text-slate-900">
                      Termin-Embeds (`chip` &amp; `card`)
                    </h3>
                  </div>

                  {scopedEvents[0] ? (
                    <div className="space-y-3">
                      <div>
                        <p className="mb-1.5 text-xs text-slate-500">Modus: chip</p>
                        <CalendarEntityEmbed
                          uri={`sideline://calendar/event/${scopedEvents[0].id}`}
                          entityType="event"
                          id={scopedEvents[0].id}
                          mode="chip"
                          resolved={{
                            uri: `sideline://calendar/event/${scopedEvents[0].id}`,
                            pluginId: 'calendar',
                            entityType: 'event',
                            kind: 'item',
                            id: scopedEvents[0].id,
                            accessible: true,
                            title: scopedEvents[0].title,
                            data: { event: scopedEvents[0] },
                          }}
                          ctx={{
                            activeScope:
                              scopeType === 'space'
                                ? { type: 'space', spaceId: activeSpaceId }
                                : { type: 'user', userId: DEMO_CURRENT_USER.userId },
                            space: null,
                            effectiveRole: currentSpace?.effectiveRole ?? null,
                            memberSpaces,
                            isReadOnly: !canWrite,
                            navigateToUri: handleNavigateUri,
                          }}
                        />
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs text-slate-500">Modus: card</p>
                        <CalendarEntityEmbed
                          uri={`sideline://calendar/event/${scopedEvents[0].id}`}
                          entityType="event"
                          id={scopedEvents[0].id}
                          mode="card"
                          resolved={{
                            uri: `sideline://calendar/event/${scopedEvents[0].id}`,
                            pluginId: 'calendar',
                            entityType: 'event',
                            kind: 'item',
                            id: scopedEvents[0].id,
                            accessible: true,
                            title: scopedEvents[0].title,
                            data: { event: scopedEvents[0] },
                          }}
                          ctx={{
                            activeScope:
                              scopeType === 'space'
                                ? { type: 'space', spaceId: activeSpaceId }
                                : { type: 'user', userId: DEMO_CURRENT_USER.userId },
                            space: null,
                            effectiveRole: currentSpace?.effectiveRole ?? null,
                            memberSpaces,
                            isReadOnly: !canWrite,
                            navigateToUri: handleNavigateUri,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Kein Termin im aktuellen Scope für die Embed-Vorschau vorhanden.
                    </p>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeRoute === 'detail' && selectedEvent && (
            <EventDetailView
              event={selectedEvent}
              memberSpaces={memberSpaces}
              grants={store.grants}
              canWrite={canWriteSelectedEvent}
              writeBlockedReason={canWriteSelectedEvent ? null : writeBlockedReason}
              renderEntitySlots={(params) => (
                <CoreEntitySlotsHost
                  entityType={params.entityType}
                  entityUri={params.entityUri}
                  entityMeta={params.entityMeta as EntitySlotEventMeta}
                  region={params.region}
                  activeCompanionPlugins={activeCompanionPlugins}
                  currentUserName={DEMO_CURRENT_USER.displayName}
                />
              )}
              renderEntityAttachments={(options) => (
                <CoreEntityAttachmentsPreview {...options} />
              )}
              onBack={() => setActiveRoute('agenda')}
              onEdit={() =>
                setFormModalState({
                  open: true,
                  editingEvent: selectedEvent,
                  error: null,
                })
              }
              onCancelEvent={handleCancelSelectedEvent}
              onDeleteEvent={handleDeleteSelectedEvent}
              onExportIcs={() => handleExportSingleIcs(selectedEvent)}
              onGrantToSpace={handleGrantToSpace}
              onRevokeGrant={handleRevokeGrant}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {formModalState.open && (
        <EventFormModal
          initialEvent={formModalState.editingEvent}
          defaultDateIso={formModalState.defaultDateIso}
          scopeLabel={scopeLabel}
          errorMessage={formModalState.error}
          onClose={() =>
            setFormModalState({ open: false, editingEvent: null, error: null })
          }
          onSubmit={handleSaveEvent}
        />
      )}

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSearch={(q) =>
          searchLocalEntities(store, q, DEMO_CURRENT_USER.userId, memberSpaces)
        }
        onNavigateUri={handleNavigateUri}
      />

      <ContractInspectorModal
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
      />

      {/* Dezenter Benachrichtigungs-Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
