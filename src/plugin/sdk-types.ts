import type { ReactNode } from 'react';

/**
 * Contract types matching `@sidelineos/plugin-sdk` v3.0 (SidelineOS Core v0.3.0).
 * Keeping these types self-contained allows SidelineOS-calendar to build and run
 * both inside SidelineOS-core and as a standalone GitHub repository.
 */

export type PluginScopeType = 'user' | 'space';

export type SpaceRole = 'SPACE_ADMIN' | 'STAFF' | 'MEMBER' | 'GUEST';

export type SpaceLifecycleState = 'ACTIVE' | 'ARCHIVED' | 'LOCKED';

export type PluginPermission =
  | 'db:plugin-schema'
  | 'notifications:send'
  | 'share:public-links'
  | 'grants:manage'
  | 'metrics:emit'
  | 'ui:home-widget'
  | 'ui:entity-slot';

export interface SidebarNavItem {
  id: string;
  label: string;
  routeSegment: string;
}

export interface SidebarGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

export interface PluginWidgetDefinition {
  id: string;
  title: string;
  description: string;
  scopes: PluginScopeType[];
  size: 'sm' | 'md' | 'lg';
  order: number;
  routeSegment: string;
}

export interface EntityRouteDefinition {
  entityType: string;
  routeTemplate: string;
}

export interface EntitySlotDeclaration {
  id: string;
  targetEntityType: string;
  label: string;
  order: number;
  placement: 'card' | 'tab';
}

export interface PluginManifest {
  id: string;
  name: string;
  kurzbeschreibung: string;
  version: string;
  sdkVersion: '3.0';
  minCoreVersion: string;
  catalogCategory: string;
  icon: string;
  permissions: PluginPermission[];
  navigation: {
    surface: 'app' | 'admin';
    scopes: PluginScopeType[];
    section: string;
    order: number;
    sidebarGroups: SidebarGroup[];
  };
  widgets?: PluginWidgetDefinition[];
  entityRoutes?: EntityRouteDefinition[];
  entitySlots?: EntitySlotDeclaration[];
}

export interface MemberSpaceContext {
  spaceId: string;
  name: string;
  kind: 'team' | 'club' | 'unit' | 'group';
  accentColor: string;
  effectiveRole: SpaceRole;
  lifecycleState: SpaceLifecycleState;
  tags: string[];
  allowMemberEventCreation?: boolean;
}

export interface CoreUserContext {
  userId: string;
  displayName: string;
  email: string;
}

export interface EntitySlotEventMeta {
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  status: CalendarEventStatus;
  spaceId: string | null;
  category?: CalendarEventCategory;
  allDay?: boolean;
}

export interface RenderEntitySlotsParams {
  entityType: 'event' | string;
  entityUri: string;
  entityMeta: EntitySlotEventMeta | Record<string, unknown>;
  placement?: 'card' | 'tab';
}

export interface SearchEntityResult {
  entityType: string;
  entityUri: string;
  title: string;
  subtitle: string;
  spaceId: string | null;
  spaceName?: string;
  accentColor?: string;
  startsAt?: string;
}

export interface NotificationPayload {
  scopeType: PluginScopeType;
  scopeId: string;
  title: string;
  body: string;
  entityUri?: string;
  category: 'event.created' | 'event.updated' | 'event.cancelled';
}

export interface GrantRecord {
  id: string;
  entityType: 'event';
  entityId: string;
  sourceSpaceId: string;
  targetSpaceId: string;
  accessLevel: 'READ';
  createdBy: string;
  createdAt: string;
}

export interface PluginDatabaseQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface PluginDatabaseClient {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: ReadonlyArray<unknown>,
  ): Promise<PluginDatabaseQueryResult<T>>;
}

export interface PluginLaufzeitKontext {
  scopeType: PluginScopeType;
  scopeId: string;
  currentUser: CoreUserContext;
  currentSpace: MemberSpaceContext | null;
  memberSpaces: MemberSpaceContext[];
  navigateToUri: (uri: string) => void;
  navigateToRoute: (routeSegment: string) => void;
  renderEntitySlots: (params: RenderEntitySlotsParams) => ReactNode;
  notifications: {
    send: (payload: NotificationPayload) => Promise<void> | void;
  };
  metrics: {
    increment: (name: string, tags?: Record<string, string | number | boolean>) => void;
  };
  grants: {
    listAccessibleForCurrentUser: (entityType: 'event') => Promise<string[]>;
    listForEntity: (entityType: 'event', entityId: string) => Promise<GrantRecord[]>;
    grantReadAccess: (params: {
      entityType: 'event';
      entityId: string;
      sourceSpaceId: string;
      targetSpaceId: string;
    }) => Promise<GrantRecord>;
    revokeGrant: (grantId: string) => Promise<void>;
  };
  publicLinks: {
    buildIcalFeedUrl: (rawToken: string) => string;
  };
}

export type CalendarEventStatus = 'SCHEDULED' | 'CANCELLED' | 'TENTATIVE';

export type CalendarEventCategory =
  | 'training'
  | 'match'
  | 'meeting'
  | 'tournament'
  | 'general';

export interface CalendarEvent {
  id: string;
  ownerScopeType: PluginScopeType;
  ownerScopeId: string;
  title: string;
  description: string;
  location: string;
  category: CalendarEventCategory;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  timezone: string;
  rrule: string | null;
  recurrenceParentId: string | null;
  status: CalendarEventStatus;
  accentColor: string | null;
  createdBy: string;
  updatedAt: string;
  createdAt: string;
}

export interface CalendarEventOccurrence extends CalendarEvent {
  occurrenceId: string;
  occurrenceStart: string;
  occurrenceEnd: string;
  isRecurringInstance: boolean;
  grantedViaSpaceId?: string | null;
}

export interface CreateCalendarEventInput {
  ownerScopeType: PluginScopeType;
  ownerScopeId: string;
  title: string;
  description?: string;
  location?: string;
  category?: CalendarEventCategory;
  startsAt: string;
  endsAt: string;
  allDay?: boolean;
  timezone?: string;
  rrule?: string | null;
  status?: CalendarEventStatus;
  accentColor?: string | null;
}

export interface UpdateCalendarEventInput {
  title?: string;
  description?: string;
  location?: string;
  category?: CalendarEventCategory;
  startsAt?: string;
  endsAt?: string;
  allDay?: boolean;
  timezone?: string;
  rrule?: string | null;
  status?: CalendarEventStatus;
  accentColor?: string | null;
}

export interface IcalFeedRecord {
  id: string;
  tokenHash: string;
  tokenPreview?: string;
  ownerScopeType: PluginScopeType;
  ownerScopeId: string;
  createdBy: string;
  label: string;
  active: boolean;
  createdAt: string;
}

export interface CalendarBackendContext {
  scopeType: PluginScopeType;
  scopeId: string;
  currentUser: CoreUserContext;
  currentSpace: MemberSpaceContext | null;
  memberSpaces: MemberSpaceContext[];
  db: PluginDatabaseClient;
  notifications: PluginLaufzeitKontext['notifications'];
  metrics: PluginLaufzeitKontext['metrics'];
  grants: PluginLaufzeitKontext['grants'];
  publicLinks: PluginLaufzeitKontext['publicLinks'];
}
