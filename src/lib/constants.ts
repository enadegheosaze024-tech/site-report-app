export const WEATHER_OPTIONS: { value: 'SUNNY' | 'CLOUDY' | 'WINDY' | 'RAIN'; label: string }[] = [
  { value: 'SUNNY', label: 'Sunny' },
  { value: 'CLOUDY', label: 'Cloudy' },
  { value: 'WINDY', label: 'Windy' },
  { value: 'RAIN', label: 'Rain' },
];

export const STORAGE_KEYS = {
  DRAFT_PREFIX: 'draft:',
  LEDGER_DRAFT_PREFIX: 'ledger-draft:',
  LAST_SYNC: 'last-sync',
} as const;
