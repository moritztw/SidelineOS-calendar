import React, { useState } from 'react';
import { X } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventStatus,
  CreateCalendarEventInput,
  SeriesMutationScope,
} from '../sdk-types';
import {
  buildRRule,
  formatRRuleHumanDe,
  parseRRule,
  type RecurrenceFrequency,
} from '../backend/rrule';
import { CATEGORY_LABELS_DE, STATUS_LABELS_DE } from './formatters';

export type EventFormSubmitPayload = Omit<
  CreateCalendarEventInput,
  'ownerScopeType' | 'ownerScopeId'
> & {
  applyToSeries?: SeriesMutationScope;
};

interface EventFormModalProps {
  initialEvent?: CalendarEvent | null;
  defaultDateIso?: string;
  scopeLabel: string;
  onClose: () => void;
  onSubmit: (payload: EventFormSubmitPayload) => void;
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
  const isEditingSeriesOccurrence = Boolean(
    initialEvent && (initialEvent.rrule || initialEvent.recurrenceParentId),
  );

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
  const [applyToSeries, setApplyToSeries] = useState<SeriesMutationScope>('single');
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

    const rrule = isEditingSeriesOccurrence
      ? initialEvent?.rrule ?? null
      : buildRRule({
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
      ...(isEditingSeriesOccurrence ? { applyToSeries } : {}),
    });
  };

  const displayError = errorMessage || localError;

  return (
    <div
      className="sl-p-calendar-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={onClose}
    >
      <div
        className="sl-p-calendar-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sl-p-calendar-modal-header">
          <div>
            <h2 id="event-modal-title" className="text-base font-semibold text-sl-heading">
              {initialEvent ? 'Termin bearbeiten' : 'Neuen Termin erstellen'}
            </h2>
            <p className="mt-0.5 text-xs text-sl-muted">Kalender: {scopeLabel}</p>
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

        <form onSubmit={handleSubmit} className="sl-p-calendar-modal-form">
          <div className="sl-p-calendar-modal-body">
            {displayError && (
              <div className="sl-p-calendar-alert sl-p-calendar-alert-danger font-medium">
                {displayError}
              </div>
            )}

            <div>
              <label className="sl-p-calendar-label">Titel</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="z. B. Mannschaftstraining · Pressing & Standards"
                className="sl-input sl-p-calendar-field-input"
                required
              />
            </div>

            <div className="sl-p-calendar-form-grid-3">
              <div>
                <label className="sl-p-calendar-label">Datum</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="sl-input sl-p-calendar-field-input tabular-nums"
                  required
                />
              </div>

              <div>
                <label className="sl-p-calendar-label">Beginn</label>
                <input
                  type="time"
                  value={startTime}
                  disabled={allDay}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="sl-input sl-p-calendar-field-input tabular-nums disabled:opacity-50"
                />
              </div>

              <div>
                <label className="sl-p-calendar-label">Ende</label>
                <input
                  type="time"
                  value={endTime}
                  disabled={allDay}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="sl-input sl-p-calendar-field-input tabular-nums disabled:opacity-50"
                />
              </div>
            </div>

            <label className="sl-p-calendar-check-label">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 rounded border-sl-border-strong"
              />
              <span>Ganztägiger Termin (Europe/Berlin)</span>
            </label>

            <div className="sl-p-calendar-form-grid-2">
              <div>
                <label className="sl-p-calendar-label">Kategorie</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                  className="sl-input sl-p-calendar-field-input"
                >
                  {(Object.keys(CATEGORY_LABELS_DE) as CalendarEventCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS_DE[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="sl-p-calendar-label">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CalendarEventStatus)}
                  className="sl-input sl-p-calendar-field-input"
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
              <label className="sl-p-calendar-label">Ort</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="z. B. Sportpark Nord · Kunstrasen B"
                className="sl-input sl-p-calendar-field-input"
              />
            </div>

            {isEditingSeriesOccurrence ? (
              <div className="sl-p-calendar-recurrence-box">
                <div className="sl-p-calendar-recurrence-row">
                  <span className="text-xs font-medium text-sl-text">
                    Änderung anwenden auf
                  </span>
                  <span className="text-xs text-sl-muted">
                    Serie: {formatRRuleHumanDe(initialEvent?.rrule)}
                  </span>
                </div>
                <div className="sl-p-calendar-series-scope-list">
                  {(
                    [
                      {
                        id: 'single',
                        label: 'Nur diesen Einzeltermin (Status, Zeit & Ort unabhängig)',
                      },
                      {
                        id: 'future',
                        label: 'Diesen und alle zukünftigen Termine der Serie',
                      },
                      {
                        id: 'all',
                        label: 'Alle Termine der Serie',
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className="sl-p-calendar-series-scope-option"
                    >
                      <input
                        type="radio"
                        name="series-edit-scope"
                        value={opt.id}
                        checked={applyToSeries === opt.id}
                        onChange={() => setApplyToSeries(opt.id)}
                        className="mt-0.5 h-3.5 w-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div className="sl-p-calendar-recurrence-box">
                <div className="sl-p-calendar-recurrence-row">
                  <label className="text-xs font-medium text-sl-text">Wiederholung</label>
                  <select
                    value={freq}
                    onChange={(e) => setFreq(e.target.value as RecurrenceFrequency | 'NONE')}
                    className="sl-input sl-p-calendar-select-auto text-xs"
                  >
                    <option value="NONE">Einmalig</option>
                    <option value="DAILY">Täglich</option>
                    <option value="WEEKLY">Wöchentlich</option>
                    <option value="MONTHLY">Monatlich</option>
                  </select>
                </div>

                {freq === 'WEEKLY' && (
                  <div className="sl-p-calendar-header-actions">
                    {WEEKDAYS.map((wd) => {
                      const active = byDay.includes(wd.code);
                      return (
                        <button
                          key={wd.code}
                          type="button"
                          onClick={() => toggleDay(wd.code)}
                          className={`sl-p-calendar-weekday-btn ${
                            active ? 'sl-p-calendar-weekday-btn-active' : ''
                          }`}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {freq !== 'NONE' && (
                  <div className="sl-p-calendar-header-actions text-xs text-sl-muted">
                    <span>Anzahl Einzeltermine:</span>
                    <input
                      type="number"
                      min={2}
                      max={52}
                      value={count}
                      onChange={(e) => setCount(Math.max(2, Number(e.target.value) || 2))}
                      className="sl-input sl-p-calendar-number-input tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="sl-p-calendar-label">Beschreibung</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Hinweise zu Treffpunkt, Ausrüstung oder Ablauf..."
                className="sl-input sl-p-calendar-field-input"
              />
            </div>
          </div>

          <div className="sl-p-calendar-modal-footer">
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
