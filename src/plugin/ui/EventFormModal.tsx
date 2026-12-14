import React, { useState } from 'react';
import { X } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventStatus,
  CreateCalendarEventInput,
} from '../sdk-types';
import {
  buildRRule,
  parseRRule,
  type RecurrenceFrequency,
} from '../backend/rrule';
import { CATEGORY_LABELS_DE, STATUS_LABELS_DE } from './formatters';

interface EventFormModalProps {
  initialEvent?: CalendarEvent | null;
  defaultDateIso?: string;
  scopeLabel: string;
  onClose: () => void;
  onSubmit: (
    payload: Omit<CreateCalendarEventInput, 'ownerScopeType' | 'ownerScopeId'>,
  ) => void;
  errorMessage?: string | null;
}

const WEEKDAYS = [
  { code: 'MO', label: 'Mo' },
  { code: 'TU', label: 'Di' },
  { code: 'WE', label: 'Mi' },
  { code: 'TH', label: 'Do' },
  { code: 'FR', label: 'Fr' },
  { code: 'SA', label: 'Sa' },
  { code: 'SU', label: 'So' },
] as const;

function toDateInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EventFormModal({
  initialEvent,
  defaultDateIso,
  scopeLabel,
  onClose,
  onSubmit,
  errorMessage,
}: EventFormModalProps) {
  const baseDateIso = initialEvent?.startsAt ?? defaultDateIso ?? new Date().toISOString();
  const baseEndIso =
    initialEvent?.endsAt ??
    new Date(new Date(baseDateIso).getTime() + 90 * 60 * 1000).toISOString();

  const existingRule = parseRRule(initialEvent?.rrule);

  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [date, setDate] = useState(toDateInputValue(baseDateIso));
  const [startTime, setStartTime] = useState(
    initialEvent ? toTimeInputValue(baseDateIso) : '18:30',
  );
  const [endTime, setEndTime] = useState(
    initialEvent ? toTimeInputValue(baseEndIso) : '20:00',
  );
  const [allDay, setAllDay] = useState(initialEvent?.allDay ?? false);
  const [location, setLocation] = useState(initialEvent?.location ?? '');
  const [category, setCategory] = useState<CalendarEventCategory>(
    initialEvent?.category ?? 'training',
  );
  const [status, setStatus] = useState<CalendarEventStatus>(
    initialEvent?.status ?? 'SCHEDULED',
  );
  const [description, setDescription] = useState(initialEvent?.description ?? '');

  const [freq, setFreq] = useState<RecurrenceFrequency | 'NONE'>(
    existingRule?.freq ?? 'NONE',
  );
  const [byDay, setByDay] = useState<string[]>(existingRule?.byDay ?? ['TU', 'TH']);
  const [count, setCount] = useState<number>(existingRule?.count ?? 8);
  const [localError, setLocalError] = useState<string | null>(null);

  const toggleDay = (code: string) => {
    setByDay((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!title.trim()) {
      setLocalError('Bitte einen Titel für den Termin angeben.');
      return;
    }

    const startsAt = allDay
      ? new Date(`${date}T00:00:00`).toISOString()
      : new Date(`${date}T${startTime}:00`).toISOString();
    const endsAt = allDay
      ? new Date(`${date}T23:59:00`).toISOString()
      : new Date(`${date}T${endTime}:00`).toISOString();

    if (new Date(endsAt).getTime() < new Date(startsAt).getTime()) {
      setLocalError('Der Endzeitpunkt muss nach dem Startzeitpunkt liegen.');
      return;
    }

    const rrule = buildRRule({
      freq,
      byDay: freq === 'WEEKLY' ? byDay : undefined,
      count: freq !== 'NONE' ? count : undefined,
    });

    onSubmit({
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      category,
      startsAt,
      endsAt,
      allDay,
      timezone: 'Europe/Berlin',
      rrule,
      status,
    });
  };

  const displayError = errorMessage || localError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="event-modal-title" className="text-base font-semibold text-slate-900">
              {initialEvent ? 'Termin bearbeiten' : 'Neuen Termin erstellen'}
            </h2>
            <p className="text-xs text-slate-500">Ziel-Scope: {scopeLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dialog schließen"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] overflow-y-auto p-6 space-y-4">
          {displayError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {displayError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Titel</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Mannschaftstraining · Pressing & Standards"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Datum</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Beginn</label>
              <input
                type="time"
                value={startTime}
                disabled={allDay}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Ende</label>
              <input
                type="time"
                value={endTime}
                disabled={allDay}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Ganztägiger Termin (Europe/Berlin)
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Kategorie</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {(Object.keys(CATEGORY_LABELS_DE) as CalendarEventCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS_DE[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CalendarEventStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {(Object.keys(STATUS_LABELS_DE) as CalendarEventStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS_DE[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Ort</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z. B. Sportpark Nord · Kunstrasen B"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">
                Wiederholung (RFC 5545 RRULE)
              </label>
              <select
                value={freq}
                onChange={(e) => setFreq(e.target.value as RecurrenceFrequency | 'NONE')}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="NONE">Einmalig</option>
                <option value="DAILY">Täglich</option>
                <option value="WEEKLY">Wöchentlich</option>
                <option value="MONTHLY">Monatlich</option>
              </select>
            </div>

            {freq === 'WEEKLY' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {WEEKDAYS.map((wd) => {
                  const active = byDay.includes(wd.code);
                  return (
                    <button
                      key={wd.code}
                      type="button"
                      onClick={() => toggleDay(wd.code)}
                      className={`h-8 w-9 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {wd.label}
                    </button>
                  );
                })}
              </div>
            )}

            {freq !== 'NONE' && (
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span>Anzahl Termine:</span>
                <input
                  type="number"
                  min={2}
                  max={52}
                  value={count}
                  onChange={(e) => setCount(Math.max(2, Number(e.target.value) || 2))}
                  className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs tabular-nums text-slate-900"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Beschreibung</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hinweise zu Treffpunkt, Ausrüstung oder Ablauf..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {initialEvent ? 'Änderungen speichern' : 'Termin speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
