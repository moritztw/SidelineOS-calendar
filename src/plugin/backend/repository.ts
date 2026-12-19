import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventStatus,
  CreateCalendarEventInput,
  IcalFeedRecord,
  PluginDatabaseClient,
  PluginScopeType,
  SeriesMutationScope,
  UpdateCalendarEventInput,
} from '../sdk-types';
import { generateSeriesOccurrenceDates } from './rrule';

interface EventRow {
  id: string;
  owner_scope_type: PluginScopeType;
  owner_scope_id: string;
  title: string;
  description: string;
  location: string;
  category: CalendarEventCategory;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  timezone: string;
  rrule: string | null;
  recurrence_parent_id: string | null;
  series_materialized?: boolean;
  status: CalendarEventStatus;
  accent_color: string | null;
  created_by: string;
  updated_at: string;
  created_at: string;
}

interface IcalFeedRow {
  id: string;
  token_hash: string;
  feed_token?: string | null;
  member_space_ids?: string[] | string | null;
  owner_scope_type: PluginScopeType;
  owner_scope_id: string;
  created_by: string;
  label: string;
  active: boolean;
  created_at: string;
}

function parseMemberSpaceIds(raw: string[] | string | null | undefined): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string')
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapEventRow(row: EventRow): CalendarEvent {
  return {
    id: row.id,
    ownerScopeType: row.owner_scope_type,
    ownerScopeId: row.owner_scope_id,
    title: row.title,
    description: row.description,
    location: row.location,
    category: row.category,
    startsAt: new Date(row.starts_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
    allDay: row.all_day,
    timezone: row.timezone,
    rrule: row.rrule,
    recurrenceParentId: row.recurrence_parent_id,
    seriesMaterialized: Boolean(row.series_materialized),
    status: row.status,
    accentColor: row.accent_color,
    createdBy: row.created_by,
    updatedAt: new Date(row.updated_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapFeedRow(row: IcalFeedRow): IcalFeedRecord {
  return {
    id: row.id,
    tokenHash: row.token_hash,
    feedToken: row.feed_token ?? null,
    memberSpaceIds: parseMemberSpaceIds(row.member_space_ids),
    ownerScopeType: row.owner_scope_type,
    ownerScopeId: row.owner_scope_id,
    createdBy: row.created_by,
    label: row.label,
    active: row.active,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Mandantensicheres PostgreSQL-Repository für das Schema `plugin_calendar`.
 * Alle Queries sind streng parametrisiert und führen KEINE Cross-Schema-JOINs
 * gegen `core.*` oder fremde Plugin-Schemas aus.
 */
export class CalendarRepository {
  private readonly db: PluginDatabaseClient;

  constructor(db: PluginDatabaseClient) {
    this.db = db;
  }

  async listSpaceEvents(
    spaceId: string,
    grantedEventIds: ReadonlyArray<string> = [],
    range?: { from?: string; to?: string },
  ): Promise<CalendarEvent[]> {
    const params: unknown[] = [spaceId, grantedEventIds];
    let timeClause = '';
    if (range?.from) {
      params.push(range.from);
      timeClause += ` AND (ends_at >= $${params.length} OR (rrule IS NOT NULL AND series_materialized = FALSE))`;
    }
    if (range?.to) {
      params.push(range.to);
      timeClause += ` AND starts_at <= $${params.length}`;
    }

    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE (
        (owner_scope_type = 'space' AND owner_scope_id = $1)
        OR id = ANY($2::text[])
      )
      ${timeClause}
      ORDER BY starts_at ASC
    `;
    const result = await this.db.query<EventRow>(sql, params);
    return result.rows.map(mapEventRow);
  }

  /**
   * Aggregations-Abfrage für „Mein Kalender“ (`/me/calendar`) in einer einzigen
   * mandantensicheren SQL-Query gemäß Abschnitt 3 der Handshake-Vorlage.
   */
  async listUserAggregatedEvents(
    userId: string,
    memberSpaceIds: ReadonlyArray<string>,
    grantedEventIds: ReadonlyArray<string> = [],
    range?: { from?: string; to?: string },
  ): Promise<CalendarEvent[]> {
    const params: unknown[] = [userId, memberSpaceIds, grantedEventIds];
    let timeClause = '';
    if (range?.from) {
      params.push(range.from);
      timeClause += ` AND (ends_at >= $${params.length} OR (rrule IS NOT NULL AND series_materialized = FALSE))`;
    }
    if (range?.to) {
      params.push(range.to);
      timeClause += ` AND starts_at <= $${params.length}`;
    }

    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE (
        (owner_scope_type = 'user' AND owner_scope_id = $1)
        OR (owner_scope_type = 'space' AND owner_scope_id = ANY($2::text[]))
        OR id = ANY($3::text[])
      )
      ${timeClause}
      ORDER BY starts_at ASC
    `;
    const result = await this.db.query<EventRow>(sql, params);
    return result.rows.map(mapEventRow);
  }

  async getEventById(
    eventId: string,
    access: {
      userId: string;
      memberSpaceIds: ReadonlyArray<string>;
      grantedEventIds?: ReadonlyArray<string>;
    },
  ): Promise<CalendarEvent | null> {
    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE id = $1
        AND (
          (owner_scope_type = 'user' AND owner_scope_id = $2)
          OR (owner_scope_type = 'space' AND owner_scope_id = ANY($3::text[]))
          OR id = ANY($4::text[])
        )
      LIMIT 1
    `;
    const result = await this.db.query<EventRow>(sql, [
      eventId,
      access.userId,
      access.memberSpaceIds,
      access.grantedEventIds ?? [],
    ]);
    return result.rows[0] ? mapEventRow(result.rows[0]) : null;
  }

  async createEvent(
    id: string,
    input: CreateCalendarEventInput,
    createdBy: string,
    options?: {
      recurrenceParentId?: string | null;
      seriesMaterialized?: boolean;
    },
  ): Promise<CalendarEvent> {
    if (new Date(input.endsAt).getTime() < new Date(input.startsAt).getTime()) {
      throw new Error('Endzeitpunkt muss nach dem Startzeitpunkt liegen.');
    }

    const sql = `
      INSERT INTO plugin_calendar.events (
        id,
        owner_scope_type,
        owner_scope_id,
        title,
        description,
        location,
        category,
        starts_at,
        ends_at,
        all_day,
        timezone,
        rrule,
        recurrence_parent_id,
        series_materialized,
        status,
        accent_color,
        created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
      )
      RETURNING *
    `;
    const result = await this.db.query<EventRow>(sql, [
      id,
      input.ownerScopeType,
      input.ownerScopeId,
      input.title.trim(),
      (input.description ?? '').trim(),
      (input.location ?? '').trim(),
      input.category ?? 'general',
      input.startsAt,
      input.endsAt,
      Boolean(input.allDay),
      input.timezone ?? 'Europe/Berlin',
      input.rrule ?? null,
      options?.recurrenceParentId ?? null,
      Boolean(options?.seriesMaterialized),
      input.status ?? 'SCHEDULED',
      input.accentColor ?? null,
      createdBy,
    ]);
    return mapEventRow(result.rows[0]);
  }

  /**
   * Erstellt einen Einzeltermin oder materialisiert eine Terminserie sofort
   * in eigenständige Einzeltermine (jeweils eigene ID, eigene Zeiten, eigener Status,
   * eigene Anhänge und eigene Anwesenheits-Fristen).
   */
  async createEventSeries(
    input: CreateCalendarEventInput,
    createdBy: string,
    generateId: () => string,
  ): Promise<CalendarEvent[]> {
    if (new Date(input.endsAt).getTime() < new Date(input.startsAt).getTime()) {
      throw new Error('Endzeitpunkt muss nach dem Startzeitpunkt liegen.');
    }

    const windows = input.rrule
      ? generateSeriesOccurrenceDates(input.startsAt, input.endsAt, input.rrule)
      : [{ startsAt: input.startsAt, endsAt: input.endsAt }];

    if (!input.rrule || windows.length <= 1) {
      const single = await this.createEvent(generateId(), input, createdBy, {
        recurrenceParentId: null,
        seriesMaterialized: Boolean(input.rrule),
      });
      return [single];
    }

    const rootId = generateId();
    const created: CalendarEvent[] = [];

    const first = await this.createEvent(
      rootId,
      {
        ...input,
        startsAt: windows[0].startsAt,
        endsAt: windows[0].endsAt,
      },
      createdBy,
      {
        recurrenceParentId: null,
        seriesMaterialized: true,
      },
    );
    created.push(first);

    for (let i = 1; i < windows.length; i += 1) {
      const win = windows[i];
      const child = await this.createEvent(
        generateId(),
        {
          ...input,
          startsAt: win.startsAt,
          endsAt: win.endsAt,
        },
        createdBy,
        {
          recurrenceParentId: rootId,
          seriesMaterialized: true,
        },
      );
      created.push(child);
    }

    return created;
  }

  /**
   * Materialisiert bestehende Legacy-Einzelzeilen-Serien (`rrule != NULL`,
   * `recurrence_parent_id IS NULL`, `series_materialized = FALSE`) einmalig und
   * idempotent in eigenständige Einzeltermine.
   */
  async materializeLegacySeries(
    events: CalendarEvent[],
    generateId: () => string,
  ): Promise<CalendarEvent[]> {
    const legacyMasters = events.filter(
      (ev) => Boolean(ev.rrule) && !ev.recurrenceParentId && !ev.seriesMaterialized,
    );
    if (legacyMasters.length === 0) return events;

    const resultEvents = events.map((ev) => ({ ...ev }));
    const resultIndexById = new Map(resultEvents.map((ev, idx) => [ev.id, idx]));

    for (const master of legacyMasters) {
      const claimRes = await this.db.query<{ id: string }>(
        `
          UPDATE plugin_calendar.events
          SET series_materialized = TRUE
          WHERE id = $1 AND series_materialized = FALSE
          RETURNING id
        `,
        [master.id],
      );

      const masterIdx = resultIndexById.get(master.id);
      if (masterIdx !== undefined) {
        resultEvents[masterIdx] = {
          ...resultEvents[masterIdx],
          seriesMaterialized: true,
        };
      }

      if (claimRes.rows.length === 0) {
        continue;
      }

      const existingChildrenRes = await this.db.query<{ starts_at: string }>(
        `
          SELECT starts_at
          FROM plugin_calendar.events
          WHERE recurrence_parent_id = $1
        `,
        [master.id],
      );
      const existingStarts = new Set(
        existingChildrenRes.rows.map((r) => new Date(r.starts_at).getTime()),
      );

      const windows = generateSeriesOccurrenceDates(
        master.startsAt,
        master.endsAt,
        master.rrule,
      );
      const masterStartMs = new Date(master.startsAt).getTime();

      for (const win of windows) {
        const winStartMs = new Date(win.startsAt).getTime();
        if (winStartMs <= masterStartMs || existingStarts.has(winStartMs)) {
          continue;
        }
        const child = await this.createEvent(
          generateId(),
          {
            ownerScopeType: master.ownerScopeType,
            ownerScopeId: master.ownerScopeId,
            title: master.title,
            description: master.description,
            location: master.location,
            category: master.category,
            startsAt: win.startsAt,
            endsAt: win.endsAt,
            allDay: master.allDay,
            timezone: master.timezone,
            rrule: master.rrule,
            status: master.status,
            accentColor: master.accentColor,
          },
          master.createdBy,
          {
            recurrenceParentId: master.id,
            seriesMaterialized: true,
          },
        );
        resultEvents.push(child);
      }
    }

    return resultEvents.sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
  }

  async updateEvent(
    eventId: string,
    scopeType: PluginScopeType,
    scopeId: string,
    patch: UpdateCalendarEventInput,
  ): Promise<CalendarEvent | null> {
    const sets: string[] = [];
    const params: unknown[] = [];

    const pushField = (col: string, val: unknown) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (patch.title !== undefined) pushField('title', patch.title.trim());
    if (patch.description !== undefined) pushField('description', patch.description.trim());
    if (patch.location !== undefined) pushField('location', patch.location.trim());
    if (patch.category !== undefined) pushField('category', patch.category);
    if (patch.startsAt !== undefined) pushField('starts_at', patch.startsAt);
    if (patch.endsAt !== undefined) pushField('ends_at', patch.endsAt);
    if (patch.allDay !== undefined) pushField('all_day', patch.allDay);
    if (patch.timezone !== undefined) pushField('timezone', patch.timezone);
    if (patch.rrule !== undefined) pushField('rrule', patch.rrule);
    if (patch.status !== undefined) pushField('status', patch.status);
    if (patch.accentColor !== undefined) pushField('accent_color', patch.accentColor);

    sets.push('updated_at = NOW()');

    params.push(eventId, scopeType, scopeId);
    const idIdx = params.length - 2;
    const typeIdx = params.length - 1;
    const scopeIdx = params.length;

    const sql = `
      UPDATE plugin_calendar.events
      SET ${sets.join(', ')}
      WHERE id = $${idIdx}
        AND owner_scope_type = $${typeIdx}
        AND owner_scope_id = $${scopeIdx}
      RETURNING *
    `;
    const result = await this.db.query<EventRow>(sql, params);
    return result.rows[0] ? mapEventRow(result.rows[0]) : null;
  }

  async updateEventWithScope(
    eventId: string,
    scopeType: PluginScopeType,
    scopeId: string,
    patch: UpdateCalendarEventInput,
    scope: SeriesMutationScope = 'single',
  ): Promise<{ event: CalendarEvent; affectedCount: number } | null> {
    const targetRes = await this.db.query<EventRow>(
      `
        SELECT *
        FROM plugin_calendar.events
        WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
        LIMIT 1
      `,
      [eventId, scopeType, scopeId],
    );
    const targetRow = targetRes.rows[0];
    if (!targetRow) return null;
    const target = mapEventRow(targetRow);

    const isSeries = Boolean(target.rrule || target.recurrenceParentId);
    if (scope === 'single' || !isSeries) {
      const updated = await this.updateEvent(eventId, scopeType, scopeId, patch);
      return updated ? { event: updated, affectedCount: 1 } : null;
    }

    const seriesRootId = target.recurrenceParentId ?? target.id;
    const membersRes =
      scope === 'future'
        ? await this.db.query<EventRow>(
            `
              SELECT *
              FROM plugin_calendar.events
              WHERE owner_scope_type = $1
                AND owner_scope_id = $2
                AND (id = $3 OR recurrence_parent_id = $3)
                AND starts_at >= $4
              ORDER BY starts_at ASC
            `,
            [scopeType, scopeId, seriesRootId, target.startsAt],
          )
        : await this.db.query<EventRow>(
            `
              SELECT *
              FROM plugin_calendar.events
              WHERE owner_scope_type = $1
                AND owner_scope_id = $2
                AND (id = $3 OR recurrence_parent_id = $3)
              ORDER BY starts_at ASC
            `,
            [scopeType, scopeId, seriesRootId],
          );

    const members = membersRes.rows.map(mapEventRow);
    const timeChanged = patch.startsAt !== undefined || patch.endsAt !== undefined;
    const oldStart = new Date(target.startsAt);
    const newStart = patch.startsAt ? new Date(patch.startsAt) : oldStart;
    const newEnd = patch.endsAt ? new Date(patch.endsAt) : new Date(target.endsAt);
    const newDurationMs = Math.max(0, newEnd.getTime() - newStart.getTime());
    const oldTodMs =
      ((oldStart.getUTCHours() * 60 + oldStart.getUTCMinutes()) * 60 +
        oldStart.getUTCSeconds()) *
      1000;
    const newTodMs =
      ((newStart.getUTCHours() * 60 + newStart.getUTCMinutes()) * 60 +
        newStart.getUTCSeconds()) *
      1000;
    const todDeltaMs = newTodMs - oldTodMs;

    let updatedTarget: CalendarEvent | null = null;
    let affectedCount = 0;

    for (const member of members) {
      if (member.id === target.id) {
        const res = await this.updateEvent(member.id, scopeType, scopeId, patch);
        if (res) {
          updatedTarget = res;
          affectedCount += 1;
        }
        continue;
      }

      const memberPatch: UpdateCalendarEventInput = {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.location !== undefined ? { location: patch.location } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.allDay !== undefined ? { allDay: patch.allDay } : {}),
        ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.accentColor !== undefined ? { accentColor: patch.accentColor } : {}),
      };

      if (timeChanged) {
        const shiftedStart = new Date(new Date(member.startsAt).getTime() + todDeltaMs);
        const shiftedEnd = new Date(shiftedStart.getTime() + newDurationMs);
        memberPatch.startsAt = shiftedStart.toISOString();
        memberPatch.endsAt = shiftedEnd.toISOString();
      }

      const res = await this.updateEvent(member.id, scopeType, scopeId, memberPatch);
      if (res) affectedCount += 1;
    }

    return {
      event: updatedTarget ?? target,
      affectedCount,
    };
  }

  private async promoteRemainingSeriesRoot(
    oldRootId: string,
    scopeType: PluginScopeType,
    scopeId: string,
    excludeIds: ReadonlySet<string>,
  ): Promise<void> {
    const childrenRes = await this.db.query<{ id: string }>(
      `
        SELECT id
        FROM plugin_calendar.events
        WHERE recurrence_parent_id = $1
          AND owner_scope_type = $2
          AND owner_scope_id = $3
        ORDER BY starts_at ASC
      `,
      [oldRootId, scopeType, scopeId],
    );
    const remaining = childrenRes.rows
      .map((r) => r.id)
      .filter((id) => !excludeIds.has(id));

    if (remaining.length === 0) return;

    const newRootId = remaining[0];
    await this.db.query(
      `
        UPDATE plugin_calendar.events
        SET recurrence_parent_id = NULL
        WHERE id = $1
      `,
      [newRootId],
    );

    if (remaining.length > 1) {
      await this.db.query(
        `
          UPDATE plugin_calendar.events
          SET recurrence_parent_id = $1
          WHERE id = ANY($2::text[])
        `,
        [newRootId, remaining.slice(1)],
      );
    }
  }

  async deleteEvent(
    eventId: string,
    scopeType: PluginScopeType,
    scopeId: string,
  ): Promise<boolean> {
    const result = await this.deleteEventWithScope(eventId, scopeType, scopeId, 'single');
    return result.deleted;
  }

  async deleteEventWithScope(
    eventId: string,
    scopeType: PluginScopeType,
    scopeId: string,
    scope: SeriesMutationScope = 'single',
  ): Promise<{ deleted: boolean; deletedCount: number }> {
    const targetRes = await this.db.query<EventRow>(
      `
        SELECT *
        FROM plugin_calendar.events
        WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
        LIMIT 1
      `,
      [eventId, scopeType, scopeId],
    );
    const targetRow = targetRes.rows[0];
    if (!targetRow) return { deleted: false, deletedCount: 0 };
    const target = mapEventRow(targetRow);

    const seriesRootId = target.recurrenceParentId ?? target.id;
    const isSeries = Boolean(target.rrule || target.recurrenceParentId);

    if (scope === 'single' || !isSeries) {
      // WICHTIG: Vor dem Löschen der Wurzelzeile das nächste Kind zum neuen Root
      // befördern, damit `ON DELETE CASCADE` nicht die übrigen Serientermine mitlöscht!
      if (!target.recurrenceParentId) {
        await this.promoteRemainingSeriesRoot(
          target.id,
          scopeType,
          scopeId,
          new Set([target.id]),
        );
      }
      const res = await this.db.query(
        `
          DELETE FROM plugin_calendar.events
          WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
        `,
        [eventId, scopeType, scopeId],
      );
      const count = res.rowCount ?? 0;
      return { deleted: count > 0, deletedCount: count };
    }

    if (scope === 'future') {
      const toDeleteRes = await this.db.query<{ id: string }>(
        `
          SELECT id
          FROM plugin_calendar.events
          WHERE owner_scope_type = $1
            AND owner_scope_id = $2
            AND (id = $3 OR recurrence_parent_id = $3)
            AND starts_at >= $4
        `,
        [scopeType, scopeId, seriesRootId, target.startsAt],
      );
      const idsToDelete = toDeleteRes.rows.map((r) => r.id);
      if (idsToDelete.length === 0) return { deleted: false, deletedCount: 0 };

      const deleteSet = new Set(idsToDelete);
      if (deleteSet.has(seriesRootId)) {
        await this.promoteRemainingSeriesRoot(seriesRootId, scopeType, scopeId, deleteSet);
      }

      const childIds = idsToDelete.filter((id) => id !== seriesRootId);
      let deletedCount = 0;
      if (childIds.length > 0) {
        const resChildren = await this.db.query(
          `
            DELETE FROM plugin_calendar.events
            WHERE id = ANY($1::text[]) AND owner_scope_type = $2 AND owner_scope_id = $3
          `,
          [childIds, scopeType, scopeId],
        );
        deletedCount += resChildren.rowCount ?? childIds.length;
      }
      if (deleteSet.has(seriesRootId)) {
        const resRoot = await this.db.query(
          `
            DELETE FROM plugin_calendar.events
            WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
          `,
          [seriesRootId, scopeType, scopeId],
        );
        deletedCount += resRoot.rowCount ?? 1;
      }
      return { deleted: deletedCount > 0, deletedCount };
    }

    // scope === 'all'
    const resChildren = await this.db.query(
      `
        DELETE FROM plugin_calendar.events
        WHERE recurrence_parent_id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
      `,
      [seriesRootId, scopeType, scopeId],
    );
    const resRoot = await this.db.query(
      `
        DELETE FROM plugin_calendar.events
        WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
      `,
      [seriesRootId, scopeType, scopeId],
    );
    const deletedCount = (resChildren.rowCount ?? 0) + (resRoot.rowCount ?? 0);
    return { deleted: deletedCount > 0, deletedCount };
  }

  /**
   * Performante Volltext-/Prefix-Suche über den GIN/Scope-Index (max. 10 Treffer,
   * konform zum 800 ms Core-Timeout für `⌘K`).
   */
  async searchEvents(
    query: string,
    access: {
      userId: string;
      memberSpaceIds: ReadonlyArray<string>;
      grantedEventIds?: ReadonlyArray<string>;
    },
    limit = 10,
  ): Promise<CalendarEvent[]> {
    const cleaned = query.trim();
    if (!cleaned) return [];
    const safeLimit = Math.min(Math.max(1, limit), 10);

    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE (
        (owner_scope_type = 'user' AND owner_scope_id = $1)
        OR (owner_scope_type = 'space' AND owner_scope_id = ANY($2::text[]))
        OR id = ANY($3::text[])
      )
      AND (
        to_tsvector('german', coalesce(title, '') || ' ' || coalesce(location, '') || ' ' || coalesce(description, ''))
          @@ plainto_tsquery('german', $4)
        OR title ILIKE $5
        OR location ILIKE $5
      )
      ORDER BY starts_at ASC
      LIMIT $6
    `;
    const result = await this.db.query<EventRow>(sql, [
      access.userId,
      access.memberSpaceIds,
      access.grantedEventIds ?? [],
      cleaned,
      `%${cleaned}%`,
      safeLimit,
    ]);
    return result.rows.map(mapEventRow);
  }

  async listEventsByIds(
    eventIds: ReadonlyArray<string>,
    access: {
      userId: string;
      memberSpaceIds: ReadonlyArray<string>;
      grantedEventIds?: ReadonlyArray<string>;
    },
  ): Promise<CalendarEvent[]> {
    if (eventIds.length === 0) return [];
    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE id = ANY($1::text[])
        AND (
          (owner_scope_type = 'user' AND owner_scope_id = $2)
          OR (owner_scope_type = 'space' AND owner_scope_id = ANY($3::text[]))
          OR id = ANY($4::text[])
        )
    `;
    const result = await this.db.query<EventRow>(sql, [
      eventIds,
      access.userId,
      access.memberSpaceIds,
      access.grantedEventIds ?? [],
    ]);
    return result.rows.map(mapEventRow);
  }

  async findExistingEventIds(
    eventIds: ReadonlyArray<string>,
  ): Promise<Set<string>> {
    if (eventIds.length === 0) return new Set();
    const sql = `
      SELECT id
      FROM plugin_calendar.events
      WHERE id = ANY($1::text[])
    `;
    const result = await this.db.query<{ id: string }>(sql, [eventIds]);
    return new Set(result.rows.map((r) => r.id));
  }

  async listPickableEvents(
    params: {
      query: string;
      limit: number;
      scopeType: PluginScopeType;
      scopeId: string;
    },
    access: {
      userId: string;
      memberSpaceIds: ReadonlyArray<string>;
      grantedEventIds?: ReadonlyArray<string>;
    },
  ): Promise<CalendarEvent[]> {
    const safeLimit = Math.min(Math.max(1, params.limit || 20), 50);
    const cleaned = params.query.trim();
    const granted = access.grantedEventIds ?? [];

    const scopeParams: unknown[] =
      params.scopeType === 'space'
        ? [params.scopeId, granted]
        : [access.userId, access.memberSpaceIds, granted];

    const scopeWhere =
      params.scopeType === 'space'
        ? `((owner_scope_type = 'space' AND owner_scope_id = $1) OR id = ANY($2::text[]))`
        : `((owner_scope_type = 'user' AND owner_scope_id = $1) OR (owner_scope_type = 'space' AND owner_scope_id = ANY($2::text[])) OR id = ANY($3::text[]))`;

    if (cleaned) {
      const qIdx = scopeParams.length + 1;
      const likeIdx = scopeParams.length + 2;
      const limitIdx = scopeParams.length + 3;
      const sql = `
        SELECT *
        FROM plugin_calendar.events
        WHERE ${scopeWhere}
          AND (
            to_tsvector('german', coalesce(title, '') || ' ' || coalesce(location, '') || ' ' || coalesce(description, ''))
              @@ plainto_tsquery('german', $${qIdx})
            OR title ILIKE $${likeIdx}
            OR location ILIKE $${likeIdx}
          )
        ORDER BY
          CASE WHEN ends_at >= NOW() THEN 0 ELSE 1 END ASC,
          starts_at ASC
        LIMIT $${limitIdx}
      `;
      const result = await this.db.query<EventRow>(sql, [
        ...scopeParams,
        cleaned,
        `%${cleaned}%`,
        safeLimit,
      ]);
      return result.rows.map(mapEventRow);
    }

    const limitIdx = scopeParams.length + 1;
    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE ${scopeWhere}
      ORDER BY
        CASE WHEN ends_at >= NOW() AND status <> 'CANCELLED' THEN 0 ELSE 1 END ASC,
        CASE WHEN ends_at >= NOW() THEN starts_at END ASC NULLS LAST,
        updated_at DESC
      LIMIT $${limitIdx}
    `;
    const result = await this.db.query<EventRow>(sql, [...scopeParams, safeLimit]);
    return result.rows.map(mapEventRow);
  }

  async listUpcomingEventsForPreset(
    params: {
      scopeType: PluginScopeType;
      scopeId: string;
      subjectMode: 'viewer' | 'space' | 'pin_creator' | 'member';
      subjectUserUuid?: string | null;
      limit?: number;
    },
    access: {
      userId: string;
      memberSpaceIds: ReadonlyArray<string>;
      grantedEventIds?: ReadonlyArray<string>;
    },
  ): Promise<CalendarEvent[]> {
    const safeLimit = Math.min(Math.max(1, params.limit ?? 5), 20);
    const fetchLimit = Math.max(safeLimit * 3, 25);
    const granted = access.grantedEventIds ?? [];

    // Immer strikte Leserechtsprüfung des aktuellen Betrachters (ctx.user)
    const queryParams: unknown[] = [
      access.userId,
      access.memberSpaceIds,
      granted,
    ];
    const clauses: string[] = [
      `(
        (owner_scope_type = 'user' AND owner_scope_id = $1)
        OR (owner_scope_type = 'space' AND owner_scope_id = ANY($2::text[]))
        OR id = ANY($3::text[])
      )`,
      `status <> 'CANCELLED'`,
      `(ends_at >= NOW() OR (rrule IS NOT NULL AND series_materialized = FALSE))`,
    ];

    if (params.subjectMode === 'space' && params.scopeType === 'space' && params.scopeId) {
      queryParams.push(params.scopeId);
      const spaceIdx = queryParams.length;
      clauses.push(
        `((owner_scope_type = 'space' AND owner_scope_id = $${spaceIdx}) OR id = ANY($3::text[]))`,
      );
    } else if (
      (params.subjectMode === 'pin_creator' || params.subjectMode === 'member') &&
      params.subjectUserUuid
    ) {
      queryParams.push(params.subjectUserUuid);
      const creatorIdx = queryParams.length;
      clauses.push(`created_by = $${creatorIdx}`);
      if (params.scopeType === 'space' && params.scopeId) {
        queryParams.push(params.scopeId);
        const spaceIdx = queryParams.length;
        clauses.push(
          `((owner_scope_type = 'space' AND owner_scope_id = $${spaceIdx}) OR id = ANY($3::text[]))`,
        );
      }
    }

    queryParams.push(fetchLimit);
    const limitIdx = queryParams.length;

    const sql = `
      SELECT *
      FROM plugin_calendar.events
      WHERE ${clauses.join(' AND ')}
      ORDER BY starts_at ASC
      LIMIT $${limitIdx}
    `;
    const result = await this.db.query<EventRow>(sql, queryParams);
    return result.rows.map(mapEventRow);
  }

  async listFeeds(scopeType: PluginScopeType, scopeId: string): Promise<IcalFeedRecord[]> {
    const sql = `
      SELECT *
      FROM plugin_calendar.ical_feeds
      WHERE owner_scope_type = $1 AND owner_scope_id = $2
      ORDER BY created_at DESC
    `;
    const result = await this.db.query<IcalFeedRow>(sql, [scopeType, scopeId]);
    return result.rows.map(mapFeedRow);
  }

  async createFeed(params: {
    id: string;
    tokenHash: string;
    feedToken?: string | null;
    memberSpaceIds?: ReadonlyArray<string>;
    ownerScopeType: PluginScopeType;
    ownerScopeId: string;
    createdBy: string;
    label: string;
  }): Promise<IcalFeedRecord> {
    const sql = `
      INSERT INTO plugin_calendar.ical_feeds (
        id, token_hash, feed_token, member_space_ids, owner_scope_type, owner_scope_id, created_by, label, active
      ) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, TRUE)
      RETURNING *
    `;
    const result = await this.db.query<IcalFeedRow>(sql, [
      params.id,
      params.tokenHash,
      params.feedToken ?? null,
      JSON.stringify(params.memberSpaceIds ?? []),
      params.ownerScopeType,
      params.ownerScopeId,
      params.createdBy,
      params.label.trim() || 'Kalender-Abo',
    ]);
    return mapFeedRow(result.rows[0]);
  }

  async getOrCreateScopeFeed(params: {
    id: string;
    ownerScopeType: PluginScopeType;
    ownerScopeId: string;
    createdBy: string;
    label: string;
    memberSpaceIds?: ReadonlyArray<string>;
    generateToken: () => Promise<{ rawToken: string; tokenHash: string }>;
  }): Promise<IcalFeedRecord> {
    const existingRes = await this.db.query<IcalFeedRow>(
      `
        SELECT *
        FROM plugin_calendar.ical_feeds
        WHERE owner_scope_type = $1
          AND owner_scope_id = $2
          AND active = TRUE
          AND feed_token IS NOT NULL
          AND feed_token <> ''
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [params.ownerScopeType, params.ownerScopeId],
    );

    if (existingRes.rows[0]) {
      const existing = mapFeedRow(existingRes.rows[0]);
      if (params.ownerScopeType === 'user' && params.memberSpaceIds) {
        await this.syncUserFeedMemberSpaces(params.ownerScopeId, params.memberSpaceIds);
        return { ...existing, memberSpaceIds: [...params.memberSpaceIds] };
      }
      return existing;
    }

    await this.db.query(
      `
        UPDATE plugin_calendar.ical_feeds
        SET active = FALSE
        WHERE owner_scope_type = $1 AND owner_scope_id = $2 AND active = TRUE
      `,
      [params.ownerScopeType, params.ownerScopeId],
    );

    const { rawToken, tokenHash } = await params.generateToken();
    return this.createFeed({
      id: params.id,
      tokenHash,
      feedToken: rawToken,
      memberSpaceIds: params.ownerScopeType === 'user' ? params.memberSpaceIds ?? [] : [],
      ownerScopeType: params.ownerScopeType,
      ownerScopeId: params.ownerScopeId,
      createdBy: params.createdBy,
      label: params.label,
    });
  }

  async rotateScopeFeed(params: {
    id: string;
    ownerScopeType: PluginScopeType;
    ownerScopeId: string;
    createdBy: string;
    label: string;
    memberSpaceIds?: ReadonlyArray<string>;
    generateToken: () => Promise<{ rawToken: string; tokenHash: string }>;
  }): Promise<IcalFeedRecord> {
    await this.db.query(
      `
        UPDATE plugin_calendar.ical_feeds
        SET active = FALSE
        WHERE owner_scope_type = $1 AND owner_scope_id = $2 AND active = TRUE
      `,
      [params.ownerScopeType, params.ownerScopeId],
    );

    const { rawToken, tokenHash } = await params.generateToken();
    return this.createFeed({
      id: params.id,
      tokenHash,
      feedToken: rawToken,
      memberSpaceIds: params.ownerScopeType === 'user' ? params.memberSpaceIds ?? [] : [],
      ownerScopeType: params.ownerScopeType,
      ownerScopeId: params.ownerScopeId,
      createdBy: params.createdBy,
      label: params.label,
    });
  }

  async syncUserFeedMemberSpaces(
    userId: string,
    memberSpaceIds: ReadonlyArray<string>,
  ): Promise<void> {
    if (!userId) return;
    await this.db.query(
      `
        UPDATE plugin_calendar.ical_feeds
        SET member_space_ids = $2::jsonb
        WHERE owner_scope_type = 'user'
          AND owner_scope_id = $1
          AND active = TRUE
      `,
      [userId, JSON.stringify(memberSpaceIds)],
    );
  }

  async revokeFeed(
    feedId: string,
    scopeType: PluginScopeType,
    scopeId: string,
  ): Promise<boolean> {
    const sql = `
      UPDATE plugin_calendar.ical_feeds
      SET active = FALSE
      WHERE id = $1 AND owner_scope_type = $2 AND owner_scope_id = $3
    `;
    const result = await this.db.query(sql, [feedId, scopeType, scopeId]);
    return (result.rowCount ?? 0) > 0;
  }

  async findActiveFeedByTokenHash(tokenHash: string): Promise<IcalFeedRecord | null> {
    const sql = `
      SELECT *
      FROM plugin_calendar.ical_feeds
      WHERE token_hash = $1 AND active = TRUE
      LIMIT 1
    `;
    const result = await this.db.query<IcalFeedRow>(sql, [tokenHash]);
    return result.rows[0] ? mapFeedRow(result.rows[0]) : null;
  }

  async findActiveFeedByToken(
    rawToken: string,
    tokenHash: string,
  ): Promise<IcalFeedRecord | null> {
    const sql = `
      SELECT *
      FROM plugin_calendar.ical_feeds
      WHERE active = TRUE
        AND (token_hash = $1 OR feed_token = $2)
      LIMIT 1
    `;
    const result = await this.db.query<IcalFeedRow>(sql, [tokenHash, rawToken]);
    return result.rows[0] ? mapFeedRow(result.rows[0]) : null;
  }
}
