import type { PluginManifest } from './sdk-types';

/**
 * Offizielles Plugin-Manifest für `SidelineOS-calendar` gemäß
 * `/docs/handshakes/calendar-entity-slots-handshake.md` (Section 2).
 */
export const manifest: PluginManifest = {
  id: 'calendar',
  name: 'Kalender',
  kurzbeschreibung:
    'Termine, Trainings, Spiele und übergreifende Terminplanung für Spaces und persönliche Ansichten.',
  version: '1.0.0',
  sdkVersion: '3.0',
  minCoreVersion: '0.3.0',
  catalogCategory: 'organisation',
  icon: 'calendar',
  permissions: [
    'db:plugin-schema',
    'notifications:send',
    'share:public-links',
    'grants:manage',
    'metrics:emit',
    'ui:home-widget',
  ],
  navigation: {
    surface: 'app',
    scopes: ['user', 'space'],
    section: 'organisation',
    order: 10,
    sidebarGroups: [
      {
        id: 'calendar-views',
        label: 'Kalender',
        items: [
          { id: 'agenda', label: 'Übersicht', routeSegment: '' },
          { id: 'month', label: 'Monat', routeSegment: 'month' },
          { id: 'feeds', label: 'iCal-Feeds', routeSegment: 'feeds' },
        ],
      },
    ],
  },
  widgets: [
    {
      id: 'upcoming-events',
      title: 'Nächste Termine',
      description: 'Kommende Trainings, Spiele und Meetings im Überblick.',
      scopes: ['user', 'space'],
      size: 'md',
      order: 10,
      routeSegment: '',
    },
  ],
  entityRoutes: [{ entityType: 'event', routeTemplate: 'event/:id' }],
};

export default manifest;
