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
      setError(
        err instanceof Error ? err.message : 'Kalender-Abo konnte nicht erstellt werden.',
      );
    }
  };

  const handleCopy = (url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="sl-panel p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-sl-heading">
              Kalender-Abos &amp; .ics-Export
            </h2>
            <p className="mt-1 text-sm text-sl-muted">
              Lese-Abonnements für Apple Kalender, Google Calendar oder Outlook (
              {scopeType === 'user' ? 'Persönlicher Kalender & alle Bereiche' : scopeLabel}).
            </p>
          </div>

          <button
            type="button"
            onClick={onExportScopeIcs}
            className="sl-btn-secondary"
          >
            <Download className="h-4 w-4" />
            Alle Termine als .ics laden
          </button>
        </div>

        {manageBlockedReason && (
          <div className="mt-4 rounded-lg border border-sl-border bg-sl-surface-2 px-3.5 py-2.5 text-xs text-sl-text">
            {manageBlockedReason}
          </div>
        )}

        {error && (
          <div
            className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'var(--sl-danger, #dc2626)',
              backgroundColor: 'var(--sl-danger-soft, #fef2f2)',
              color: 'var(--sl-danger, #b91c1c)',
            }}
          >
            {error}
          </div>
        )}

        {newlyCreatedUrl && (
          <div
            className="mt-4 rounded-lg border p-4 space-y-2"
            style={{
              borderColor: 'var(--sl-success, #16a34a)',
              backgroundColor: 'var(--sl-success-soft, #f0fdf4)',
            }}
          >
            <div
              className="text-xs font-semibold"
              style={{ color: 'var(--sl-success, #15803d)' }}
            >
              Neuer Abo-Link erstellt (wird aus Sicherheitsgründen nur einmal angezeigt)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <code className="break-all rounded border border-sl-border bg-sl-surface px-2.5 py-1.5 font-mono text-xs text-sl-text">
                {newlyCreatedUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(newlyCreatedUrl)}
                className="sl-btn-primary text-xs"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Kopiert' : 'Abo-Link kopieren'}
              </button>
            </div>
          </div>
        )}

        {canManageFeeds && (
          <form
            onSubmit={handleCreate}
            className="mt-5 flex flex-col gap-3 border-t border-sl-border pt-5 sm:flex-row"
          >
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Bezeichnung, z. B. Eltern-Kalender oder Trainerteam iPhone"
              className="sl-input flex-1"
            />
            <button type="submit" className="sl-btn-primary">
              <Plus className="h-4 w-4" />
              Neues Kalender-Abo erzeugen
            </button>
          </form>
        )}
      </div>

      <div className="sl-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-sl-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-sl-heading">
            Aktive &amp; widerrufene Abos ({feeds.length})
          </h3>
          <span className="text-xs text-sl-muted">Verschlüsselte Token-Prüfung</span>
        </div>

        {feeds.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <KeyRound className="mx-auto h-5 w-5 text-sl-subtle" />
            <p className="mt-2 text-sm font-medium text-sl-heading">
              Noch keine Kalender-Abos vorhanden
            </p>
            <p className="mt-0.5 text-xs text-sl-muted">
              Erstelle oben einen widerrufbaren Abo-Link für externe Kalender-Apps.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="sl-table">
              <thead className="border-b border-sl-border bg-sl-surface-2 text-xs text-sl-muted">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Bezeichnung</th>
                  <th className="px-5 py-2.5 font-medium">Prüfsumme</th>
                  <th className="px-5 py-2.5 font-medium">Erstellt</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Aktion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sl-border">
                {feeds.map((feed) => (
                  <tr key={feed.id} className="hover:bg-sl-hover">
                    <td className="px-5 py-3 font-medium text-sl-heading">{feed.label}</td>
                    <td className="px-5 py-3 font-mono text-xs text-sl-muted tabular-nums">
                      {feed.tokenHash.slice(0, 14)}…
                    </td>
                    <td className="px-5 py-3 text-xs text-sl-muted tabular-nums whitespace-nowrap">
                      {new Intl.DateTimeFormat('de-DE', {
                        dateStyle: 'medium',
                      }).format(new Date(feed.createdAt))}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        style={{
                          color: feed.active
                            ? 'var(--sl-success, #15803d)'
                            : 'var(--sl-subtle, #94a3b8)',
                        }}
                      >
                        {feed.active ? 'Aktiv (Nur Lesend)' : 'Widerrufen'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {feed.active && canManageFeeds ? (
                        <button
                          type="button"
                          onClick={() => onRevokeFeed(feed.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                          style={{ color: 'var(--sl-danger, #b91c1c)' }}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Widerrufen
                        </button>
                      ) : (
                        <span className="text-xs text-sl-subtle">—</span>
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
