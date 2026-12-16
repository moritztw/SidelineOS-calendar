import { useState } from 'react';
import { Calendar, Check, Copy, Download, RefreshCw } from 'lucide-react';
import type { PluginScopeType } from '../sdk-types';

interface FeedsViewProps {
  scopeType: PluginScopeType;
  scopeLabel: string;
  feedUrl: string | null;
  canRotateFeed: boolean;
  onRotateFeed?: () => Promise<void>;
  onExportScopeIcs: () => void;
}

export function FeedsView({
  scopeType,
  scopeLabel,
  feedUrl,
  canRotateFeed,
  onRotateFeed,
  onExportScopeIcs,
}: FeedsViewProps) {
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const webcalUrl = feedUrl ? feedUrl.replace(/^https?:\/\//i, 'webcal://') : null;

  const handleCopy = () => {
    if (!feedUrl) return;
    void navigator.clipboard?.writeText(feedUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleRotate = async () => {
    if (!onRotateFeed) return;
    setError(null);
    setRotating(true);
    try {
      await onRotateFeed();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Der Kalender-Link konnte nicht erneuert werden.',
      );
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="sl-p-calendar-stack-lg">
      <section className="sl-panel p-6 sl-p-calendar-stack-md">
        <div>
          <h2 className="text-lg font-semibold text-sl-heading">
            Kalender-Abo (iCal-Link)
          </h2>
          <p className="mt-1 text-sm text-sl-muted">
            {scopeType === 'user'
              ? 'Dieser Link enthält alle deine persönlichen Termine sowie die Termine aller Bereiche, in denen du Mitglied bist.'
              : `Dieser Link enthält alle Termine für „${scopeLabel}“. Füge ihn als Kalender-Abonnement in Apple Kalender, Google Kalender oder Outlook ein.`}
          </p>
        </div>

        {error && (
          <div className="sl-p-calendar-alert sl-p-calendar-alert-danger">
            {error}
          </div>
        )}

        {feedUrl ? (
          <div className="sl-p-calendar-stack-sm">
            <div className="sl-p-calendar-feed-form" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
              <input
                type="text"
                readOnly
                value={feedUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="iCal-Abo-Link"
                className="sl-input sl-p-calendar-feed-input font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="sl-btn-primary"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Kopiert' : 'Link kopieren'}
              </button>
            </div>

            <div className="sl-p-calendar-header-actions">
              {webcalUrl && (
                <a
                  href={webcalUrl}
                  className="sl-btn-secondary"
                >
                  <Calendar className="h-4 w-4" />
                  In Kalender-App abonnieren
                </a>
              )}

              {canRotateFeed && onRotateFeed && (
                <button
                  type="button"
                  disabled={rotating}
                  onClick={() => void handleRotate()}
                  className="sl-btn-ghost text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {rotating ? 'Wird erneuert…' : 'Link zurücksetzen'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="sl-p-calendar-alert">
            Der Kalender-Link wird geladen…
          </div>
        )}
      </section>

      <section className="sl-panel p-6">
        <div className="sl-p-calendar-header" style={{ alignItems: 'center' }}>
          <div>
            <h2 className="text-base font-semibold text-sl-heading">
              Einmaliger .ics-Download
            </h2>
            <p className="mt-1 text-sm text-sl-muted">
              Lädt alle aktuellen Termine dieser Ansicht als einzelne .ics-Datei für den manuellen Import herunter.
            </p>
          </div>

          <button
            type="button"
            onClick={onExportScopeIcs}
            className="sl-btn-secondary"
          >
            <Download className="h-4 w-4" />
            Als .ics herunterladen
          </button>
        </div>
      </section>
    </div>
  );
}
