import React, { Component, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Clock,
  Copy,
  Film,
  ListChecks,
  Paperclip,
  Play,
  Plus,
  QrCode,
  BarChart3,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  EntitySlotEventMeta,
  EntitySlotRegion,
  RenderEntityAttachmentsOptions,
} from '../sdk-types';

export type CompanionPluginId =
  | 'attendance'
  | 'timetable'
  | 'video'
  | 'tendency'
  | 'stats';

export interface CompanionPluginDescriptor {
  id: CompanionPluginId;
  pluginName: string;
  label: string;
  placement: 'card' | 'tab';
  order: number;
  description: string;
}

export const COMPANION_SLOTS: CompanionPluginDescriptor[] = [
  {
    id: 'attendance',
    pluginName: 'SidelineOS-attendance',
    label: 'Anwesenheit & Rückmeldung',
    placement: 'card',
    order: 10,
    description: 'Zu-/Absage, Kader-Rückmeldeliste und Check-in über entity_uri.',
  },
  {
    id: 'timetable',
    pluginName: 'SidelineOS-timetable',
    label: 'Ablaufplan',
    placement: 'tab',
    order: 20,
    description: 'Trainings- & Spieltags-Runbook mit parallelen Gruppen-Spuren.',
  },
  {
    id: 'video',
    pluginName: 'SidelineOS-video',
    label: 'Videos',
    placement: 'tab',
    order: 30,
    description: 'Zugeordnete Spiel- und Trainingsclips mit Player-Direktsprung.',
  },
  {
    id: 'tendency',
    pluginName: 'SidelineOS-tendency',
    label: 'Live-Scouting',
    placement: 'tab',
    order: 40,
    description: 'Scouting-Session für dieses Spiel inkl. Gast-Link.',
  },
  {
    id: 'stats',
    pluginName: 'SidelineOS-stats',
    label: 'Statistik',
    placement: 'tab',
    order: 50,
    description: 'Boxscore & Spieltendenzen referenziert über die Event-URI.',
  },
];

interface ErrorBoundaryProps {
  slotLabel: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Fehlertolerante ErrorBoundary pro registriertem Entity-Slot (Abschnitt 1.2).
 * Ein Absturz in einem angedockten Plugin beeinträchtigt niemals die Kalender-Detailseite.
 */
class SlotErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>Slot „{this.props.slotLabel}“ konnte nicht geladen werden</span>
          </div>
          <p className="mt-1 text-xs text-amber-800">
            Durch die Core-ErrorBoundary bleibt die Termindetail-Ansicht vollständig nutzbar.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

type RsvpChoice = 'yes' | 'maybe' | 'no';

function AttendanceEntitySlot({
  entityUri,
  currentUserName,
}: {
  entityUri: string;
  currentUserName: string;
}) {
  const [choice, setChoice] = useState<RsvpChoice>('yes');
  const [checkedIn, setCheckedIn] = useState<Record<string, boolean>>({
    'Lukas Brandt': true,
    'Jonas Keller': true,
    'Tim Richter': false,
    'Niklas Vogt': true,
  });

  const roster = [
    { name: currentUserName, role: 'Trainer', status: choice },
    { name: 'Lukas Brandt', role: 'Kapitän', status: 'yes' as RsvpChoice },
    { name: 'Jonas Keller', role: 'Torwart', status: 'yes' as RsvpChoice },
    { name: 'Tim Richter', role: 'Abwehr', status: 'maybe' as RsvpChoice },
    { name: 'Niklas Vogt', role: 'Mittelfeld', status: 'yes' as RsvpChoice },
    { name: 'Felix Baumann', role: 'Angriff', status: 'no' as RsvpChoice },
  ];

  const yesCount = roster.filter((r) => r.status === 'yes').length;
  const maybeCount = roster.filter((r) => r.status === 'maybe').length;
  const noCount = roster.filter((r) => r.status === 'no').length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            <span>SidelineOS-attendance</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">{entityUri}</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-slate-900">
            Rückmeldung &amp; Anwesenheit
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          {(
            [
              { id: 'yes', label: 'Bin dabei' },
              { id: 'maybe', label: 'Vielleicht' },
              { id: 'no', label: 'Abgesagt' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setChoice(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                choice === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 border-y border-slate-100 py-3 text-xs text-slate-600 tabular-nums">
        <span>
          <strong className="font-semibold text-emerald-700">{yesCount}</strong> Zusagen
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span>
          <strong className="font-semibold text-amber-700">{maybeCount}</strong> Vielleicht
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span>
          <strong className="font-semibold text-rose-700">{noCount}</strong> Absagen
        </span>
      </div>

      <div className="mt-3 divide-y divide-slate-100">
        {roster.map((member) => {
          const isPresent = Boolean(checkedIn[member.name]);
          const statusText =
            member.status === 'yes'
              ? 'Zugesagt'
              : member.status === 'maybe'
                ? 'Vielleicht'
                : 'Abgesagt';
          const statusColor =
            member.status === 'yes'
              ? 'text-emerald-700'
              : member.status === 'maybe'
                ? 'text-amber-700'
                : 'text-rose-700';

          return (
            <div
              key={member.name}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <div className="min-w-0">
                <span className="font-medium text-slate-900">{member.name}</span>
                <span className="ml-2 text-xs text-slate-500">{member.role}</span>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className={`text-xs font-medium ${statusColor}`}>{statusText}</span>
                {member.name !== currentUserName && member.status !== 'no' && (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedIn((prev) => ({ ...prev, [member.name]: !prev[member.name] }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPresent
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    {isPresent ? 'Eingecheckt' : 'Check-in'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function TimetableTabSlot({ eventMeta }: { eventMeta: EntitySlotEventMeta }) {
  const blocks = [
    {
      time: '00:00 – 00:20',
      offense: 'Aktivierung & Passformen (Gruppe A)',
      defense: 'Torwart-Warmup & Abstimmung Viererkette',
    },
    {
      time: '00:20 – 00:55',
      offense: 'Umschaltspiel 6-gegen-4 im Halbraum',
      defense: 'Kompaktheit & Verschieben bei Ballverlust',
    },
    {
      time: '00:55 – 01:25',
      offense: 'Standard-Varianten (Eckball & Freistoß)',
      defense: 'Raumdeckung am 1. Pfosten',
    },
    {
      time: '01:25 – 01:45',
      offense: 'Abschlussspiel 11-gegen-11 & Cooldown',
      defense: 'Abschlussspiel 11-gegen-11 & Cooldown',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Verknüpfter Ablaufplan für „{eventMeta.title}“
          </h4>
          <p className="text-xs text-slate-500">
            Parallele Gruppen-Spuren aus SidelineOS-timetable (Referenz über entity_uri).
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">4 Blöcke · 105 Min. gesamt</div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Zeitfenster</th>
              <th className="px-3.5 py-2.5 font-medium">Spur 1 · Offensive / Feld</th>
              <th className="px-3.5 py-2.5 font-medium">Spur 2 · Defensive / Torwart</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {blocks.map((block) => (
              <tr key={block.time} className="hover:bg-slate-50/70">
                <td className="px-3.5 py-2.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                  {block.time}
                </td>
                <td className="px-3.5 py-2.5 text-slate-800">{block.offense}</td>
                <td className="px-3.5 py-2.5 text-slate-700">{block.defense}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VideoTabSlot({ entityUri }: { entityUri: string }) {
  const [selectedClip, setSelectedClip] = useState<string>('clip_1');
  const clips = [
    {
      id: 'clip_1',
      title: '1. Halbzeit · Taktik-Totale (Haupttribüne)',
      duration: '46:18',
      markers: 14,
      resolution: '4K · 50 fps',
    },
    {
      id: 'clip_2',
      title: 'Standards & Gegenpressing · Zusammenschnitt',
      duration: '08:42',
      markers: 9,
      resolution: '1080p · 60 fps',
    },
  ];

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Zugeordnete Videos aus <span className="font-medium text-slate-700">SidelineOS-video</span>{' '}
        für <span className="font-mono">{entityUri}</span>.
      </p>
      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
        {clips.map((clip) => (
          <div
            key={clip.id}
            className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="text-sm font-medium text-slate-900">{clip.title}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>{clip.duration}</span>
                <span aria-hidden="true">·</span>
                <span>{clip.markers} Szenen-Marker</span>
                <span aria-hidden="true">·</span>
                <span>{clip.resolution}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedClip(clip.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedClip === clip.id
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              {selectedClip === clip.id ? 'Im Player aktiv' : 'Im Player öffnen'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function TendencyTabSlot({ eventMeta }: { eventMeta: EntitySlotEventMeta }) {
  const [copied, setCopied] = useState(false);
  const guestUrl = `https://app.sidelineos.de/guest/tendency/tnd_${eventMeta.eventId.slice(-6)}`;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(guestUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Live-Scouting-Session (SidelineOS-tendency)
          </h4>
          <p className="text-xs text-slate-500">
            Gast-Scouts können über den signierten Session-Link Spielzüge in Echtzeit erfassen.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Gast-Link kopiert' : 'Gast-Link kopieren'}
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <QrCode className="h-4 w-4 text-slate-500 shrink-0" />
          <span className="truncate font-mono text-xs text-slate-700">{guestUrl}</span>
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">Nur Lesung/Tagging</span>
      </div>
    </div>
  );
}

function StatsTabSlot() {
  const rows = [
    { metric: 'Ballbesitz-Anteil', home: '56 %', away: '44 %' },
    { metric: 'Erfolgreiche Pressing-Aktionen', home: '18', away: '11' },
    { metric: 'Abschlüsse aufs Tor', home: '9', away: '4' },
    { metric: 'Passquote im letzten Drittel', home: '78 %', away: '65 %' },
  ];

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
          <tr>
            <th className="px-3.5 py-2.5 font-medium">Kennzahl (SidelineOS-stats)</th>
            <th className="px-3.5 py-2.5 font-medium text-right">Heim</th>
            <th className="px-3.5 py-2.5 font-medium text-right">Gast</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white tabular-nums">
          {rows.map((row) => (
            <tr key={row.metric}>
              <td className="px-3.5 py-2.5 text-slate-800">{row.metric}</td>
              <td className="px-3.5 py-2.5 text-right font-mono font-medium text-slate-900">
                {row.home}
              </td>
              <td className="px-3.5 py-2.5 text-right font-mono text-slate-600">{row.away}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface CoreEntitySlotsHostProps {
  entityType: string;
  entityUri: string;
  entityMeta: EntitySlotEventMeta;
  region?: EntitySlotRegion;
  activeCompanionPlugins: ReadonlyArray<CompanionPluginId>;
  currentUserName: string;
}

/**
 * Implementiert die Core-Funktion `ctx.renderEntitySlots(...)` (Säule 2, Regionen-Modell).
 * - Filtert automatisch nur im Space aktivierte Plugins & die angeforderte `region`.
 * - Gibt exakt `null` zurück, wenn keine aktiven Slots in dieser Region registriert sind.
 */
export function CoreEntitySlotsHost({
  entityType,
  entityUri,
  entityMeta,
  region,
  activeCompanionPlugins,
  currentUserName,
}: CoreEntitySlotsHostProps) {
  const registered = COMPANION_SLOTS.filter(
    (slot) => entityType === 'event' && activeCompanionPlugins.includes(slot.id),
  ).sort((a, b) => a.order - b.order);

  const cardSlots = registered.filter((s) => s.placement === 'card');
  const tabSlots = registered.filter((s) => s.placement === 'tab');

  const [selectedTabId, setSelectedTabId] = useState<CompanionPluginId | null>(
    tabSlots[0]?.id ?? null,
  );

  if (registered.length === 0) {
    return null;
  }

  // Region: 'badge' (kompakter Indikator z. B. Anwesenheits-Status)
  if (region === 'badge') {
    if (!activeCompanionPlugins.includes('attendance')) return null;
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 whitespace-nowrap">
        <Users className="h-3 w-3" />
        4 Zusagen
      </span>
    );
  }

  // Region: 'header-action' oder 'panel' (derzeit keine Demo-Slots registriert)
  if (region === 'header-action' || region === 'panel') {
    return null;
  }

  // Region: 'sidebar' -> Attendance-Kontextkarte
  if (region === 'sidebar') {
    if (cardSlots.length === 0) return null;
    return (
      <div className="space-y-4">
        {cardSlots.map((slot) => (
          <SlotErrorBoundary key={slot.id} slotLabel={slot.pluginName}>
            {slot.id === 'attendance' && (
              <AttendanceEntitySlot
                entityUri={entityUri}
                currentUserName={currentUserName}
              />
            )}
          </SlotErrorBoundary>
        ))}
      </div>
    );
  }

  // Region: 'tab' (oder ungefilterter Fallback)
  const effectiveTabId =
    tabSlots.find((s) => s.id === selectedTabId)?.id ?? tabSlots[0]?.id ?? null;

  if (region === 'tab' && (!effectiveTabId || tabSlots.length === 0)) {
    return null;
  }

  const getTabIcon = (id: CompanionPluginId) => {
    switch (id) {
      case 'timetable':
        return <ListChecks className="h-3.5 w-3.5" />;
      case 'video':
        return <Film className="h-3.5 w-3.5" />;
      case 'tendency':
        return <Clock className="h-3.5 w-3.5" />;
      case 'stats':
        return <BarChart3 className="h-3.5 w-3.5" />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {!region &&
        cardSlots.map((slot) => (
          <SlotErrorBoundary key={slot.id} slotLabel={slot.pluginName}>
            {slot.id === 'attendance' && (
              <AttendanceEntitySlot
                entityUri={entityUri}
                currentUserName={currentUserName}
              />
            )}
          </SlotErrorBoundary>
        ))}

      {tabSlots.length > 0 && effectiveTabId && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
            <div className="flex items-center gap-1 overflow-x-auto">
              {tabSlots.map((slot) => {
                const isActive = slot.id === effectiveTabId;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedTabId(slot.id)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-blue-700 text-slate-900'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {getTabIcon(slot.id)}
                    <span>{slot.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="pb-2 text-xs text-slate-400">Kontext-Werkzeuge</span>
          </div>

          <div className="p-5">
            <SlotErrorBoundary
              key={effectiveTabId}
              slotLabel={
                tabSlots.find((s) => s.id === effectiveTabId)?.pluginName ?? effectiveTabId
              }
            >
              {effectiveTabId === 'timetable' && <TimetableTabSlot eventMeta={entityMeta} />}
              {effectiveTabId === 'video' && <VideoTabSlot entityUri={entityUri} />}
              {effectiveTabId === 'tendency' && <TendencyTabSlot eventMeta={entityMeta} />}
              {effectiveTabId === 'stats' && <StatsTabSlot />}
            </SlotErrorBoundary>
          </div>
        </section>
      )}
    </div>
  );
}

interface DemoAttachmentItem {
  uri: string;
  kind: 'play' | 'video' | 'runbook';
  title: string;
  subtitle: string;
  badge: string;
}

const DEMO_PICKABLE_ATTACHMENTS: DemoAttachmentItem[] = [
  {
    uri: 'sideline://playbook/play/play_mesh_01',
    kind: 'play',
    title: 'Mesh Concept · Trips Right',
    subtitle: 'Playbook Offense 2026 · Aktualisiert vor 2 Tagen',
    badge: 'Play',
  },
  {
    uri: 'sideline://video/reel/reel_scrimmage_14',
    kind: 'video',
    title: 'Scrimmage Halbzeit 1 · Taktik-Totale',
    subtitle: '46:18 · 14 Szenen-Marker',
    badge: 'Video',
  },
  {
    uri: 'sideline://timetable/runbook/rb_training_di',
    kind: 'runbook',
    title: 'Trainingsplan Dienstag (105 Min.)',
    subtitle: '4 Blöcke · Offense & Defense Spuren',
    badge: 'Ablaufplan',
  },
];

/**
 * Lokale Vorschau-Simulation für `ctx.renderEntityAttachments(...)` (Säule 1 / core.entity_links).
 */
export function CoreEntityAttachmentsPreview({
  sourceUri,
  title = 'Anhänge',
  addButtonLabel = 'Anhang hinzufügen',
  editable = true,
}: RenderEntityAttachmentsOptions) {
  const [attachedUrisBySource, setAttachedUrisBySource] = useState<
    Record<string, string[]>
  >({
    [sourceUri]: ['sideline://playbook/play/play_mesh_01'],
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  const attachedUris = attachedUrisBySource[sourceUri] ?? [];
  const attachedItems = attachedUris
    .map((u) => DEMO_PICKABLE_ATTACHMENTS.find((item) => item.uri === u))
    .filter((item): item is DemoAttachmentItem => Boolean(item));
  const availableItems = DEMO_PICKABLE_ATTACHMENTS.filter(
    (item) => !attachedUris.includes(item.uri),
  );

  const handleAttach = (uri: string) => {
    setAttachedUrisBySource((prev) => ({
      ...prev,
      [sourceUri]: [...(prev[sourceUri] ?? []), uri],
    }));
    setPickerOpen(false);
  };

  const handleRemove = (uri: string) => {
    setAttachedUrisBySource((prev) => ({
      ...prev,
      [sourceUri]: (prev[sourceUri] ?? []).filter((u) => u !== uri),
    }));
  };

  const renderIcon = (kind: DemoAttachmentItem['kind']) => {
    if (kind === 'play') return <BookOpen className="h-4 w-4 text-blue-700 shrink-0" />;
    if (kind === 'video') return <Film className="h-4 w-4 text-emerald-700 shrink-0" />;
    return <ListChecks className="h-4 w-4 text-amber-700 shrink-0" />;
  };

  return (
    <section className="sl-panel p-5 sl-p-calendar-stack-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-sl-subtle" />
          <h2 className="text-base font-semibold text-sl-heading">{title}</h2>
          <span className="text-xs text-sl-muted tabular-nums">
            ({attachedItems.length})
          </span>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="sl-btn-secondary py-1.5 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            {addButtonLabel}
          </button>
        )}
      </div>

      {attachedItems.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sl-border px-4 py-6 text-center text-xs text-sl-muted">
          Noch keine Anhänge verknüpft. Füge Plays, Videos oder Ablaufpläne hinzu.
        </p>
      ) : (
        <div className="divide-y divide-sl-border rounded-lg border border-sl-border bg-sl-surface">
          {attachedItems.map((item) => (
            <div
              key={item.uri}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIcon(item.kind)}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-sl-heading">
                      {item.title}
                    </span>
                    <span className="text-xs text-sl-muted">· {item.badge}</span>
                  </div>
                  <p className="truncate text-xs text-sl-muted">{item.subtitle}</p>
                </div>
              </div>
              {editable && (
                <button
                  type="button"
                  onClick={() => handleRemove(item.uri)}
                  aria-label={`${item.title} entfernen`}
                  className="sl-btn-ghost py-1 px-2 text-xs text-sl-muted hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {pickerOpen && (
        <div
          className="sl-p-calendar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={addButtonLabel}
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="sl-p-calendar-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sl-p-calendar-modal-header">
              <div>
                <h3 className="text-base font-semibold text-sl-heading">
                  {addButtonLabel}
                </h3>
                <p className="text-xs text-sl-muted">
                  Wähle einen Inhalt zum Anhängen an diesen Termin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="sl-btn-ghost p-1"
                aria-label="Schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="sl-p-calendar-modal-body">
              {availableItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-sl-muted">
                  Alle verfügbaren Beispiel-Inhalte sind bereits angehängt.
                </p>
              ) : (
                <div className="divide-y divide-sl-border rounded-lg border border-sl-border">
                  {availableItems.map((item) => (
                    <button
                      key={item.uri}
                      type="button"
                      onClick={() => handleAttach(item.uri)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-sl-hover cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {renderIcon(item.kind)}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-sl-heading">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-sl-muted">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-sl-accent shrink-0">
                        Anhängen
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
