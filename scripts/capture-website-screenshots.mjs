#!/usr/bin/env node
/**
 * Wiederverwendbares Skript zur Aufnahme produktionsreifer Website-Screenshots
 * für SidelineOS-calendar im Theme „Ashe Warm Paper (Hell)“ (`ashe-warm`).
 *
 * Nutzung:
 *   node scripts/capture-website-screenshots.mjs
 *   CAPTURE_URL=http://localhost:3000 SLUG=kalender node scripts/capture-website-screenshots.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.CAPTURE_URL || 'http://localhost:3000';
const SLUG = process.env.SLUG || 'kalender';
const OUT_DIR = path.resolve(process.cwd(), 'screenshots-website');
const KEEP_PNG = process.env.KEEP_PNG === '1';

const VIEWPORT = { width: 1440, height: 900 };
const DEVICE_SCALE_FACTOR = 2;
const WEBP_QUALITY = 84;

function findChromiumExecutable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Erzeugt realistische, deutschsprachige American-Football-Beispieldaten
 * rund um das aktuelle Datum (ohne personenbezogene Echtdaten, ohne Lorem Ipsum).
 *
 * `includeEarlierMonthEvents`:
 * - false für die Agenda-Hauptansicht (startet direkt bei „Heute“ bis zum Spieltag)
 * - true für die Monatsansicht (befüllt den gesamten laufenden Monat ausgewogen)
 */
function buildFootballSeedState({ includeEarlierMonthEvents = false } = {}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const year = now.getFullYear();
  const month = now.getMonth();

  const makeIso = (dayOffset, hour, minute = 0) => {
    const d = new Date(year, month, now.getDate() + dayOffset, hour, minute, 0, 0);
    return d.toISOString();
  };

  const makeMonthDayIso = (dayOfMonth, hour, minute = 0) => {
    const d = new Date(year, month, dayOfMonth, hour, minute, 0, 0);
    return d.toISOString();
  };

  // Nächster Samstag ab heute (oder +5 Tage, damit der Spieltag realistisch auf einen Samstag fällt)
  const daysUntilSaturday = (6 - now.getDay() + 7) % 7 || 5;
  const gamedayOffset = daysUntilSaturday >= 2 ? daysUntilSaturday : daysUntilSaturday + 7;

  const upcomingEvents = [
    // Heute: Mannschaftstraining (materialisierte Serie)
    {
      id: 'evt_af_training_1',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Team-Training: Spread Offense & Blitz Pickup',
      description:
        'Fokus auf Trips-Right-Passing-Tree (Mesh & Smash), Protection-Calls gegen A-Gap-Blitze sowie Redzone-Team-Period. Pads ab 18:15 Uhr.',
      location: 'Sportpark Nord · Kunstrasen B',
      category: 'training',
      startsAt: makeIso(0, 18, 30),
      endsAt: makeIso(0, 20, 30),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=10',
      recurrenceParentId: null,
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    // Morgen: U19 Film-Session & persönliches Coaches-Meeting
    {
      id: 'evt_af_u19_film',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_u19_junioren',
      title: 'U19 Film-Session: Cover-3 & Redzone-Tendenzen',
      description:
        'Gemeinsame Videoauswertung der letzten Begegnung (Trips-Formations, Run-Pass-Verhältnis bei 2nd & Long) im Seminarraum, anschließend 45 Min. Footwork & Indy-Drills.',
      location: 'Leistungszentrum · Seminarraum 1.04',
      category: 'training',
      startsAt: makeIso(1, 17, 30),
      endsAt: makeIso(1, 19, 15),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;COUNT=6',
      recurrenceParentId: null,
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_coaches_meeting',
      ownerScopeType: 'user',
      ownerScopeId: 'usr_coach_moritz',
      title: 'Coaches-Meeting: Gameplan & Call-Sheet Woche 7',
      description:
        'Abstimmung der Opening-15-Plays, 3rd-Down-Subpackages und Sideline-Kommunikation mit OC, DC und Special-Teams-Coordinator.',
      location: 'Vereinsheim · Taktikraum 2',
      category: 'meeting',
      startsAt: makeIso(1, 19, 30),
      endsAt: makeIso(1, 21, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    // Übermorgen: 2. Trainingseinheit der Serie
    {
      id: 'evt_af_training_2',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Team-Training: Inside Zone & Two-Minute Drill',
      description:
        'Fortsetzung der Gameplan-Installation: Inside Zone / Duo Run Fit sowie 7-on-7 gegen Cover-3-Rotationen.',
      location: 'Sportpark Nord · Kunstrasen B',
      category: 'training',
      startsAt: makeIso(2, 18, 30),
      endsAt: makeIso(2, 20, 30),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=10',
      recurrenceParentId: 'evt_af_training_1',
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    // Spieltag-Highlight am Samstag (Detailansicht-Star!)
    {
      id: 'gfl2-spieltag-7',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'GFL2 Punktspiel: Nordstern Lions vs. Baltic Hurricanes',
      description:
        '7. Spieltag der GFL2 Nord. Treffpunkt 120 Minuten vor Kickoff (14:00 Uhr) in Kabine 2 zum Taping & Equipment-Check. Offense-Walkthrough (Trips Right / Bunch) und Special-Teams-Warm-up erfolgen exakt nach verknüpftem Spieltags-Ablaufplan.',
      location: 'Stadion am Ring · Hauptfeld',
      category: 'match',
      startsAt: makeIso(gamedayOffset, 15, 0),
      endsAt: makeIso(gamedayOffset, 18, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    // Gesamtverein-Event am Sonntag
    {
      id: 'evt_af_tryout_camp',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_verein_haupt',
      title: 'Vereins-Combine & Flag-/Tackle-Tryout',
      description:
        'Offener Sichtungstag für alle Jugend- und Seniorenteams inkl. 40-Yard-Dash, L-Drill und Position-Workshops.',
      location: 'Sportpark Nord · Gesamtanlage',
      category: 'tournament',
      startsAt: makeIso(gamedayOffset + 1, 10, 0),
      endsAt: makeIso(gamedayOffset + 1, 16, 0),
      allDay: true,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_vorstand_clara',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    // Folgewoche
    {
      id: 'evt_af_training_3',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Team-Training: Redzone & Goal-Line Packages',
      description:
        'Situational Football: 3rd-and-Medium-Conversions, Goal-Line-Defense und Special-Teams-Drills.',
      location: 'Sportpark Nord · Kunstrasen B',
      category: 'training',
      startsAt: makeIso(7, 18, 30),
      endsAt: makeIso(7, 20, 30),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=10',
      recurrenceParentId: 'evt_af_training_1',
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_u19_film_2',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_u19_junioren',
      title: 'U19 Film-Session: Pass-Rush & Tackle-Technik',
      description:
        'Analyse der Edge-Contain-Zuweisungen und Open-Field-Tackling mit anschließendem Positionsblock.',
      location: 'Leistungszentrum · Seminarraum 1.04',
      category: 'training',
      startsAt: makeIso(8, 17, 30),
      endsAt: makeIso(8, 19, 15),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;COUNT=6',
      recurrenceParentId: 'evt_af_u19_film',
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_training_4',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'Team-Training: Walkthrough & Special Teams',
      description:
        'Kickoff-Coverage, Punt-Return-Lanes und finaler Script-Durchlauf vor dem Auswärtsspiel.',
      location: 'Sportpark Nord · Kunstrasen B',
      category: 'training',
      startsAt: makeIso(9, 18, 30),
      endsAt: makeIso(9, 20, 15),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=10',
      recurrenceParentId: 'evt_af_training_1',
      seriesMaterialized: true,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_next_match',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_herren_1',
      title: 'GFL2 Punktspiel: Lions @ Harbor Monarchs',
      description: '8. Spieltag GFL2 Nord · Gemeinsame Busabfahrt ab Vereinsheim.',
      location: 'Monarchs Field · Hauptplatz',
      category: 'match',
      startsAt: makeIso(10, 15, 0),
      endsAt: makeIso(10, 18, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_u19_match',
      ownerScopeType: 'space',
      ownerScopeId: 'spc_u19_junioren',
      title: 'Jugend-Oberliga: U19 Tackle vs. Harbor Knights',
      description:
        'Heimspiel der U19 Tackle-Mannschaft. Passkontrolle ab 11:30 Uhr, Kickoff um 13:00 Uhr.',
      location: 'Sportpark Nord · Stadionplatz',
      category: 'match',
      startsAt: makeIso(gamedayOffset + 1, 12, 0),
      endsAt: makeIso(gamedayOffset + 1, 14, 45),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'SCHEDULED',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'evt_af_clinic',
      ownerScopeType: 'user',
      ownerScopeId: 'usr_coach_moritz',
      title: 'AFVD Coaches-Clinic: Modern RPO Concepts',
      description: 'Persönliche Trainerfortbildung zur Integration von Glance- und Bubble-RPOs.',
      location: 'Online-Seminar',
      category: 'meeting',
      startsAt: makeIso(12, 18, 0),
      endsAt: makeIso(12, 20, 0),
      allDay: false,
      timezone: 'Europe/Berlin',
      rrule: null,
      recurrenceParentId: null,
      seriesMaterialized: false,
      status: 'TENTATIVE',
      accentColor: null,
      createdBy: 'usr_coach_moritz',
      updatedAt: nowIso,
      createdAt: nowIso,
    },
  ];

  // Für die Monatsansicht befüllen wir auch die ersten drei Wochen des laufenden Monats
  // realistisch mit Trainings, Spieltagen, Film-Sessions und Vereins-Terminen.
  const earlierMonthEvents = includeEarlierMonthEvents
    ? [
        {
          id: 'evt_af_m_01',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Team-Training: Base Offense & Pass Pro',
          description: 'Basis-Installation O-Line & Quarterback-Timing.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(1, 18, 30),
          endsAt: makeMonthDayIso(1, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_02',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_u19_junioren',
          title: 'U19 Tackle: Fundamentals & Pursuit',
          description: 'Tackling-Drills und Pursuit-Angles.',
          location: 'Sportpark Nord · Nebenplatz',
          category: 'training',
          startsAt: makeMonthDayIso(2, 17, 30),
          endsAt: makeMonthDayIso(2, 19, 15),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_03',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Team-Training: 7-on-7 & Redzone',
          description: 'Passing-Skelly gegen Cover-2 und Cover-3.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(3, 18, 30),
          endsAt: makeMonthDayIso(3, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_04',
          ownerScopeType: 'user',
          ownerScopeId: 'usr_coach_moritz',
          title: 'Scouting-Call: Defense-Tendenzen',
          description: 'Gegneranalyse für Spieltag 5.',
          location: 'Online · Video-Room',
          category: 'meeting',
          startsAt: makeMonthDayIso(4, 19, 0),
          endsAt: makeMonthDayIso(4, 20, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_05',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'GFL2 Heimspiel: Lions vs. Cougars',
          description: '5. Spieltag GFL2 Nord · Heimspiel im Stadion am Ring.',
          location: 'Stadion am Ring · Hauptfeld',
          category: 'match',
          startsAt: makeMonthDayIso(5, 15, 0),
          endsAt: makeMonthDayIso(5, 18, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_06',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_verein_haupt',
          title: 'Vorstands- & Abteilungs-Sync',
          description: 'Saisonplanung & Platzbelegung 2027.',
          location: 'Vereinsheim · Konferenzraum',
          category: 'meeting',
          startsAt: makeMonthDayIso(7, 19, 0),
          endsAt: makeMonthDayIso(7, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_vorstand_clara',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_08',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Team-Training: Run Fits & Gap Control',
          description: 'Front-Seven-Drills und Inside-Zone-Reads.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(8, 18, 30),
          endsAt: makeMonthDayIso(8, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_09',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_u19_junioren',
          title: 'U19 Film-Session & Position Drills',
          description: 'Auswertung der Pass-Protection.',
          location: 'Leistungszentrum · Seminarraum 1.04',
          category: 'training',
          startsAt: makeMonthDayIso(9, 17, 30),
          endsAt: makeMonthDayIso(9, 19, 15),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_10',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Team-Training: Special Teams & 2-Min',
          description: 'Punt-Coverage und Hurry-Up-Offense.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(10, 18, 30),
          endsAt: makeMonthDayIso(10, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_12',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_u19_junioren',
          title: 'U19 Testspiel vs. Silver Eagles',
          description: 'Freundschafts-Scrimmage über 4 Quarters.',
          location: 'Sportpark Nord · Stadionplatz',
          category: 'match',
          startsAt: makeMonthDayIso(12, 13, 0),
          endsAt: makeMonthDayIso(12, 15, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_13',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_verein_haupt',
          title: 'Equipment-Ausgabe & Helm-Check',
          description: 'Zentrale Ausrüstungskontrolle durch Equipment-Staff.',
          location: 'Vereinsheim · Lager Ost',
          category: 'other',
          startsAt: makeMonthDayIso(13, 11, 0),
          endsAt: makeMonthDayIso(13, 14, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_vorstand_clara',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_15',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Offense & Defense Install: Bunch',
          description: 'Wochenstart-Installation für Auswärtsspiel.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(15, 18, 30),
          endsAt: makeMonthDayIso(15, 20, 30),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_16',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_u19_junioren',
          title: 'U19 Athletik- & Speed-Block',
          description: 'Sprintmechanik und Core-Stabilisation.',
          location: 'Sportpark Nord · Nebenplatz',
          category: 'training',
          startsAt: makeMonthDayIso(16, 17, 30),
          endsAt: makeMonthDayIso(16, 19, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_17',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Team-Training: Walkthrough & Script',
          description: 'Finaler Walkthrough ohne Pads.',
          location: 'Sportpark Nord · Kunstrasen B',
          category: 'training',
          startsAt: makeMonthDayIso(17, 18, 30),
          endsAt: makeMonthDayIso(17, 20, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_m_19',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Auswärtsspiel: Lions @ Falcons',
          description: '6. Spieltag GFL2 Nord · Abfahrt Mannschaftsbus um 09:30 Uhr.',
          location: 'Stadion Süd · Feld 1',
          category: 'match',
          startsAt: makeMonthDayIso(19, 15, 0),
          endsAt: makeMonthDayIso(19, 18, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'SCHEDULED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        {
          id: 'evt_af_scrimmage_cancelled',
          ownerScopeType: 'space',
          ownerScopeId: 'spc_herren_1',
          title: 'Scrimmage vs. Timberwolves',
          description: 'Wegen witterungsbedingter Rasensperre abgesagt.',
          location: 'Nebenplatz 3',
          category: 'match',
          startsAt: makeMonthDayIso(18, 19, 0),
          endsAt: makeMonthDayIso(18, 21, 0),
          allDay: false,
          timezone: 'Europe/Berlin',
          rrule: null,
          recurrenceParentId: null,
          seriesMaterialized: false,
          status: 'CANCELLED',
          accentColor: null,
          createdBy: 'usr_coach_moritz',
          updatedAt: nowIso,
          createdAt: nowIso,
        },
      ]
    : [];

  return {
    events: [...earlierMonthEvents, ...upcomingEvents],
    feeds: [
      {
        id: 'feed_herren_public',
        tokenHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        tokenPreview: '9f41a8…7c2e',
        feedToken: '9f41a8c3b2e74d5a10f6e892a34c5d6e7f8091a2b3c47c2e',
        ownerScopeType: 'space',
        ownerScopeId: 'spc_herren_1',
        createdBy: 'usr_coach_moritz',
        label: '1. Herren Spiel- & Trainingsplan',
        active: true,
        createdAt: nowIso,
      },
      {
        id: 'feed_user_personal',
        tokenHash: '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
        tokenPreview: '4b19d2…e01a',
        feedToken: '4b19d2e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3e01a',
        ownerScopeType: 'user',
        ownerScopeId: 'usr_coach_moritz',
        createdBy: 'usr_coach_moritz',
        label: 'Mein Kalender (Alle Bereiche)',
        active: true,
        createdAt: nowIso,
      },
    ],
    grants: [
      {
        id: 'grt_tryout_herren',
        entityType: 'event',
        entityId: 'evt_af_tryout_camp',
        sourceSpaceId: 'spc_verein_haupt',
        targetSpaceId: 'spc_herren_1',
        accessLevel: 'READ',
        createdBy: 'usr_vorstand_clara',
        createdAt: nowIso,
      },
    ],
  };
}

/**
 * Authentisches SidelineOS Theme „Ashe Warm Paper (Hell)“ (`ashe-warm`) +
 * Ausblenden reiner Sandbox-/Entwickler-Elemente (ohne Produktionscode zu ändern).
 */
const ASHE_WARM_CAPTURE_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600;6..72,700&display=swap');

:root {
  --sl-canvas: #F8F5EE !important;
  --sl-surface: #FFFFFF !important;
  --sl-surface-2: #F2EDE3 !important;
  --sl-hover: #F5F0E6 !important;
  --sl-active: #FBF0E6 !important;
  --sl-accent: #B34B0B !important;
  --sl-accent-soft: #FBF0E6 !important;
  --sl-accent-contrast: #FFFFFF !important;
  --sl-heading: #1F1915 !important;
  --sl-text: #382F28 !important;
  --sl-muted: #756A5D !important;
  --sl-subtle: #9A8E80 !important;
  --sl-border: #E5DDD0 !important;
  --sl-border-strong: #D5CBB9 !important;
  --sl-success: #1D7A46 !important;
  --sl-success-soft: #EDF8F1 !important;
  --sl-warning: #B45309 !important;
  --sl-warning-soft: #FEF6E7 !important;
  --sl-danger: #B91C1C !important;
  --sl-danger-soft: #FDF2F2 !important;
  --sl-info: #B34B0B !important;
  --sl-info-soft: #FBF0E6 !important;
  --font-display: "Newsreader", Georgia, "Times New Roman", serif !important;
}

html, body {
  background-color: #F8F5EE !important;
  color: #382F28 !important;
  scrollbar-width: none !important;
  overflow-x: hidden !important;
}

*::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}

input[type="checkbox"] {
  accent-color: #B34B0B !important;
}

h1, h2, h3, h4 {
  font-family: "Newsreader", Georgia, "Times New Roman", serif !important;
  color: #1F1915 !important;
}

/* Preview-Shell Tailwind-Farben auf Ashe Warm Paper ('ashe-warm') mappen */
.bg-slate-50 { background-color: #F8F5EE !important; }
.bg-white, .bg-white\\/95 { background-color: #FFFFFF !important; }
.bg-slate-100, .bg-slate-200\\/70 { background-color: #EFEAE0 !important; }
.bg-slate-900 { background-color: #ECE5D8 !important; color: #1F1915 !important; }
.bg-slate-900.text-white { background-color: #ECE5D8 !important; color: #1F1915 !important; }
.bg-blue-700 { background-color: #B34B0B !important; color: #FFFFFF !important; }
.bg-blue-700:hover { background-color: #9A3F08 !important; }
.bg-blue-50 { background-color: #EFE8DB !important; }
.text-blue-800, .text-blue-700 { color: #9C3F08 !important; }
.border-blue-700, .border-blue-600 { border-color: #B34B0B !important; }
.border-slate-200 { border-color: #E5DDD0 !important; }
.border-slate-100 { border-color: #EFE9DE !important; }
.divide-slate-100 > :not(:last-child) { border-color: #EFE9DE !important; }
.text-slate-900 { color: #1F1915 !important; }
.text-slate-800 { color: #2F2720 !important; }
.text-slate-700 { color: #4A4036 !important; }
.text-slate-600 { color: #63574B !important; }
.text-slate-500 { color: #756A5D !important; }
.text-slate-400 { color: #9A8E80 !important; }

/* Sidebar & Topbar auf warmes Papier abstimmen (analog alpha.sidelineos.de) */
aside {
  background-color: #FAF7F1 !important;
  border-right-color: #E5DDD0 !important;
}

header {
  background-color: #FAF7F1 !important;
  border-bottom-color: #E5DDD0 !important;
}

/* Panels & Karten mit sanfter Ashe-Papier-Tiefe */
.sl-panel, .sl-card, section.rounded-xl {
  background-color: #FFFFFF !important;
  border-color: #E5DDD0 !important;
  box-shadow: 0 1px 2px rgba(42, 31, 20, 0.03);
}

/* Agenda-Ansicht: ausgewogene Abstände, damit Heute bis Samstag-Spieltag komplett ohne Abschneiden sichtbar sind */
[data-capture-view="agenda"] main {
  padding-top: 1.25rem !important;
  padding-bottom: 1.25rem !important;
}
[data-capture-view="agenda"] .sl-p-calendar-stack-lg {
  gap: 1rem !important;
}
[data-capture-view="agenda"] .sl-p-calendar-event-row {
  padding-top: 0.72rem !important;
  padding-bottom: 0.72rem !important;
}

/* Detailansicht: kompakte Vertikalabstände & sauberes Sidebar-Wrapping ohne Overflow */
[data-capture-view="detail"] main {
  padding-top: 0.9rem !important;
  padding-bottom: 0.9rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-stack-lg {
  gap: 0.75rem !important;
}
[data-capture-view="detail"] .sl-panel.p-6 {
  padding: 0.95rem 1.2rem !important;
}
[data-capture-view="detail"] section.rounded-xl.p-5 {
  padding: 0.95rem 1.15rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-grid {
  gap: 1rem !important;
  grid-template-columns: minmax(0, 1fr) 23.5rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar section > div:first-child {
  flex-direction: column !important;
  align-items: stretch !important;
  gap: 0.65rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar section > div:first-child > div:last-child {
  width: 100% !important;
  justify-content: space-between !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar section > div:first-child > div:last-child > button {
  flex: 1 1 0 !important;
  text-align: center !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar .divide-y > div {
  padding-top: 0.55rem !important;
  padding-bottom: 0.55rem !important;
  gap: 0.5rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar .divide-y > div > .min-w-0 {
  display: flex !important;
  flex-direction: column !important;
  gap: 0.08rem !important;
  line-height: 1.22 !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar .divide-y > div > .min-w-0 > span {
  margin-left: 0 !important;
  white-space: nowrap !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-sidebar .divide-y > div > .shrink-0 {
  gap: 0.65rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-meta {
  margin-top: 0.65rem !important;
  padding-top: 0.65rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-desc {
  margin-top: 0.6rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-footer {
  margin-top: 0.65rem !important;
  padding-top: 0.65rem !important;
}
[data-capture-view="detail"] .sl-p-calendar-detail-title {
  font-size: 1.4rem !important;
  line-height: 1.22 !important;
}

/* Monatsansicht: alle 6 Kalenderwochen sauber ohne Abschneiden in 1440x900 darstellen */
[data-capture-view="month"] main {
  padding-top: 1.1rem !important;
  padding-bottom: 1rem !important;
}
[data-capture-view="month"] .sl-p-calendar-stack-lg {
  gap: 0.9rem !important;
}
[data-capture-view="month"] .sl-p-calendar-month-cell {
  min-height: 5.75rem !important;
  padding: 0.4rem 0.45rem !important;
}
[data-capture-view="month"] .sl-p-calendar-month-pill {
  padding: 0.16rem 0.35rem !important;
  font-size: 11px !important;
}

/* Sandbox- / Entwickler-Leisten & Toasts für Website-Screenshots ausblenden */
[data-capture-hide="true"],
[role="status"] {
  display: none !important;
}
`;

async function sanitizeSandboxChrome(page, viewKey) {
  await page.evaluate((currentView) => {
    document.documentElement.setAttribute('data-capture-view', currentView);

    // 1. Sidebar: Entwickler-Elemente ausblenden & produktive Namen setzen (Farbpunkte erhalten!)
    const aside = document.querySelector('aside');
    if (aside) {
      for (const el of aside.querySelectorAll('div')) {
        if (el.children.length === 0) {
          const txt = el.textContent?.trim();
          if (txt === 'calendar · SDK 3.0') {
            el.textContent = 'Organisation · Kalender';
          }
          if (txt === 'SidelineOS') {
            el.innerHTML = 'Sideline<span style="color:#B34B0B">OS</span>';
            el.style.fontFamily = '"Newsreader", Georgia, serif';
            el.style.fontSize = '1.08rem';
          }
          if (txt === 'Scope & Spaces') {
            el.textContent = 'Bereiche';
          }
          if (txt === 'Core-Kontext testen' && el.parentElement) {
            el.parentElement.setAttribute('data-capture-hide', 'true');
          }
        }
      }

      for (const btn of aside.querySelectorAll('button')) {
        const txt = btn.textContent?.trim() || '';
        if (txt.includes('Manifest & SQL-Schema') && btn.parentElement) {
          btn.parentElement.setAttribute('data-capture-hide', 'true');
        }
        if (txt === 'Start-Hub Widget') {
          btn.setAttribute('data-capture-hide', 'true');
        }
        if (txt.includes('Saison-Archiv 2025/26')) {
          btn.setAttribute('data-capture-hide', 'true');
        }

        // NUR Blatt-Spans umbenennen, damit die farbigen Space-Punkte erhalten bleiben
        for (const span of btn.querySelectorAll('span')) {
          if (span.children.length === 0) {
            const stxt = span.textContent?.trim();
            if (stxt === 'U19 Junioren') span.textContent = 'U19 Tackle';
            if (stxt === 'SV Nordstern Gesamtverein') span.textContent = 'Nordstern Lions e.V.';
          }
        }
      }
    }

    // 2. Debug-Route-Zeile (`/me/calendar` bzw. `/spaces/spc_...`) im Sub-Header ausblenden
    for (const span of document.querySelectorAll('main span.font-mono')) {
      const txt = span.textContent?.trim() || '';
      if (txt.startsWith('/me/calendar') || txt.startsWith('/spaces/')) {
        if (span.parentElement) {
          span.parentElement.setAttribute('data-capture-hide', 'true');
        }
      }
    }

    // 3. Space-Filter & Label-Texte im Main-Content & Header an American Football angleichen
    for (const el of document.querySelectorAll('main span, main label, main h1, main p, header span')) {
      if (el.children.length === 0) {
        const txt = el.textContent?.trim();
        if (txt === 'U19 Junioren') el.textContent = 'U19 Tackle';
        if (txt === 'SV Nordstern Gesamtverein') el.textContent = 'Nordstern Lions e.V.';
        if (txt === 'Saison-Archiv 2025/26' && el.parentElement?.tagName === 'LABEL') {
          el.parentElement.setAttribute('data-capture-hide', 'true');
        }
      }
    }

    // 4. Agenda: realistisch variierte Zusagen-Zahlen je Terminzeile statt einheitlicher Demo-Zahl
    if (currentView === 'agenda') {
      const realisticCounts = ['28 Zusagen', '19 Zusagen', '6 Zusagen', '26 Zusagen', '34 Zusagen', '22 Zusagen', '31 Zusagen'];
      let idx = 0;
      const badgeWalker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
      let tNode;
      while ((tNode = badgeWalker.nextNode())) {
        if (tNode.nodeValue && tNode.nodeValue.trim() === '4 Zusagen') {
          tNode.nodeValue = tNode.nodeValue.replace('4 Zusagen', realisticCounts[idx % realisticCounts.length]);
          idx += 1;
        }
      }
    }

    // 5. Detailansicht: Überlaufende interne Entity-URI im Anwesenheits-Header & Anhangs-Texte polieren
    if (currentView === 'detail') {
      for (const el of document.querySelectorAll('main span, main div')) {
        if (el.children.length === 0) {
          const txt = el.textContent?.trim() || '';
          if (txt.startsWith('sideline://calendar/event/') && !el.closest('code')) {
            el.textContent = 'GFL2 Spieltag';
          }
          if (txt === 'Trainingsplan Dienstag (105 Min.)') {
            el.textContent = 'Spieltags-Ablaufplan: GFL2 Heimspiel (180 Min.)';
          }
          if (txt === '4 Blöcke · Offense & Defense Spuren') {
            el.textContent = '4 Blöcke · Warm-up, Walkthrough & Special Teams';
          }
        }
      }
    }

    // 6. Demo-Slot-Begriffe (Attendance & Ablaufplan) auf realistische American-Football-Begriffe setzen
    const textReplacements = [
      ['Kapitän', 'Quarterback'],
      ['Torwart', 'Linebacker'],
      ['Abwehr', 'Offensive Line'],
      ['Mittelfeld', 'Wide Receiver'],
      ['Angriff', 'Free Safety'],
      ['Trainer', 'Head Coach'],
      ['Aktivierung & Passformen (Gruppe A)', 'Dynamic Warm-up, Ball-Security & Indy-Drills (QB/WR/RB)'],
      ['Torwart-Warmup & Abstimmung Viererkette', 'D-Line Get-Off & Secondary Cover-3 Communication'],
      ['Umschaltspiel 6-gegen-4 im Halbraum', '7-on-7 Passing: Trips Right Mesh, Smash & Flood'],
      ['Kompaktheit & Verschieben bei Ballverlust', 'Inside Run Fit: Box-Alignment & Gap Integrity'],
      ['Standard-Varianten (Eckball & Freistoß)', 'Special Teams: Kickoff-Coverage & Punt-Protection'],
      ['Raumdeckung am 1. Pfosten', 'Punt-Return-Block & Field-Goal-Rush'],
      ['Abschlussspiel 11-gegen-11 & Cooldown', 'Team Period 11-on-11 (Redzone & Two-Minute Drill)'],
      ['Spur 1 · Offensive / Feld', 'Spur 1 · Offense (QB / Skill / O-Line)'],
      ['Spur 2 · Defensive / Torwart', 'Spur 2 · Defense (D-Line / LB / DB)'],
      ['Parallele Gruppen-Spuren aus SidelineOS-timetable (Referenz über entity_uri).', 'Parallele Gruppen-Spuren aus dem Spieltags-Ablaufplan.'],
      ['SidelineOS-attendance', 'Anwesenheit'],
    ];

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      let val = node.nodeValue;
      if (!val) continue;
      for (const [from, to] of textReplacements) {
        if (val.includes(from)) {
          val = val.split(from).join(to);
        }
      }
      if (val !== node.nodeValue) {
        node.nodeValue = val;
      }
    }
  }, viewKey);
}

function convertPngToWebp(pngPath, webpPath) {
  execFileSync('convert', [
    pngPath,
    '-filter',
    'Lanczos',
    '-resize',
    `${VIEWPORT.width}x${VIEWPORT.height}!`,
    '-quality',
    String(WEBP_QUALITY),
    '-define',
    'webp:method=6',
    webpPath,
  ]);

  if (KEEP_PNG) {
    execFileSync('convert', [
      pngPath,
      '-filter',
      'Lanczos',
      '-resize',
      `${VIEWPORT.width}x${VIEWPORT.height}!`,
      pngPath,
    ]);
  } else {
    fs.unlinkSync(pngPath);
  }
}

function inspectImage(filePath) {
  const stats = fs.statSync(filePath);
  const dims = execFileSync('identify', ['-format', '%wx%h', filePath], {
    encoding: 'utf8',
  }).trim();
  return {
    path: path.relative(process.cwd(), filePath),
    dimensions: dims,
    bytes: stats.size,
    kb: Number((stats.size / 1024).toFixed(1)),
  };
}

async function captureShot(page, filenameBase, viewKey) {
  await sanitizeSandboxChrome(page, viewKey);
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(350);

  const tmpPng = path.join(OUT_DIR, `${filenameBase}.png`);
  const outWebp = path.join(OUT_DIR, `${filenameBase}.webp`);
  await page.screenshot({
    path: tmpPng,
    type: 'png',
    fullPage: false,
  });
  convertPngToWebp(tmpPng, outWebp);
  return inspectImage(outWebp);
}

async function openSeededPage(context, seedState) {
  const page = await context.newPage();
  await page.addInitScript((state) => {
    window.localStorage.setItem('sidelineos_calendar_plugin_v1', JSON.stringify(state));
  }, seedState);
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: ASHE_WARM_CAPTURE_CSS });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  return page;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const executablePath = findChromiumExecutable();

  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
    });

    const results = [];

    // ------------------------------------------------------------------
    // Screenshot 1 & 2: Agenda (ab „Heute“) & Detailansicht GFL2-Spieltag
    // ------------------------------------------------------------------
    const agendaSeed = buildFootballSeedState({ includeEarlierMonthEvents: false });
    const page1 = await openSeededPage(context, agendaSeed);

    await page1.locator('aside button', { hasText: 'Mein Kalender' }).first().click();
    await page1.waitForTimeout(250);
    results.push({
      id: `${SLUG}.webp`,
      description:
        'Aggregierte Kalender-Übersicht (Mein Kalender) ab dem heutigen Spieltag/Training mit farbcodierten Bereichen, Kategorie-Filtern, Serienterminen und Anwesenheits-Badges.',
      ...(await captureShot(page1, SLUG, 'agenda')),
    });

    // Detailansicht öffnen
    await page1.locator('aside button', { hasText: '1. Herren' }).first().click();
    await page1.waitForTimeout(250);
    await page1
      .locator('main button', { hasText: 'GFL2 Punktspiel: Nordstern Lions vs. Baltic Hurricanes' })
      .first()
      .click();
    await page1.waitForTimeout(350);

    // Zweiten Anhang (Ablaufplan) über den echten Anhangs-Picker hinzufügen
    const addAttachmentBtn = page1.locator('main button', { hasText: 'Anhang hinzufügen' }).first();
    if (await addAttachmentBtn.isVisible()) {
      await addAttachmentBtn.click();
      await page1.waitForTimeout(200);
      const runbookOption = page1
        .locator('[role="dialog"] button', { hasText: 'Trainingsplan Dienstag' })
        .first();
      if (await runbookOption.isVisible()) {
        await runbookOption.click();
        await page1.waitForTimeout(250);
      }
    }

    results.push({
      id: `${SLUG}-2.webp`,
      description:
        'Termindetailansicht eines GFL2-Spieltags mit Zeitraum, Ort, Direktlink, verknüpften Anhängen (Play & Spieltags-Ablaufplan), Anwesenheits-Rückmeldung und Ablaufplan-Spuren.',
      ...(await captureShot(page1, `${SLUG}-2`, 'detail')),
    });
    await page1.close();

    // ------------------------------------------------------------------
    // Screenshot 3: Vollständig befüllte Monatsansicht („Mein Kalender“)
    // ------------------------------------------------------------------
    const monthSeed = buildFootballSeedState({ includeEarlierMonthEvents: true });
    const page2 = await openSeededPage(context, monthSeed);

    await page2.locator('aside button', { hasText: 'Mein Kalender' }).first().click();
    await page2.waitForTimeout(200);
    await page2.locator('aside button', { hasText: 'Monat' }).first().click();
    await page2.waitForTimeout(350);

    results.push({
      id: `${SLUG}-3.webp`,
      description:
        'Monatsraster-Ansicht (Mein Kalender) mit farbcodierten GFL2-Spielen, Trainingsserien, U19-Film-Sessions, Coaches-Meetings und Vereins-Events über den gesamten Monat.',
      ...(await captureShot(page2, `${SLUG}-3`, 'month')),
    });
    await page2.close();

    console.log(JSON.stringify({ slug: SLUG, outDir: OUT_DIR, screenshots: results }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Screenshot-Aufnahme fehlgeschlagen:', err);
  process.exit(1);
});
