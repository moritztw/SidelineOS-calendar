import React, { useState } from 'react';
import { Check, Copy, Download, KeyRound, Plus, ShieldOff } from 'lucide-react';
import type { IcalFeedRecord, PluginScopeType } from '../sdk-types';

interface FeedsViewProps {
  scopeType: PluginScopeType;
  scopeLabel: string;
  feeds: ReadonlyArray<IcalFeedRecord>;
  canManageFeeds: boolean;
  manageBlockedReason: string | null;
  onCreateFeed: (label: string) => Promise<{ feedUrl: string; rawToken: string }>;
  onRevokeFeed: (feedId: string) => void;
  onExportScopeIcs: () => void;
}

export function FeedsView({
  scopeType,
  scopeLabel,
  feeds,
  canManageFeeds,
  manageBlockedReason,
  onCreateFeed,
  onRevokeFeed,
  onExportScopeIcs,
}: FeedsViewProps) {
  const [label, setLabel] = useState('');
  const [newlyCreatedUrl, setNewlyCreatedUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const result = await onCreateFeed(label.trim() || `${scopeLabel} Kalender-Abo`);
      setNewlyCreatedUrl(result.feedUrl);
      setLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Feed konnte nicht erstellt werden.');
    }
  };

  const handleCopy = (url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              iCal-Abo-Feeds &amp; .ics-Export
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Lese-Abonnements für Apple Kalender, Google Calendar oder Outlook (
              {scopeType === 'user' ? 'Persönlicher Scope + alle Spaces' : scopeLabel}).
            </p>
          </div>

          <button
            type="button"
            onClick={onExportScopeIcs}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Kompletten Scope als .ics laden
          </button>
        </div>

        {manageBlockedReason && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {manageBlockedReason}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {newlyCreatedUrl && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
            <div className="text-xs font-semibold text-emerald-900">
              Neuer Abo-Link erstellt (Token wird aus Sicherheitsgründen nur einmal angezeigt)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <code className="break-all rounded bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 border border-emerald-200">
                {newlyCreatedUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(newlyCreatedUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Kopiert' : 'Feed-URL kopieren'}
              </button>
            </div>
          </div>
        )}

        {canManageFeeds && (
          <form
            onSubmit={handleCreate}
            className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row"
          >
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Bezeichnung, z. B. Eltern-Abo oder Trainerteam iPhone"
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Neuen Abo-Feed erzeugen
            </button>
          </form>
        )}
      </div>

      {/* Bestehende Feeds */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Registrierte Feeds ({feeds.length})
          </h3>
          <span className="text-xs text-slate-500">
            Token-Speicherung: SHA-256 Hash (`plugin_calendar.ical_feeds`)
          </span>
        </div>

        {feeds.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <KeyRound className="mx-auto h-5 w-5 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              Noch keine Abo-Feeds für diesen Scope vorhanden
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Erstelle oben einen widerrufbaren Feed-Token für externe Kalender-Clients.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Bezeichnung</th>
                  <th className="px-5 py-2.5 font-medium">Token-Hash (gekürzt)</th>
                  <th className="px-5 py-2.5 font-medium">Erstellt</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Aktion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {feeds.map((feed) => (
                  <tr key={feed.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-900">{feed.label}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      sha256:{feed.tokenHash.slice(0, 14)}…
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Intl.DateTimeFormat('de-DE', {
                        dateStyle: 'medium',
                      }).format(new Date(feed.createdAt))}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium whitespace-nowrap">
                      <span className={feed.active ? 'text-emerald-700' : 'text-slate-400'}>
                        {feed.active ? 'Aktiv (Nur Lesend)' : 'Widerrufen'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {feed.active && canManageFeeds ? (
                        <button
                          type="button"
                          onClick={() => onRevokeFeed(feed.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-800 cursor-pointer"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Widerrufen
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
