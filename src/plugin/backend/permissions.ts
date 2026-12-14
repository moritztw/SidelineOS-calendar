import type {
  MemberSpaceContext,
  PluginScopeType,
  SpaceLifecycleState,
  SpaceRole,
} from '../sdk-types';

/**
 * Fehlerklasse mit explizitem HTTP-Statuscode gemäß Abschnitt 5 der Handshake-Vorlage:
 * - 403 Forbidden: Fehlende Rollenberechtigung
 * - 409 Conflict: Space ist ARCHIVED
 * - 423 Locked: Space ist LOCKED
 */
export class CalendarPermissionError extends Error {
  public readonly statusCode: 403 | 409 | 423;
  public readonly code: 'FORBIDDEN' | 'SPACE_ARCHIVED' | 'SPACE_LOCKED';

  constructor(
    statusCode: 403 | 409 | 423,
    code: 'FORBIDDEN' | 'SPACE_ARCHIVED' | 'SPACE_LOCKED',
    message: string,
  ) {
    super(message);
    this.name = 'CalendarPermissionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface PermissionCheckContext {
  scopeType: PluginScopeType;
  scopeId: string;
  currentUserId: string;
  currentSpace: MemberSpaceContext | null;
}

export function getLifecycleWriteBlock(
  lifecycleState: SpaceLifecycleState | undefined,
): CalendarPermissionError | null {
  if (lifecycleState === 'ARCHIVED') {
    return new CalendarPermissionError(
      409,
      'SPACE_ARCHIVED',
      'Schreibzugriff abgelehnt (409): Dieser Space ist archiviert und befindet sich im reinen Lesemodus.',
    );
  }
  if (lifecycleState === 'LOCKED') {
    return new CalendarPermissionError(
      423,
      'SPACE_LOCKED',
      'Schreibzugriff abgelehnt (423): Dieser Space ist gesperrt. Termine können derzeit nicht verändert werden.',
    );
  }
  return null;
}

/**
 * Lesen & .ics Export:
 * - SPACE_ADMIN, STAFF, MEMBER, GUEST: Ja
 * - user-Scope: Eigene Termine + memberSpaces
 */
export function canReadEvents(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  return ctx.currentSpace !== null && ctx.currentSpace.spaceId === ctx.scopeId;
}

/**
 * Termin erstellen / bearbeiten / absagen:
 * - SPACE_ADMIN, STAFF: Ja (solange Space ACTIVE)
 * - MEMBER: Nein (optional konfigurierbar via allowMemberEventCreation)
 * - GUEST: Nein
 * - user-Scope: Eigene persönliche Termine Ja
 */
export function canWriteEvents(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  if (!ctx.currentSpace || ctx.currentSpace.spaceId !== ctx.scopeId) {
    return false;
  }
  if (getLifecycleWriteBlock(ctx.currentSpace.lifecycleState)) {
    return false;
  }
  const role: SpaceRole = ctx.currentSpace.effectiveRole;
  if (role === 'SPACE_ADMIN' || role === 'STAFF') {
    return true;
  }
  if (role === 'MEMBER' && ctx.currentSpace.allowMemberEventCreation === true) {
    return true;
  }
  return false;
}

/**
 * Space-iCal-Feed verwalten / widerrufen:
 * - SPACE_ADMIN, STAFF: Ja (solange Space ACTIVE)
 * - MEMBER, GUEST: Nein
 * - user-Scope: Eigener Feed Ja
 */
export function canManageFeeds(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  if (!ctx.currentSpace || ctx.currentSpace.spaceId !== ctx.scopeId) {
    return false;
  }
  if (getLifecycleWriteBlock(ctx.currentSpace.lifecycleState)) {
    return false;
  }
  return (
    ctx.currentSpace.effectiveRole === 'SPACE_ADMIN' ||
    ctx.currentSpace.effectiveRole === 'STAFF'
  );
}

/**
 * Erzwingt Schreibberechtigung inkl. exakter HTTP-Statuscodes (409/423/403).
 */
export function assertCanWriteEvents(ctx: PermissionCheckContext): void {
  if (ctx.scopeType === 'space') {
    const lifecycleBlock = getLifecycleWriteBlock(ctx.currentSpace?.lifecycleState);
    if (lifecycleBlock) {
      throw lifecycleBlock;
    }
  }
  if (!canWriteEvents(ctx)) {
    throw new CalendarPermissionError(
      403,
      'FORBIDDEN',
      'Keine Berechtigung zum Erstellen, Bearbeiten oder Absagen von Terminen in diesem Scope.',
    );
  }
}

export function assertCanManageFeeds(ctx: PermissionCheckContext): void {
  if (ctx.scopeType === 'space') {
    const lifecycleBlock = getLifecycleWriteBlock(ctx.currentSpace?.lifecycleState);
    if (lifecycleBlock) {
      throw lifecycleBlock;
    }
  }
  if (!canManageFeeds(ctx)) {
    throw new CalendarPermissionError(
      403,
      'FORBIDDEN',
      'Nur Space-Admins und Staff dürfen Space-iCal-Feeds erstellen oder widerrufen.',
    );
  }
}
