// -------------------------------------------------------------------
// Constants
// -------------------------------------------------------------------
// Storage keys scoped to the daily-report feature. DRAFT_PREFIX scopes
// locally persisted report drafts in IndexedDB so they never collide
// with private cash-ledger drafts.
// -------------------------------------------------------------------
export const STORAGE_KEYS = {
  DRAFT_PREFIX: 'draft:',
} as const;
