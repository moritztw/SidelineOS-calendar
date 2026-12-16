import pluginJson from '../../plugin.json';
import type { PluginManifest } from './sdk-types';

/**
 * Offizielles Plugin-Manifest für `SidelineOS-calendar` gemäß
 * `/docs/handshakes/calendar-entity-slots-handshake.md` (Section 2).
 * Single Source of Truth ist die Root-Datei `/plugin.json`, die vom
 * SidelineOS-Core-Installer (`[manifest-validate]`) geprüft wird.
 */
export const manifest: PluginManifest = pluginJson as PluginManifest;

export default manifest;
