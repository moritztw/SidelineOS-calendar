import type {
  MemberSpaceSummary,
  ScopeTyp,
  SpaceRolle,
  SpaceStatus,
} from '../sdk-types';

/**
 * Fehlerklasse mit explizitem HTTP-Statuscode gemäß Abschnitt 5 der Handshake-Vorlage
 * & SDK v3.0 Gateway-Vertrag:
 * - 403 Forbidden: Fehlende Rollenberechtigung
 * - 409 SPACE_ARCHIVED: Space ist ARCHIVED
 * - 423 SPACE_LOCKED: Space ist LOCKED
 */
export class CalendarPermissionError extends Error {
  public readonly statusCode: 403 | 409 | 423;
  public readonly code: 'FORBIDDEN' | 'SPACE_ARCHIVED' | 'SPACE_LOCKED';
  public readonly lockOwnerNode?: string | null;
  public readonly lockExpiresAt?: string | null;

  constructor(
    statusCode: 403 | 409 | 423,
    code: 'FORBIDDEN' | 'SPACE_ARCHIVED' | 'SPACE_LOCKED',
    message: string,
    lockMeta?: { lockOwnerNode?: string | null; lockExpiresAt?: string | null },
  ) {
    super(message);
    this.name = 'CalendarPermissionError';
    this.statusCode = statusCode;
    this.code = code;
    this.lockOwnerNode = lockMeta?.lockOwnerNode;
    this.lockExpiresAt = lockMeta?.lockExpiresAt;
  }
}

export interface PermissionCheckContext {
  scopeType: ScopeTyp;
  scopeId: string;
  currentUserId: string;
  currentSpace: MemberSpaceSummary | null;
  effectiveRole?: SpaceRolle | null;
  spaceStatus?: SpaceStatus | null;
  isReadOnly?: boolean;
  lockInfo?: { ownerNode: string; expiresAt: string | null } | null;
}

export function getLifecycleWriteBlock(
  lifecycleState: SpaceStatus | null | undefined,
  lockInfo?: { ownerNode: string; expiresAt: string | null } | null,
): CalendarPermissionError | null {
  if (lifecycleState === 'ARCHIVED') {
    return new CalendarPermissionError(
      409,
      'SPACE_ARCHIVED',
      'Schreibzugriff abgelehnt (409 SPACE_ARCHIVED): Dieser Space ist archiviert und befindet sich im reinen Lesemodus.',
    );
  }
  if (lifecycleState === 'LOCKED') {
    const ownerHint = lockInfo?.ownerNode ? ` (Inhaber: ${lockInfo.ownerNode})` : '';
    return new CalendarPermissionError(
      423,
      'SPACE_LOCKED',
      `Schreibzugriff abgelehnt (423 SPACE_LOCKED): Dieser Space ist derzeit gesperrt${ownerHint}.`,
      {
        lockOwnerNode: lockInfo?.ownerNode ?? null,
        lockExpiresAt: lockInfo?.expiresAt ?? null,
      },
    );
  }
  return null;
}

export function canReadEvents(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  if (ctx.effectiveRole) return true;
  return ctx.currentSpace !== null && ctx.currentSpace.spaceId === ctx.scopeId;
}

export function canWriteEvents(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  if (ctx.isReadOnly) return false;
  const status = ctx.spaceStatus ?? ctx.currentSpace?.status ?? ctx.currentSpace?.lifecycleState;
  if (getLifecycleWriteBlock(status, ctx.lockInfo)) {
    return false;
  }
  const role: SpaceRolle | null =
    ctx.effectiveRole ?? ctx.currentSpace?.effectiveRole ?? null;
  if (role === 'SPACE_ADMIN' || role === 'STAFF') {
    return true;
  }
  if (role === 'MEMBER' && ctx.currentSpace?.allowMemberEventCreation === true) {
    return true;
  }
  return false;
}

export function canManageFeeds(ctx: PermissionCheckContext): boolean {
  if (ctx.scopeType === 'user') {
    return ctx.scopeId === ctx.currentUserId;
  }
  if (ctx.isReadOnly) return false;
  const status = ctx.spaceStatus ?? ctx.currentSpace?.status ?? ctx.currentSpace?.lifecycleState;
  if (getLifecycleWriteBlock(status, ctx.lockInfo)) {
    return false;
  }
  const role: SpaceRolle | null =
    ctx.effectiveRole ?? ctx.currentSpace?.effectiveRole ?? null;
  return role === 'SPACE_ADMIN' || role === 'STAFF';
}

export function assertCanWriteEvents(ctx: PermissionCheckContext): void {
  if (ctx.scopeType === 'space') {
    const status =
      ctx.spaceStatus ?? ctx.currentSpace?.status ?? ctx.currentSpace?.lifecycleState;
    const lifecycleBlock = getLifecycleWriteBlock(status, ctx.lockInfo);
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
    const status =
      ctx.spaceStatus ?? ctx.currentSpace?.status ?? ctx.currentSpace?.lifecycleState;
    const lifecycleBlock = getLifecycleWriteBlock(status, ctx.lockInfo);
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
