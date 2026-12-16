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
      className="sl-p-calendar-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="sl-panel w-full max-w-xl shadow-xl">
        <div className="flex items-center justify-between border-b border-sl-border px-6 py-4">
          <div>
            <h2 id="event-modal-title" className="text-base font-semibold text-sl-heading">
              {initialEvent ? 'Termin bearbeiten' : 'Neuen Termin erstellen'}
            </h2>
            <p className="text-xs text-sl-muted">Kalender: {scopeLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dialog schließen"
            className="sl-btn-ghost p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto p-6 space-y-4"
          style={{ maxHeight: '80vh' }}
        >
          {displayError && (
            <div
              className="rounded-lg border px-3.5 py-2.5 text-xs font-medium"
              style={{
                borderColor: 'var(--sl-danger, #dc2626)',
                backgroundColor: 'var(--sl-danger-soft, #fef2f2)',
                color: 'var(--sl-danger, #b91c1c)',
              }}
            >
              {displayError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-sl-text">Titel</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Mannschaftstraining · Pressing & Standards"
              className="sl-input mt-1"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-sl-text">Datum</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="sl-input mt-1 tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sl-text">Beginn</label>
              <input
                type="time"
                value={startTime}
                disabled={allDay}
                onChange={(e) => setStartTime(e.target.value)}
                className="sl-input mt-1 tabular-nums disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sl-text">Ende</label>
              <input
                type="time"
                value={endTime}
                disabled={allDay}
                onChange={(e) => setEndTime(e.target.value)}
                className="sl-input mt-1 tabular-nums disabled:opacity-50"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-sl-text cursor-pointer">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="h-4 w-4 rounded border-sl-border-strong"
            />
            Ganztägiger Termin (Europe/Berlin)
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-sl-text">Kategorie</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                className="sl-input mt-1"
              >
                {(Object.keys(CATEGORY_LABELS_DE) as CalendarEventCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS_DE[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-sl-text">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CalendarEventStatus)}
                className="sl-input mt-1"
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
            <label className="block text-xs font-medium text-sl-text">Ort</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z. B. Sportpark Nord · Kunstrasen B"
              className="sl-input mt-1"
            />
          </div>

          <div className="rounded-lg border border-sl-border bg-sl-surface-2 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-sl-text">Wiederholung</label>
              <select
                value={freq}
                onChange={(e) => setFreq(e.target.value as RecurrenceFrequency | 'NONE')}
                className="sl-input py-1 text-xs"
                style={{ width: 'auto' }}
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
                          ? 'border-sl-accent bg-sl-accent text-sl-accent-contrast'
                          : 'border-sl-border-strong bg-sl-surface text-sl-text hover:bg-sl-hover'
                      }`}
                    >
                      {wd.label}
                    </button>
                  );
                })}
              </div>
            )}

            {freq !== 'NONE' && (
              <div className="flex items-center gap-3 text-xs text-sl-muted">
                <span>Anzahl Termine:</span>
                <input
                  type="number"
                  min={2}
                  max={52}
                  value={count}
                  onChange={(e) => setCount(Math.max(2, Number(e.target.value) || 2))}
                  className="sl-input py-1 text-xs tabular-nums"
                  style={{ width: '5rem' }}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-sl-text">Beschreibung</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hinweise zu Treffpunkt, Ausrüstung oder Ablauf..."
              className="sl-input mt-1"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-sl-border pt-4">
            <button type="button" onClick={onClose} className="sl-btn-secondary">
              Abbrechen
            </button>
            <button type="submit" className="sl-btn-primary">
              {initialEvent ? 'Änderungen speichern' : 'Termin speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
