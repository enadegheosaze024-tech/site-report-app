// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React state / callbacks for the draft lifecycle.
// ReportFormData is the editable report shape from the daily-report types.
// SyncStatus and reportDraftStore come from src/lib/idb (IndexedDB layer).
// supabase is the typed client; saveReportToSupabase writes to Supabase.
// emptyReport builds a zero-safe fresh report.
// STORAGE_KEYS.DRAFT_PREFIX scopes local draft ids.
import { useState, useCallback, useRef } from 'react';
import type { ReportFormData } from '@/features/daily-report/types';
import type { SyncStatus } from '@/lib/idb';
import { reportDraftStore } from '@/lib/idb';
import { supabase } from '@/lib/supabase';
import { saveReportToSupabase } from '@/lib/reportSupabase';
import { emptyReport } from '@/features/daily-report/types';
import { STORAGE_KEYS } from '@/features/daily-report/constants';

const DRAFT_ID_PREFIX = STORAGE_KEYS.DRAFT_PREFIX.replace(':', '-');

function resolveTestUserId(): string | null {
  const isDev = import.meta.env.DEV;
  const testAuth =
    isDev &&
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('test-auth') === '1' ||
      sessionStorage.getItem('test-auth') === '1');
  if (!testAuth) return null;
  // Generate a per-session random user id instead of collapsing all test
  // users into one fixed RLS principal. Keeps multi-user isolation in dev/CI.
  let sessionId = sessionStorage.getItem('test-user-id');
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    sessionStorage.setItem('test-user-id', sessionId);
  }
  return sessionId;
}

function resolveSupabaseUserId(): Promise<string | null> {
  return supabase.auth.getUser().then(({ data: authData, error: authError }) => {
    if (authError || !authData?.user) return null;
    return authData.user.id;
  });
}

// -------------------------------------------------------------------
// Hook: useDailyReport
// -------------------------------------------------------------------
// Manages the daily report draft lifecycle: load, save, sync, and
// offline-first persistence. Wraps Supabase (reportSupabase.ts) and
// IndexedDB (reportDraftStore). Provides a test-auth bypass for
// development/CI using test-user-0000-0000-0000-000000000001.
// Returns { data, setData, localId, syncStatus, loading, error, save, forceSync, newReport }.
export function useDailyReport(opts?: {
  localId?: string | null;
  initialData?: ReportFormData | null;
}) {
  // -------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------
  // data        : current report draft being edited/viewed
  // localId     : client-generated local id for IndexedDB persistence
  // syncStatus  : 'synced' | 'pending' | 'conflict'
  // loading     : true while a save/forceSync is in flight
  // error       : last save/sync error message (null when none)
  const [data, setData] = useState<ReportFormData | null>(opts?.initialData ?? null);
  const [localId, setLocalId] = useState<string | null>(opts?.localId ?? null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveRun = useRef(0);

  // -------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------
  // resolveUserId returns the Supabase user id to write under. In DEV
  // with ?test-auth=1 in the URL (or test-auth in sessionStorage) it
  // returns the fixed test user id so the hook works without a real
  // auth session. Otherwise it reads the live session via getUser.
  const resolveUserId = useCallback(async (): Promise<string | null> => {
    const testUserId = resolveTestUserId();
    if (testUserId) return testUserId;
    return resolveSupabaseUserId();
  }, []);

  // isBlank reports whether a report carries no meaningful content.
  // Blank reports are not persisted; they are treated as synced.
  const isBlank = useCallback((d: ReportFormData) => {
    return (
      !d.report_no?.trim() &&
      d.materials.length === 0 &&
      d.equipment.length === 0 &&
      d.stockpile.length === 0 &&
      d.work.length === 0 &&
      !d.remark?.trim()
    );
  }, []);

  // -------------------------------------------------------------------
  // save
  // -------------------------------------------------------------------
  // Persist the current draft: to Supabase when a user is available
  // (online + authenticated, or test-auth), otherwise to IndexedDB as a
  // pending draft that syncs on reconnect. Blank reports are skipped.
  const save = useCallback(async () => {
    if (!data || !localId) return;
    if (isBlank(data)) {
      try {
        await reportDraftStore.delete(localId);
      } catch {
        // Delete failure is non-critical; blank report treated as synced.
      }
      setSyncStatus('synced');
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const run = ++saveRun.current;
    setSyncStatus('pending');

    try {
      const userId = await resolveUserId();
      if (!userId) {
        // No session: persist locally as pending, sync on reconnect.
        await reportDraftStore.put<ReportFormData>({
          local_id: localId,
          user_id: null,
          data,
          sync_status: 'pending',
          last_synced_at: null,
          updated_at: new Date().toISOString(),
        });
        if (run === saveRun.current) {
          setSyncStatus('pending');
          setError(null);
        }
        return;
      }

      await saveReportToSupabase(data, userId);
      await reportDraftStore.delete(localId);
      if (run === saveRun.current) {
        setSyncStatus('synced');
        setError(null);
      }
    } catch (err) {
      try {
        await reportDraftStore.put<ReportFormData>({
          local_id: localId,
          user_id: null,
          data,
          sync_status: 'pending',
          last_synced_at: null,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // IndexedDB fallback also failed; keep the error surfaced.
      }
      if (run === saveRun.current) {
        setSyncStatus('conflict');
        setError(err instanceof Error ? err.message : 'Save failed');
      }
    } finally {
      if (run === saveRun.current) setLoading(false);
    }
  }, [data, localId, resolveUserId, isBlank]);

  // -------------------------------------------------------------------
  // forceSync
  // -------------------------------------------------------------------
  // Push a pending draft to Supabase now. Used by the manual retry path.
  const forceSync = useCallback(async () => {
    if (!data || !localId) return;
    setLoading(true);
    setError(null);
    setSyncStatus('pending');
    const run = ++saveRun.current;
    try {
      const userId = await resolveUserId();
      if (!userId) {
        setSyncStatus('conflict');
        setError('Sign in to sync your reports.');
        setLoading(false);
        return;
      }
      await saveReportToSupabase(data, userId);
      await reportDraftStore.delete(localId);
      if (run === saveRun.current) {
        setSyncStatus('synced');
        setError(null);
      }
    } catch (err) {
      if (run === saveRun.current) {
        setSyncStatus('conflict');
        setError(err instanceof Error ? err.message : 'Sync failed');
      }
    } finally {
      if (run === saveRun.current) setLoading(false);
    }
  }, [data, localId, resolveUserId]);

  // -------------------------------------------------------------------
  // newReport
  // -------------------------------------------------------------------
  // Start a fresh empty report with a new local id and cleared error.
  const newReport = useCallback((todayISO?: string) => {
    const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
    setLocalId(id);
    setData(emptyReport(todayISO ?? new Date().toISOString().slice(0, 10)));
    setSyncStatus('synced');
    setError(null);
  }, []);

  return {
    data,
    setData,
    localId,
    syncStatus,
    loading,
    error,
    save,
    forceSync,
    newReport,
  };
}
