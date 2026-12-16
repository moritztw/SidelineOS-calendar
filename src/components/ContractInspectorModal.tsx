import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { manifest } from '../plugin/manifest';

interface ContractInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SQL_SCHEMA_PREVIEW = `CREATE SCHEMA IF NOT EXISTS plugin_calendar;

CREATE TABLE IF NOT EXISTS plugin_calendar.events (
  id TEXT PRIMARY KEY,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
  rrule TEXT,
  recurrence_parent_id TEXT REFERENCES plugin_calendar.events(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'SCHEDULED'
    CHECK (status IN ('SCHEDULED', 'CANCELLED', 'TENTATIVE')),
  accent_color TEXT,
  created_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_scope_time
  ON plugin_calendar.events (owner_scope_type, owner_scope_id, starts_at);

CREATE TABLE IF NOT EXISTS plugin_calendar.ical_feeds (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  owner_scope_type TEXT NOT NULL CHECK (owner_scope_type IN ('user', 'space')),
  owner_scope_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Kalender-Abo',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);`;

const REPO_TREE_PREVIEW = `SidelineOS-calendar/
├── .github/workflows/
│   ├── ci.yml                     # TypeScript & Build Check
│   └── sync-docs.yml              # 4-Sektionen Docs-as-Code Sync
├── docs/
│   ├── 01-overview.md             # Sektion 1: Architektur & Scopes
│   ├── 02-setup-and-database.md   # Sektion 2: Manifest & plugin_calendar SQL
│   ├── 03-api-and-entity-slots.md # Sektion 3: API, Entity-Slots & Rollenmatrix
│   ├── 04-operations-and-security.md # Sektion 4: Metriken, iCal & Sicherheit
│   └── handshakes/
│       └── calendar-entity-slots-handshake.md
├── migrations/
│   └── 001_init_plugin_calendar.sql
├── plugin.json                    # Root-Manifest für SidelineOS-Core Installer (SDK v3.0)
├── src/plugin/
│   ├── index.ts                   # Offizieller Plugin-Entrypoint
│   ├── manifest.ts                # Typisierter Re-Export von plugin.json
│   ├── sdk-types.ts               # @sidelineos/plugin-sdk v3.0 Verträge
│   ├── backend/
│   │   ├── handlers.ts            # CRUD, searchEntities, Metrics, Notifications
│   │   ├── repository.ts          # Parametrisierte SQL-Queries (ohne core.* JOIN)
│   │   ├── permissions.ts         # Rollenmatrix + 409 ARCHIVED / 423 LOCKED
│   │   ├── ical.ts                # RFC 5545 .ics Serializer & SHA-256 Token-Hash
│   │   └── rrule.ts               # RFC 5545 RRULE Parser & Expander
│   └── ui/
│       ├── AgendaView.tsx         # Übersicht & /me/calendar Space-Filter
│       ├── MonthWeekView.tsx      # Monats- & Wochenraster
│       ├── EventDetailView.tsx    # Detail-Hostseite mit renderEntitySlots(...)
│       ├── FeedsView.tsx          # iCal-Abo-Feeds & .ics Export
│       ├── UpcomingEventsWidget.tsx # ui:home-widget (Nächste Termine)
│       └── EntitySlotsHost.tsx    # Core-Slot-Renderer mit ErrorBoundary pro Slot
└── README.md`;

export function ContractInspectorModal({
  isOpen,
  onClose,
}: ContractInspectorModalProps) {
  const [tab, setTab] = useState<'manifest' | 'sql' | 'repo'>('manifest');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const content =
    tab === 'manifest'
      ? JSON.stringify(manifest, null, 2)
      : tab === 'sql'
        ? SQL_SCHEMA_PREVIEW
        : REPO_TREE_PREVIEW;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Plugin-Vertrag & Repository-Struktur"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              SidelineOS-calendar · Plugin-Vertrag &amp; Repository
            </h2>
            <p className="text-xs text-slate-500">
              SDK v3.0 · Min. Core v0.3.0 · Direkt bereit für GitHub-Push
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-slate-200 px-6 pt-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'manifest', label: 'plugin.json' },
                { id: 'sql', label: '001_init_plugin_calendar.sql' },
                { id: 'repo', label: 'GitHub-Struktur' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Kopiert' : 'Kopieren'}
          </button>
        </div>

        <pre className="max-h-[65vh] overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-200">
          {content}
        </pre>
      </div>
    </div>
  );
}
