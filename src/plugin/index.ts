/**
 * Offizieller Einstiegspunkt des SidelineOS-Plugins `SidelineOS-calendar`
 * für `@sidelineos/plugin-sdk` v3.0 (SidelineOS Core 0.3.0).
 */

export { manifest, default as calendarManifest } from './manifest';
export * from './sdk-types';
export { CalendarRepository } from './backend/repository';
export {
  createCalendarBackend,
  searchEntities,
  type CalendarBackendService,
} from './backend/handlers';
export {
  CalendarPermissionError,
  assertCanManageFeeds,
  assertCanWriteEvents,
  canManageFeeds,
  canReadEvents,
  canWriteEvents,
  getLifecycleWriteBlock,
} from './backend/permissions';
export {
  buildRRule,
  expandEventOccurrences,
  formatRRuleHumanDe,
  parseRRule,
} from './backend/rrule';
export {
  generateSecureFeedToken,
  hashFeedToken,
  serializeEventsToIcs,
} from './backend/ical';
export { AgendaView } from './ui/AgendaView';
export { MonthWeekView } from './ui/MonthWeekView';
export { EventDetailView } from './ui/EventDetailView';
export { FeedsView } from './ui/FeedsView';
export { UpcomingEventsWidget } from './ui/UpcomingEventsWidget';
export { EventFormModal } from './ui/EventFormModal';

export const pluginMigrations = ['migrations/001_init_plugin_calendar.sql'] as const;
