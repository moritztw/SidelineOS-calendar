import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { SearchEntityResult } from '../plugin/sdk-types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearch: (query: string) => SearchEntityResult[];
  onNavigateUri: (uri: string) => void;
}

/**
 * Core ⌘K Globale Suche (`searchEntities`, max. 10 Treffer, URI-Auflösung).
 */
export function GlobalSearchModal({
  isOpen,
  onClose,
  onSearch,
  onNavigateUri,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const results = onSearch(query);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 pt-20 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Globale Suche"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Termine über searchEntities durchsuchen (Titel, Ort, Kategorie)…"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Suche schließen"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto">
          {!query.trim() ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Gib z. B. <span className="font-medium text-slate-700">Punktspiel</span>,{' '}
              <span className="font-medium text-slate-700">Training</span>,{' '}
              <span className="font-medium text-slate-700">Halle</span> oder{' '}
              <span className="font-medium text-slate-700">Videoanalyse</span> ein. Maximal 10
              Treffer via <code className="font-mono">searchEntities</code>.
            </div>
          ) : results.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Keine passenden Termine für „{query}“ gefunden.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((hit) => (
                <li key={hit.entityUri}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateUri(hit.entityUri);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: hit.accentColor ?? '#475569' }}
                        />
                        <span className="truncate text-sm font-medium text-slate-900">
                          {hit.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                        <span>{hit.spaceName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{hit.subtitle}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {hit.entityUri}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span>URI-Auflösung: sideline://calendar/event/:id</span>
          <span>ESC zum Schließen</span>
        </div>
      </div>
    </div>
  );
}
