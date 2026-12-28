// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React and useEffect/useState for monitoring online/offline and sync status.
// WifiOff / RefreshCw icons from lucide-react.
import React from 'react';
import { WifiOff, RefreshCw, AlertCircle, Info } from 'lucide-react';

// -------------------------------------------------------------------
// Component: SyncBanner
// -------------------------------------------------------------------
// A global top-level banner that reports connection and sync status.
// Offline: sticky warning bar. Sync in progress: subtle top bar with spinner.
// Provides a manual "Retry sync" action when a previous sync failed or was skipped.
interface SyncBannerProps {
  isOffline?: boolean;
  isSyncing?: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  missingSession?: boolean;
}

export const SyncBanner: React.FC<SyncBannerProps> = ({
  isOffline = false,
  isSyncing = false,
  syncError = null,
  onRetrySync,
  missingSession = false,
}) => {
  // Offline takes priority over everything else.
  if (isOffline) {
    return (
      <div className="bg-amber-900 text-white py-2 px-4 flex items-center justify-center gap-2 text-sm sticky top-0 z-50">
        <WifiOff className="w-4 h-4 text-amber-300" />
        <span>Working Offline — Drafts will sync when reconnected</span>
      </div>
    );
  }

  // Sync in progress (online, syncing).
  if (isSyncing) {
    return (
      <div className="bg-emerald-900 text-white py-2 px-4 flex items-center justify-center gap-2 text-sm sticky top-0 z-50 animate-pulse">
        <RefreshCw className="w-4 h-4 text-emerald-300 animate-spin" />
        <span>Syncing drafts…</span>
      </div>
    );
  }

  // Sync error — offer a manual retry.
  if (syncError && onRetrySync) {
    return (
      <div className="bg-rose-900 text-white py-2 px-4 flex items-center justify-between gap-2 text-sm sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-300" />
          <span>Sync failed — {syncError}</span>
        </div>
        <button
          onClick={onRetrySync}
          className="px-3 py-1 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-600 rounded-lg transition-colors"
        >
          Retry sync
        </button>
      </div>
    );
  }

  // Missing/unconfirmed session — non-vendor guidance, no silent no-op.
  if (missingSession && onRetrySync) {
    return (
      <div className="bg-slate-900 text-white py-2 px-4 flex items-center justify-between gap-2 text-sm sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-400" />
          <span>Sign in to sync your drafts</span>
        </div>
        <button
          onClick={onRetrySync}
          className="px-3 py-1 text-xs font-semibold text-white bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
        >
          Retry sync
        </button>
      </div>
    );
  }

  return null;
};
