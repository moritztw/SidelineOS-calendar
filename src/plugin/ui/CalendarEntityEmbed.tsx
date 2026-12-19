import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Lock,
  MapPin,
  Repeat,
} from 'lucide-react';
import type {
  CalendarEvent,
  PluginEntityEmbedProps,
  PluginLaufzeitKontext,
  ScopeTyp,
} from '../sdk-types';
import { formatRRuleHumanDe } from '../backend/rrule';
import {
  CATEGORY_LABELS_DE,
  formatFullDateTimeDe,
  formatShortDateDe,
  formatTimeRangeDe,
  resolveEventSpace,
  STATUS_LABELS_DE,
} from './formatters';
import { UpcomingEventsWidget } from './UpcomingEventsWidget';

function getApiBasePath(ctx: PluginLaufzeitKontext): string {
  if (ctx.activeScope.type === 'space' && ctx.activeScope.spaceId) {
    return `/api/v3/plugins/calendar/spaces/${encodeURIComponent(ctx.activeScope.spaceId)}`;
  }
  return '/api/v3/plugins/calendar/me';
}

async function fetchCalendarJson<T>(
  ctx: PluginLaufzeitKontext,
  subPath: string,
): Promise<T | null> {
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  const res =
    typeof ctx.apiFetch === 'function'
      ? await ctx.apiFetch(normalized)
      : await fetch(`${getApiBasePath(ctx)}${normalized}`, {
          credentials: 'include',
        });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

function parseEventId(uri: string, fallbackId: string): string {
  const match = /\/calendar\/event\/([^/?#]+)/i.exec(uri);
  return match?.[1] ? decodeURIComponent(match[1]) : fallbackId;
}

function isUpcomingPreset(props: PluginEntityEmbedProps): boolean {
  return (
    props.entityType === 'preset' ||
    props.presetId === 'upcoming-events' ||
    /\/calendar\/preset\/upcoming-events/i.test(props.uri)
  );
}

function extractResolvedEvent(
  resolved: PluginEntityEmbedProps['resolved'],
): CalendarEvent | null {
  const raw = resolved?.data?.event;
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<CalendarEvent>;
  if (!candidate.id || !candidate.title || !candidate.startsAt || !candidate.endsAt) {
    return null;
  }
  return candidate as CalendarEvent;
}

function extractResolvedPresetEvents(
  resolved: PluginEntityEmbedProps['resolved'],
): CalendarEvent[] | null {
  const raw = resolved?.data?.events;
  if (!Array.isArray(raw)) return null;
  return raw as CalendarEvent[];
}

export function CalendarEntityEmbed(props: PluginEntityEmbedProps) {
  const { uri, id, mode, resolved, subjectMode, subjectUserUuid, ctx } = props;
  const isPreset = isUpcomingPreset(props);

  const initialPresetEvents = useMemo(
    () => (isPreset ? extractResolvedPresetEvents(resolved) : null),
    [isPreset, resolved],
  );
  const initialEvent = useMemo(
    () => (!isPreset ? extractResolvedEvent(resolved) : null),
    [isPreset, resolved],
  );

  const [presetEvents, setPresetEvents] = useState<CalendarEvent[]>(
    initialPresetEvents ?? [],
  );
  const [loadedEvent, setLoadedEvent] = useState<CalendarEvent | null>(initialEvent);

  useEffect(() => {
    if (initialPresetEvents) {
      setPresetEvents(initialPresetEvents);
    }
  }, [initialPresetEvents]);

  useEffect(() => {
    if (initialEvent) {
      setLoadedEvent(initialEvent);
    }
  }, [initialEvent]);

  // Live-Fallback für Preset `upcoming-events`, falls Core keine `resolved.data.events` mitgibt
  useEffect(() => {
    if (!isPreset || initialPresetEvents !== null) return;
    let active = true;
    void fetchCalendarJson<{ events?: CalendarEvent[] }>(ctx, '/events')
      .then((payload) => {
        if (!active || !payload?.events) return;
        let list = payload.events;
        if (
          (subjectMode === 'pin_creator' || subjectMode === 'member') &&
          subjectUserUuid
        ) {
          list = list.filter((ev) => ev.createdBy === subjectUserUuid);
        }
        setPresetEvents(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ctx, isPreset, initialPresetEvents, subjectMode, subjectUserUuid]);

  // Live-Fallback für einzelnes Event, falls Core noch keine `resolved.data.event` liefert
  useEffect(() => {
    if (isPreset || initialEvent || resolved?.accessible === false) return;
    const eventId = parseEventId(uri, id);
    if (!eventId) return;
    let active = true;
    void fetchCalendarJson<{ event?: CalendarEvent }>(
      ctx,
      `/events/${encodeURIComponent(eventId)}`,
    )
      .then((payload) => {
        if (active && payload?.event) {
          setLoadedEvent(payload.event);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ctx, isPreset, initialEvent, resolved?.accessible, uri, id]);

  const openUri = (targetUri: string, fallbackRoute?: string) => {
    if (ctx.navigateToUri) {
      ctx.navigateToUri(targetUri);
    } else if (fallbackRoute !== undefined) {
      ctx.navigateToView?.(fallbackRoute);
    }
  };

  // --- Preset: `upcoming-events` ---
  if (isPreset) {
    const scopeType: ScopeTyp = ctx.activeScope.type === 'space' ? 'space' : 'user';
    const scopeLabel =
      typeof resolved?.data?.scopeLabel === 'string'
        ? resolved.data.scopeLabel
        : scopeType === 'user'
          ? 'Mein Kalender'
          : ctx.space?.name ?? 'Kalender';

    return (
      <UpcomingEventsWidget
        scopeType={scopeType}
        scopeLabel={scopeLabel}
        events={presetEvents}
        memberSpaces={ctx.memberSpaces}
        embedded
        onOpenEvent={(eventId) =>
          openUri(`sideline://calendar/event/${eventId}`, `event/${eventId}`)
        }
        onOpenCalendar={() => openUri('sideline://calendar', '')}
      />
    );
  }

  // --- Geschützter / nicht zugänglicher Termin ---
  if (resolved && !resolved.accessible) {
    if (mode === 'chip') {
      return (
        <span className="sl-p-calendar-embed-chip sl-p-calendar-embed-locked">
          <Lock className="h-3.5 w-3.5 shrink-0 text-sl-subtle" />
          <span className="truncate">{resolved.title || 'Geschützter Termin'}</span>
        </span>
      );
    }
    return (
      <div className="sl-card p-4 flex items-center gap-3 text-sm text-sl-muted">
        <Lock className="h-4 w-4 shrink-0 text-sl-subtle" />
        <div className="min-w-0">
          <p className="font-medium text-sl-heading">
            {resolved.title || 'Geschützter Inhalt'}
          </p>
          <p className="text-xs text-sl-muted">
            Keine Leseberechtigung für diesen Termin.
          </p>
        </div>
      </div>
    );
  }

  const eventId = loadedEvent?.id ?? parseEventId(uri, id);
  const targetUri = `sideline://calendar/event/${eventId}`;
  const title = loadedEvent?.title ?? resolved?.title ?? 'Termin';
  const spaceInfo = loadedEvent
    ? resolveEventSpace(
        loadedEvent.ownerScopeType,
        loadedEvent.ownerScopeId,
        ctx.memberSpaces,
      )
    : {
        label:
          typeof resolved?.data?.spaceName === 'string'
            ? resolved.data.spaceName
            : resolved?.badge ?? 'Kalender',
        accentColor: resolved?.accentColor ?? '#475569',
      };
  const isCancelled = loadedEvent?.status === 'CANCELLED';

  // --- Modus 1: `chip` ---
  if (mode === 'chip') {
    const shortWhen = loadedEvent
      ? `${formatShortDateDe(loadedEvent.startsAt)} · ${formatTimeRangeDe(
          loadedEvent.startsAt,
          loadedEvent.endsAt,
          loadedEvent.allDay,
        )}`
      : resolved?.subtitle ?? '';

    return (
      <button
        type="button"
        onClick={() => openUri(targetUri, `event/${eventId}`)}
        className="sl-p-calendar-embed-chip"
      >
        <span
          className="sl-p-calendar-swatch"
          style={{ backgroundColor: spaceInfo.accentColor }}
          aria-hidden="true"
        />
        <Calendar className="h-3.5 w-3.5 shrink-0 text-sl-muted" />
        <span
          className={`truncate font-medium ${
            isCancelled ? 'text-sl-subtle line-through' : 'text-sl-heading'
          }`}
        >
          {title}
        </span>
        {shortWhen && (
          <span className="truncate text-xs text-sl-muted tabular-nums">
            · {shortWhen}
          </span>
        )}
      </button>
    );
  }

  // --- Modus 2: `card` ---
  if (mode === 'card') {
    const timeLabel = loadedEvent
      ? `${formatShortDateDe(loadedEvent.startsAt)} · ${formatTimeRangeDe(
          loadedEvent.startsAt,
          loadedEvent.endsAt,
          loadedEvent.allDay,
        )}`
      : resolved?.subtitle ?? '';

    return (
      <div className="sl-card sl-p-calendar-embed-card">
        <div className="sl-p-calendar-inline-meta text-xs text-sl-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-sl-text">
            <span
              className="sl-p-calendar-swatch"
              style={{ backgroundColor: spaceInfo.accentColor }}
              aria-hidden="true"
            />
            {spaceInfo.label}
          </span>
          {loadedEvent && (
            <>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS_DE[loadedEvent.category]}</span>
            </>
          )}
          {loadedEvent && loadedEvent.status !== 'SCHEDULED' && (
            <>
              <span aria-hidden="true">·</span>
              <span
                style={{
                  fontWeight: 500,
                  color:
                    loadedEvent.status === 'CANCELLED'
                      ? 'var(--sl-danger, #b91c1c)'
                      : 'var(--sl-warning, #b45309)',
                }}
              >
                {STATUS_LABELS_DE[loadedEvent.status]}
              </span>
            </>
          )}
        </div>

        <div className="sl-p-calendar-embed-card-row">
          <div className="min-w-0 flex-1">
            <h4
              className={`truncate text-sm font-semibold ${
                isCancelled ? 'text-sl-subtle line-through' : 'text-sl-heading'
              }`}
            >
              {title}
            </h4>
            {timeLabel && (
              <p className="mt-0.5 text-xs text-sl-muted tabular-nums">
                {timeLabel}
              </p>
            )}
            {loadedEvent?.location && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-sl-muted">
                <MapPin className="h-3 w-3 shrink-0 text-sl-subtle" />
                <span className="truncate">{loadedEvent.location}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => openUri(targetUri, `event/${eventId}`)}
            className="sl-btn-secondary py-1.5 px-2.5 text-xs shrink-0"
          >
            Öffnen
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // --- Modus 3: `embed` ---
  return (
    <article className="sl-panel sl-p-calendar-embed-full sl-p-calendar-stack-sm">
      <div className="sl-p-calendar-embed-card-row">
        <div className="min-w-0 flex-1">
          <div className="sl-p-calendar-inline-meta text-xs text-sl-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-sl-text">
              <span
                className="sl-p-calendar-swatch-md"
                style={{ backgroundColor: spaceInfo.accentColor }}
                aria-hidden="true"
              />
              {spaceInfo.label}
            </span>
            {loadedEvent && (
              <>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS_DE[loadedEvent.category]}</span>
                <span aria-hidden="true">·</span>
                <span>{STATUS_LABELS_DE[loadedEvent.status]}</span>
              </>
            )}
          </div>
          <h3
            className={`mt-1 text-base font-semibold ${
              isCancelled ? 'text-sl-subtle line-through' : 'text-sl-heading'
            }`}
          >
            {title}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => openUri(targetUri, `event/${eventId}`)}
          className="sl-btn-secondary py-1.5 px-3 text-xs shrink-0"
        >
          Termin öffnen
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {loadedEvent ? (
        <dl className="sl-p-calendar-meta-grid text-xs">
          <div>
            <dt className="text-sl-muted">Zeitraum</dt>
            <dd className="mt-0.5 font-medium text-sl-heading tabular-nums">
              {formatFullDateTimeDe(
                loadedEvent.startsAt,
                loadedEvent.endsAt,
                loadedEvent.allDay,
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sl-muted">Ort</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-medium text-sl-heading">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-sl-subtle" />
              <span>{loadedEvent.location || 'Kein Ort hinterlegt'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-sl-muted">Wiederholung</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-medium text-sl-heading">
              <Repeat className="h-3.5 w-3.5 shrink-0 text-sl-subtle" />
              <span>{formatRRuleHumanDe(loadedEvent.rrule)}</span>
            </dd>
          </div>
        </dl>
      ) : (
        resolved?.summaryFields &&
        resolved.summaryFields.length > 0 && (
          <dl className="sl-p-calendar-meta-grid text-xs">
            {resolved.summaryFields.map((field) => (
              <div key={field.label}>
                <dt className="text-sl-muted">{field.label}</dt>
                <dd className="mt-0.5 font-medium text-sl-heading">{field.value}</dd>
              </div>
            ))}
          </dl>
        )
      )}

      {loadedEvent?.description && (
        <p className="text-sm leading-relaxed text-sl-text whitespace-pre-line">
          {loadedEvent.description}
        </p>
      )}
    </article>
  );
}
