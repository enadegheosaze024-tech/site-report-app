// -------------------------------------------------------------------
// Constants
// -------------------------------------------------------------------
// Central constants used across the app, defined once here so they stay
// consistent between the UI, validation, and sync logic.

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
