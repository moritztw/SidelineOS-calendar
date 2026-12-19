import type { ComponentType, ReactNode } from 'react';

/**
 * Vollständiger `@sidelineos/plugin-sdk` v3.0 Vertrag (SidelineOS Core v0.3.0).
 * Verbindliche Referenz: `/docs/handshakes/sdk-v3-specification.md`
 */
export const SIDELINE_SDK_VERSION = '3.0' as const;

export type PluginId = string;
export type UnterstuetzteSprache = 'de' | 'en';

export type SpaceKind =
  | 'club'
  | 'department'
  | 'team'
  | 'unit'
  | 'event'
  | 'group'
  | 'project';

export type SpaceRolle = 'SPACE_ADMIN' | 'STAFF' | 'MEMBER' | 'GUEST';
/** Alias für Abwärtskompatibilität innerhalb lokaler Module */
export type SpaceRole = SpaceRolle;

export type SpaceStatus = 'ACTIVE' | 'ARCHIVED' | 'LOCKED';
/** Alias für Abwärtskompatibilität innerhalb lokaler Module */
export type SpaceLifecycleState = SpaceStatus;

export type SpaceVisibility = 'private' | 'org' | 'public';
export type SpaceJoinPolicy = 'invite_only' | 'approval' | 'open';
export type SpaceStorageMode = 'own' | 'inherit_parent';

export type PrincipalRef =
  | `user:${string}`
  | `space:${string}`
  | `space-role:${string}:${SpaceRolle}`;

export type GrantPermission = 'read' | 'comment' | 'write';

export type ScopeTyp = 'user' | 'space';
export type PluginScopeType = ScopeTyp;
export type PluginScopeEbene = 'user' | 'space' | 'global';
export type PluginSurfaceTyp = 'app' | 'headless' | 'system';

export type PluginCatalogCategory =
  | 'core'
  | 'dev'
  | 'tactics'
  | 'creation'
  | 'organisation'
  | 'community'
  | 'data';

export type PluginNavigationSection =
  | 'overview'
  | 'organisation'
  | 'tactics'
  | 'creation'
  | 'members'
  | 'community'
  | 'tools';

export type PluginPermission =
  | 'db:plugin-schema'
  | 'storage:user-rw'
  | 'storage:space-rw'
  | 'notifications:send'
  | 'notifications:channel'
  | 'share:public-links'
  | 'grants:manage'
  | 'metrics:emit'
  | 'theme:presets'
  | 'ui:home-widget'
  | 'ui:profile-tab'
  | 'ui:entity-slot'
  | 'ui:entity-embed'
  | 'entities:data-export'
  | 'ui:account-panel'
  | 'ui:space-panel'
  | 'ui:system-panel';

export interface SidebarNavItem {
  id: string;
  label: string;
  routeSegment: string;
  requiredRoles?: SpaceRolle[];
}

export interface SidebarGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
  requiredRoles?: SpaceRolle[];
}

export interface PluginWidgetDefinition {
  id: string;
  title: string;
  description: string;
  scopes: ScopeTyp[];
  size: 'sm' | 'md' | 'lg';
  order: number;
  routeSegment: string;
}

export type EntityDisplayMode = 'chip' | 'card' | 'embed' | 'stage';
export type EntityKind = 'item' | 'preset';
export type EntityPresetSubjectMode = 'viewer' | 'space' | 'pin_creator' | 'member';
export type EntitySlotRegion = 'badge' | 'header-action' | 'sidebar' | 'panel' | 'tab';

export interface PluginEntityQuickCreate {
  label: string;
  routeSegment: string;
}

export interface PluginEntityDeclaration {
  type: string;
  presetId?: string;
  kind: EntityKind;
  label: string;
  pluralLabel?: string;
  description?: string;
  icon?: string;
  modes: EntityDisplayMode[];
  scopes: ScopeTyp[];
  pickerEnabled?: boolean;
  pinnableToHome?: boolean;
  defaultPinned?: boolean;
  defaultSpan?: 'half' | 'full';
  supportsLiveSync?: boolean;
  quickCreate?: PluginEntityQuickCreate;
  dataSchemas?: string[];
  allowedSubjectModes?: EntityPresetSubjectMode[];
  defaultSubjectMode?: EntityPresetSubjectMode;
}

export interface EntityRouteDefinition {
  entityType: string;
  routeTemplate: string;
}

export interface EntitySlotDeclaration {
  id: string;
  targetEntityType: string;
  label: string;
  labelEn?: string;
  order?: number;
  region?: EntitySlotRegion;
  placement?: 'card' | 'tab';
}

export interface PluginManifest {
  id: PluginId;
  name: string;
  kurzbeschreibung: string;
  version: string;
  sdkVersion: '3.0';
  minCoreVersion: string;
  catalogCategory: PluginCatalogCategory;
  icon: string;
  permissions: PluginPermission[];
  navigation: {
    surface: PluginSurfaceTyp;
    scopes: PluginScopeEbene[];
    section?: PluginNavigationSection;
    order?: number;
    layout?: 'standard' | 'wide';
    defaultSidebarCollapsed?: boolean;
    sidebarGroups?: SidebarGroup[];
  };
  storagePrefix?: string;
  repositoryUrl?: string;
  author?: string;
  entities?: PluginEntityDeclaration[];
  widgets?: PluginWidgetDefinition[];
  entityRoutes?: EntityRouteDefinition[];
  entitySlots?: EntitySlotDeclaration[];
}

export interface BenutzerKonto {
  id?: string;
  uuid?: string;
  userId?: string;
  username?: string;
  displayName?: string;
  anzeigename?: string;
  email?: string;
  isSystemAdmin?: boolean;
  istSysadmin?: boolean;
  locale?: UnterstuetzteSprache;
}

export interface SpaceKontext {
  id: string;
  parentSpaceId: string | null;
  rootSpaceId: string;
  depth: 0 | 1 | 2 | 3;
  slug: string;
  name: string;
  kind: SpaceKind;
  description: string;
  accentColor: string;
  visibility: SpaceVisibility;
  joinPolicy: SpaceJoinPolicy;
  memberListVisibility: 'members' | 'admins_only';
  status: SpaceStatus;
  lockOwnerNode?: string | null;
  lockExpiresAt?: string | null;
  inheritParentAdmins: boolean;
  storageMode: SpaceStorageMode;
  storageNodeId: string;
  storageQuotaBytes: number | null;
  storageUsedBytes: number;
  storageSoftLimitPercent: number;
  actorUri?: string | null;
  homeInstance?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SpaceBreadcrumbEintrag {
  id: string;
  name: string;
  slug: string;
  kind: SpaceKind;
  depth: 0 | 1 | 2 | 3;
}

export interface MemberSpaceSummary {
  spaceId: string;
  parentSpaceId?: string | null;
  rootSpaceId?: string;
  depth?: 0 | 1 | 2 | 3;
  slug?: string;
  name: string;
  kind: SpaceKind;
  accentColor: string;
  status?: SpaceStatus;
  lifecycleState?: SpaceStatus;
  effectiveRole: SpaceRolle;
  tags: string[];
  allowMemberEventCreation?: boolean;
}

/** Alias für lokale UI-Module */
export type MemberSpaceContext = MemberSpaceSummary;

export interface ActiveScope {
  type: ScopeTyp | 'global';
  spaceId?: string;
  userId?: string;
}

export interface ResourceGrantRecord {
  id: string;
  pluginId?: PluginId;
  resourceType: string;
  resourceId: string;
  ownerPrincipal: PrincipalRef;
  granteePrincipal: PrincipalRef;
  permission: GrantPermission;
  grantedBy: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface PluginGrantsScope {
  grant(input: {
    resourceType: string;
    resourceId: string;
    grantee: PrincipalRef;
    permission?: GrantPermission;
    expiresAt?: string | null;
  }): Promise<ResourceGrantRecord>;
  revoke(input: {
    resourceType: string;
    resourceId: string;
    grantee: PrincipalRef;
  }): Promise<boolean>;
  listForResource(resourceType: string, resourceId: string): Promise<ResourceGrantRecord[]>;
  listAccessibleForCurrentUser(resourceType?: string): Promise<ResourceGrantRecord[]>;
  canCurrentUserAccess(
    resourceType: string,
    resourceId: string,
    minPermission?: GrantPermission,
  ): Promise<boolean>;
}

export interface PluginMetricsScope {
  increment(metricKey: string, amount?: number): Promise<void> | void;
}

export interface NotificationSendInput {
  recipientUserIds?: string[];
  recipientUserUuids?: string[];
  title?: string;
  titel?: string;
  message?: string;
  body?: string;
  nachricht?: string;
  linkUri?: string;
  entityUri?: string;
  link?: string;
  spaceId?: string | null;
  category?: string;
}

export interface PluginNotificationsScope {
  send(payload: NotificationSendInput): Promise<void> | void;
}

export interface PluginDbQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface PluginDbScope {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: ReadonlyArray<unknown>,
  ): Promise<PluginDbQueryResult<T>>;
}

export type PluginDatabaseClient = PluginDbScope;

export interface PluginSearchResultItem {
  id: string;
  entityType: string;
  title: string;
  subtitle?: string;
  uri: string;
  spaceId?: string | null;
  badge?: string;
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
  rrule?: string | null;
  recurrenceParentId?: string | null;
}

export interface RenderEntitySlotsParams {
  entityType: 'event' | string;
  entityUri: string;
  entityId?: string;
  entityTitle?: string;
  spaceId?: string | null;
  region?: EntitySlotRegion;
  entityMeta?: EntitySlotEventMeta | Record<string, unknown>;
  placement?: 'card' | 'tab';
}

export interface EntitySummaryField {
  label: string;
  value: string;
}

export interface PickableEntityItem {
  uri: string;
  pluginId: PluginId;
  entityType: string;
  kind?: EntityKind;
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: string;
  thumbnailUrl?: string | null;
  accentColor?: string | null;
  spaceId?: string | null;
  updatedAt?: string;
}

export interface ResolveEntityRequest {
  uri: string;
  entityType: string;
  id: string;
  config?: Record<string, unknown>;
  subjectMode?: EntityPresetSubjectMode;
  subjectUserUuid?: string | null;
}

export interface ResolvedEntitySummary {
  uri: string;
  pluginId: PluginId;
  entityType: string;
  kind?: EntityKind;
  id: string;
  accessible: boolean;
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: string;
  thumbnailUrl?: string | null;
  accentColor?: string | null;
  spaceId?: string | null;
  unavailableReason?: 'FORBIDDEN' | 'NOT_FOUND' | 'ARCHIVED' | 'UNAVAILABLE';
  summaryFields?: EntitySummaryField[];
  data?: Record<string, unknown>;
}

export interface EntityLiveSessionBridge {
  sessionId: string;
  role: 'presenter' | 'spectator';
  state: Record<string, unknown>;
  onStateChange?: (patch: Record<string, unknown>) => void;
}

export interface RenderEntityAttachmentsOptions {
  sourceUri: string;
  spaceId?: string | null;
  title?: string;
  addButtonLabel?: string;
  allowedKinds?: EntityKind[];
  allowedEntityTypes?: string[];
  editable?: boolean;
}

export interface OpenEntityPickerOptions {
  title?: string;
  allowedKinds?: EntityKind[];
  allowedEntityTypes?: string[];
  requiredDataSchema?: string;
  multiple?: boolean;
  onSelect?: (items: PickableEntityItem[]) => void;
}

export interface RenderEntityOptions {
  uri: string;
  mode: EntityDisplayMode;
  config?: Record<string, unknown>;
  liveSession?: EntityLiveSessionBridge;
}

export interface PluginLaufzeitKontext {
  activeScope: ActiveScope;
  space: SpaceKontext | null;
  spaceBreadcrumbs?: SpaceBreadcrumbEintrag[];
  effectiveRole: SpaceRolle | null;
  userTags?: string[];
  memberSpaces: readonly MemberSpaceSummary[];
  isReadOnly: boolean;
  lockInfo?: { ownerNode: string; expiresAt: string | null } | null;
  user?: BenutzerKonto;
  locale?: UnterstuetzteSprache;
  activeView?: string;
  viewSubPath?: string;
  subPath?: string;
  navigateToView?: (routeSegment: string) => void;
  navigateToUri?: (uri: string) => void;
  renderEntitySlots?: (params: RenderEntitySlotsParams) => ReactNode;
  renderEntityAttachments?: (options: RenderEntityAttachmentsOptions) => ReactNode;
  openEntityPicker?: (options: OpenEntityPickerOptions) => Promise<PickableEntityItem[] | null> | void;
  renderEntity?: (options: RenderEntityOptions) => ReactNode;
  apiFetch?: (subPfad: string, init?: RequestInit) => Promise<Response>;
}

export interface PluginAnsichtProps {
  ctx: PluginLaufzeitKontext;
}

export interface PluginEntityEmbedProps {
  uri: string;
  entityType: string;
  id: string;
  presetId?: string;
  mode: EntityDisplayMode;
  resolved?: ResolvedEntitySummary | null;
  config?: Record<string, unknown>;
  subjectMode?: EntityPresetSubjectMode;
  subjectUserUuid?: string | null;
  liveSession?: EntityLiveSessionBridge;
  ctx: PluginLaufzeitKontext;
}

export interface SidelinePlugin {
  manifest: PluginManifest;
  HauptAnsicht?: ComponentType<PluginAnsichtProps>;
  EntityEmbed?: ComponentType<PluginEntityEmbedProps>;
}

export interface PluginHttpRequest {
  method: string;
  path?: string;
  subPath?: string;
  url?: string;
  scope?: 'user' | 'space' | 'system' | 'public';
  query?: Record<string, string | string[] | undefined>;
  params?: Record<string, string>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface PluginHttpResponse {
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface PluginBackendKontext {
  pluginId: PluginId;
  manifest: PluginManifest;
  db: PluginDbScope;
  user?: BenutzerKonto;
  activeScope?: ActiveScope;
  space?: SpaceKontext | null;
  effectiveRole?: SpaceRolle | null;
  userTags?: string[];
  memberSpaces?: readonly MemberSpaceSummary[];
  isReadOnly?: boolean;
  lockInfo?: { ownerNode: string; expiresAt: string | null } | null;
  grants?: PluginGrantsScope;
  metrics?: PluginMetricsScope;
  notifications?: PluginNotificationsScope;
}

export interface PluginMigrationDef {
  id: string;
  name: string;
  sql: string;
}

export interface PluginEntityHookContext {
  pluginId: PluginId;
  manifest: PluginManifest;
  db: PluginDbScope;
  user?: BenutzerKonto;
  activeScope?: ActiveScope;
  space?: SpaceKontext | null;
  effectiveRole?: SpaceRolle | null;
  userTags?: string[];
  memberSpaces?: readonly MemberSpaceSummary[];
  grants?: PluginGrantsScope;
}

export interface SidelineBackendPlugin {
  manifest: PluginManifest;
  migrations?: ReadonlyArray<PluginMigrationDef>;
  handleRequest?: (
    req: PluginHttpRequest,
    ctx: PluginBackendKontext,
  ) => Promise<PluginHttpResponse>;
  handlePublicRequest?: (
    req: PluginHttpRequest,
    ctx: PluginBackendKontext,
  ) => Promise<PluginHttpResponse>;
  searchEntities?: (
    query: string,
    ctx: {
      pluginId: PluginId;
      manifest: PluginManifest;
      db: PluginDbScope;
      user: BenutzerKonto;
      activeScope: ActiveScope;
      space: SpaceKontext | null;
      memberSpaces: readonly MemberSpaceSummary[];
      grants?: PluginGrantsScope;
    },
  ) => Promise<readonly PluginSearchResultItem[]>;
  listPickableEntities?: (
    params: { query: string; entityType?: string; limit: number },
    ctx: PluginEntityHookContext,
  ) => Promise<readonly PickableEntityItem[]>;
  resolveEntities?: (
    params: { requests: readonly ResolveEntityRequest[] },
    ctx: PluginEntityHookContext,
  ) => Promise<readonly ResolvedEntitySummary[]>;
  exportEntityData?: (
    params: { uri: string; entityType: string; id: string; schema: string },
    ctx: PluginEntityHookContext,
  ) => Promise<unknown>;
}

export function definierePlugin(plugin: SidelinePlugin): SidelinePlugin {
  return plugin;
}

export function definiereBackendPlugin(
  plugin: SidelineBackendPlugin,
): SidelineBackendPlugin {
  return plugin;
}

// --- Calendar Domain Types ---

export type CalendarEventStatus = 'SCHEDULED' | 'CANCELLED' | 'TENTATIVE';

export type CalendarEventCategory =
  | 'training'
  | 'match'
  | 'meeting'
  | 'tournament'
  | 'general';

export type SeriesMutationScope = 'single' | 'future' | 'all';

export interface CalendarEvent {
  id: string;
  ownerScopeType: ScopeTyp;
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
  seriesMaterialized?: boolean;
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
  ownerScopeType: ScopeTyp;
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
  applyToSeries?: SeriesMutationScope;
}

export interface IcalFeedRecord {
  id: string;
  tokenHash: string;
  tokenPreview?: string;
  feedToken?: string | null;
  memberSpaceIds?: string[];
  ownerScopeType: ScopeTyp;
  ownerScopeId: string;
  createdBy: string;
  label: string;
  active: boolean;
  createdAt: string;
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
