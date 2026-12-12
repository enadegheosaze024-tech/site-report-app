// -------------------------------------------------------------------
// Constants
// -------------------------------------------------------------------
// Central constants used across the app, defined once here so they stay
// consistent between the UI, validation, and sync logic.

import type { Weather } from './types';

// -------------------------------------------------------------------
// Weather Options
// -------------------------------------------------------------------
// Exact weather labels used in daily reports. Matches the Weather enum:
// SUNNY / CLOUDY / WINDY / RAIN (never extended without a spec change).
export const WEATHER_OPTIONS: { value: 'SUNNY' | 'CLOUDY' | 'WINDY' | 'RAIN'; label: string }[] = [
  { value: 'SUNNY', label: 'Sunny' },
  { value: 'CLOUDY', label: 'Cloudy' },
  { value: 'WINDY', label: 'Windy' },
  { value: 'RAIN', label: 'Rain' },
];

// -------------------------------------------------------------------
// Weather Values
// -------------------------------------------------------------------
// Plain string values of the weather enum, in fixed order. Used for Zod
// enum validation (z.enum) where a plain string tuple is required.
export const WEATHER_VALUES: [Weather, Weather, Weather, Weather] = [
  'SUNNY',
  'CLOUDY',
  'WINDY',
  'RAIN',
];

// -------------------------------------------------------------------
// Storage Keys
// -------------------------------------------------------------------
// Keys used by the offline draft sync layer (IndexedDB / localStorage).
// DRAFT_PREFIX / LEDGER_DRAFT_PREFIX scope draft records by feature.
// LAST_SYNC records the timestamp of the most recent successful sync.
export const STORAGE_KEYS = {
  DRAFT_PREFIX: 'draft:',
  LEDGER_DRAFT_PREFIX: 'ledger-draft:',
  LAST_SYNC: 'last-sync',
} as const;
