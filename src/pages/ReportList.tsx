import { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { reportDraftStore, reportSnapshotStore } from '@/lib/idb';
import type { DraftRecord } from '@/lib/idb';
import {
  deleteReportFromSupabase,
  fetchReportSections,
  saveReportToSupabase,
} from '@/lib/reportSupabase';
import type { DailyReport } from '@/lib/types';
import type { ReportFormData } from '@/features/daily-report/types';
import {
  exportReportToPDF,
  shareReportPDF,
} from '@/features/daily-report/utils/exportReport';
import { formatDate } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { SyncBanner } from '@/components/SyncBanner';
import { FileText, Plus, LogOut, Trash2, Edit3, Download, Share2, Search, CheckSquare, Square, AlertCircle, X } from 'lucide-react';

interface LocalDraftRow {
  local_id: string;
  data: ReportFormData;
  updated_at?: string;
  hasUnsyncedChanges?: boolean;
}

type DeleteKind = 'supabase' | 'local';
interface PendingDelete {
  kind: DeleteKind;
  id: string;
}

export function ReportList() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [localDrafts, setLocalDrafts] = useState<LocalDraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<string[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [userSession, setUserSession] = useState<boolean | null>(null);
  const retrySyncRef = useRef<(() => Promise<void>) | null>(null);
  const navigate = useNavigate();

  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [shareTarget, setShareTarget] = useState<ReportFormData | null>(null);

  // Multi-select state
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [showBulkDeleteMenu, setShowBulkDeleteMenu] = useState(false);
  const bulkDeleteMenuRef = useRef<HTMLDivElement>(null);

  // Exit App dropdown state
  const [showExitMenu, setShowExitMenu] = useState(false);
  const exitMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (bulkDeleteMenuRef.current && !bulkDeleteMenuRef.current.contains(e.target as Node)) {
        setShowBulkDeleteMenu(false);
      }
      if (exitMenuRef.current && !exitMenuRef.current.contains(e.target as Node)) {
        setShowExitMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowBulkDeleteMenu(false);
        setShowExitMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const resolveUserId = async (): Promise<string | null> => {
      const testAuth =
        typeof window !== 'undefined' &&
        (new URLSearchParams(window.location.search).get('test-auth') === '1' ||
          sessionStorage.getItem('test-auth') === '1');
      if (testAuth) {
        setUserSession(true);
        // Generate a per-session random user id instead of collapsing all test
        // users into one fixed RLS principal. Keeps multi-user isolation in dev/CI.
        let sessionId = sessionStorage.getItem('test-user-id');
        if (!sessionId) {
          sessionId = crypto.randomUUID();
          sessionStorage.setItem('test-user-id', sessionId);
        }
        return sessionId;
      }
      try {
        const { data: authData } = await supabase.auth.getUser();
        const userId = authData?.user?.id ?? null;
        setUserSession(!!userId);
        return userId;
      } catch (err) {
        // Offline or auth service unreachable — treat as unauthenticated for read fallback
        console.warn('Auth unavailable (offline?), falling back to cached reports:', err);
        setUserSession(null);
        return null;
      }
    };

    const syncPendingDrafts = async (source: string) => {
      const userId = await resolveUserId();
      if (!userId) {
        setSyncError('Sign in to sync your drafts.');
        return;
      }
      setSyncError(null);
      try {
        const drafts = await reportDraftStore.getAll<ReportFormData>();
        const pendingDrafts = drafts.filter((d) => d.sync_status === 'pending');
        for (const draft of pendingDrafts) {
          try {
            await saveReportToSupabase(draft.data, userId);
            await reportDraftStore.delete(draft.local_id);
            const projectName = draft.data.project_name || 'Untitled Project';
            const reportNo = draft.data.report_no ? ` (#${draft.data.report_no})` : '';
            setNotifications((prev) => [
              ...prev,
              `Local draft for "${projectName}"${reportNo} was synced from ${source}.`,
            ]);
          } catch (err) {
            console.error(`Background sync on ${source} failed:`, err);
          }
        }
        fetchReportsAndCleanDrafts();
      } catch (e) {
        console.error('Error syncing pending drafts:', e);
        setSyncError('Sync failed — tap Retry sync to try again.');
      }
    };

    const fetchReportsAndCleanDrafts = async () => {
      const userId = await resolveUserId();

      // Try Supabase fetch only when we have an authenticated user
      let remoteReports: DailyReport[] = [];
      let supabaseError: any = null;

      if (userId) {
        try {
          let query = supabase
            .from('daily_reports')
            .select('*')
            .order('report_date', { ascending: false });
          query = query.eq('user_id', userId);
          const { data, error } = await query;
          supabaseError = error;
          if (!error) {
            remoteReports = (data as DailyReport[] | null) || [];
          }
        } catch (e) {
          supabaseError = e;
          console.error('Supabase fetch threw:', e);
        }
      }

      let reportsToShow: DailyReport[] = remoteReports;
      let showedCachedOffline = false;

      if (mounted) {
        if (supabaseError || !userId) {
          // Offline or unauthenticated: fall back to locally cached snapshots
          // IDB is per-origin so no user_id filter is needed — last signed-in user's
          // snapshots are already isolated by database.
          try {
            const snapshotRecords = await reportSnapshotStore.getAll<DailyReport>();
            const snapshots: DailyReport[] = snapshotRecords
              .map((s) => {
                // Safely unwrap { data, ...metadata } records, or use the record directly
                if (s && typeof s === 'object' && 'data' in s && s.data) {
                  return s.data as unknown as DailyReport;
                }
                return s as unknown as DailyReport;
              })
              .filter(Boolean);

            if (snapshots.length > 0) {
              reportsToShow = snapshots;
              showedCachedOffline = true;
            }
          } catch (snapshotErr) {
            console.error('Error reading report snapshots:', snapshotErr);
          }
        } else {
          setReports(remoteReports);
          reportsToShow = remoteReports;
          // Persist freshly synced reports to snapshot store for offline fallback
          // Upsert current reports AND prune stale snapshot entries no longer on server
          try {
            const serverIds = new Set(remoteReports.map((r) => r.id));
            const existingSnapshots = await reportSnapshotStore.getAll<DailyReport>();
            const snapshotIdsToDelete = existingSnapshots
              .map((s) => {
                if (s && typeof s === 'object' && 'local_id' in s && s.local_id) {
                  return s.local_id as string;
                }
                return null;
              })
              .filter((id): id is string => id !== null && !serverIds.has(id));

            for (const id of snapshotIdsToDelete) {
              await reportSnapshotStore.delete(id);
            }

            for (const r of remoteReports) {
              await reportSnapshotStore.put<DailyReport>({
                local_id: r.id,
                user_id: userId ?? null,
                data: r,
                sync_status: 'synced',
                last_synced_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              });
            }
          } catch (snapshotPutErr) {
            console.error('Error writing/pruning report snapshots:', snapshotPutErr);
          }
        }

        setReports(reportsToShow);

        // Surface a concise non-blocking offline notice when showing cached data without a session
        if (showedCachedOffline && !userSession) {
          setNotifications((prev) => [
            ...prev,
            'Showing cached reports offline — reconnect to sync.',
          ]);
        }

        const newNotifications: string[] = [];
        try {
          const drafts = await reportDraftStore.getAll<ReportFormData>();
          const validDrafts: LocalDraftRow[] = [];

          for (const d of drafts) {
            const draftData = d.data;
            const isBlank =
              !draftData.report_no?.trim() &&
              draftData.materials.length === 0 &&
              draftData.equipment.length === 0 &&
              draftData.stockpile.length === 0 &&
              draftData.work.length === 0 &&
              !draftData.remark?.trim();

            // Never delete offline pending drafts (they may have unsaved changes even if report_no is empty)
            if (isBlank && d.sync_status !== 'pending') {
              try {
                await reportDraftStore.delete(d.local_id);
              } catch {}
            }

            // Match local draft against remote synced reports
            const match = remoteReports.find(
              (r) =>
                (draftData.id && draftData.id === r.id) ||
                (draftData.report_no &&
                  r.report_no &&
                  draftData.report_no.trim().toLowerCase() === r.report_no.trim().toLowerCase()) ||
                (draftData.project_name?.trim().toLowerCase() === r.project_name.toLowerCase() &&
                  draftData.report_date === r.report_date)
            );

            if (match) {
              const draftTime = new Date(d.updated_at || 0).getTime();
              const remoteTime = new Date(match!.updated_at || 0).getTime();

              if (draftTime > remoteTime) {
                // Safety guard: Local draft has newer edits, keep it with unsaved changes indicator
                validDrafts.push({
                  local_id: d.local_id,
                  data: d.data,
                  updated_at: d.updated_at,
                  hasUnsyncedChanges: true,
                });
              } else {
                // Synced matching draft -> Explicitly delete from IndexedDB
                try {
                  await reportDraftStore.delete(d.local_id);
                  const projectName = draftData.project_name || 'Untitled Project';
                  const reportNo = draftData.report_no ? ` (#${draftData.report_no})` : '';
                  newNotifications.push(
                    `Local draft for "${projectName}"${reportNo} was deleted because it is synced.`
                  );
                } catch (delErr) {
                  console.error('Failed to delete synced draft:', delErr);
                }
              }
            } else {
              // Not synced yet (offline or new draft without remote counterpart)
              validDrafts.push({
                local_id: d.local_id,
                data: d.data,
                updated_at: d.updated_at,
                hasUnsyncedChanges: d.sync_status === 'pending',
              });
            }
          }

          setLocalDrafts(validDrafts);
          if (newNotifications.length > 0) {
            setNotifications((prev) => [...prev, ...newNotifications]);
          }
        } catch (idbErr) {
          console.error('Error reading local drafts:', idbErr);
        }

        setLoading(false);
      }
    };

    fetchReportsAndCleanDrafts();

    retrySyncRef.current = () => syncPendingDrafts('manual-retry');

    const handleOnlineEvent = async () => {
      syncPendingDrafts('reconnection');
    };
    window.addEventListener('online', handleOnlineEvent);
    document.addEventListener('visibilitychange', () => {
      syncPendingDrafts('visibility');
    });
    window.addEventListener('focus', () => {
      syncPendingDrafts('focus');
    });

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnlineEvent);
    };
  }, []);

  const dismissNotification = (index: number) => {
    setNotifications((prev) => prev.filter((_, i) => i !== index));
  };

  const handleEditReport = (report: DailyReport | LocalDraftRow) => {
    if ('id' in report) {
      navigate(`/report/${report.id}`);
    } else {
      navigate('/report');
    }
  };

  const handleRetrySyncList = async () => {
    await retrySyncRef.current?.();
  };

  const handleDeleteReport = (kind: DeleteKind, id: string) => {
    setPendingDelete({ kind, id });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      if (target.kind === 'supabase') {
        await deleteReportFromSupabase(target.id);
        setReports((r) => r.filter((x) => x.id !== target.id));
      } else {
        await reportDraftStore.delete(target.id);
        setLocalDrafts((d) => d.filter((x) => x.local_id !== target.id));
      }
      setSelectedItems((prev) => {
        const next = new Set(prev);
        next.delete(`${target.kind}:${target.id}`);
        return next;
      });
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Failed to delete report.');
    }
  };

  const filteredReports = reports.filter((r) =>
    r.project_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.report_no.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.location.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredDrafts = localDrafts.filter((d) =>
    (d.data.project_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (d.data.report_no || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const allItemKeys = [
    ...filteredReports.map((r) => `supabase:${r.id}`),
    ...filteredDrafts.map((d) => `local:${d.local_id}`),
  ];

  const isAllSelected = allItemKeys.length > 0 && allItemKeys.every((k) => selectedItems.has(k));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(allItemKeys));
    }
  };

  const handleToggleItem = (key: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    setShowBulkDeleteMenu(false);
    const itemsToDelete = Array.from(selectedItems);
    if (itemsToDelete.length === 0) return;

    let failedCount = 0;
    const successfullyDeleted = new Set<string>();

    for (const itemKey of itemsToDelete) {
      const [kind, id] = itemKey.split(':') as [DeleteKind, string];
      try {
        if (kind === 'supabase') {
          await deleteReportFromSupabase(id);
          setReports((r) => r.filter((x) => x.id !== id));
        } else {
          await reportDraftStore.delete(id);
          setLocalDrafts((d) => d.filter((x) => x.local_id !== id));
        }
        successfullyDeleted.add(itemKey);
      } catch (err) {
        console.error(`Failed to delete ${itemKey}:`, err);
        failedCount++;
      }
    }

    setSelectedItems((prev) => {
      const next = new Set(prev);
      for (const k of successfullyDeleted) {
        next.delete(k);
      }
      return next;
    });

    if (failedCount > 0) {
      alert(`Bulk delete completed with ${failedCount} failure(s). Successfully deleted items were removed.`);
    }
  };

  const handleExitApp = () => {
    try {
      window.close();
      setTimeout(() => {
        window.location.href = 'about:blank';
      }, 200);
    } catch {
      window.location.href = 'about:blank';
    }
  };

  const loadSavedReportData = async (
    report: DailyReport,
    fn: (data: ReportFormData) => void | Promise<void>
  ) => {
    // 1. Try Supabase first (online path — full header + sections)
    try {
      const { data: reportRow, error } = await supabase
        .from('daily_reports')
        .select('*')
        .eq('id', report.id)
        .single();
      if (!error && reportRow) {
        const row = reportRow as DailyReport;
        const sections = await fetchReportSections(report.id);
        const data: ReportFormData = {
          id: row.id,
          project_name: row.project_name,
          location: row.location,
          report_no: row.report_no,
          report_date: row.report_date,
          weather: row.weather,
          remark: row.remark ?? '',
          materials: sections.materials,
          equipment: sections.equipment,
          stockpile: sections.stockpile,
          work: sections.work,
          contractor_submitted_by: row.contractor_submitted_by,
          contractor_submitted_at: row.contractor_submitted_at,
          engineer_received_by: row.engineer_received_by,
          engineer_received_at: row.engineer_received_at,
        };
        await fn(data);
        return;
      }
    } catch {
      // fall through to offline snapshot fallback below
    }

    // 2. Fall back to local snapshot store (works offline — header only)
    try {
      const snapshots = await reportSnapshotStore.getAll<DailyReport>();
      const record = snapshots.find((s) => {
        const rec = s as DraftRecord<DailyReport>;
        const localId = rec.local_id ?? rec.data?.id;
        return localId === report.id;
      });
      if (record) {
        const row = record.data;
        const data: ReportFormData = {
          id: row.id,
          project_name: row.project_name,
          location: row.location,
          report_no: row.report_no,
          report_date: row.report_date,
          weather: row.weather,
          remark: row.remark ?? '',
          materials: [],
          equipment: [],
          stockpile: [],
          work: [],
          contractor_submitted_by: row.contractor_submitted_by,
          contractor_submitted_at: row.contractor_submitted_at,
          engineer_received_by: row.engineer_received_by,
          engineer_received_at: row.engineer_received_at,
        };
        await fn(data);
        return;
      }
    } catch {
      // fall through to error message below
    }

    alert('This report isnt cached for offline access — reconnect to download it.');
  };

  const deleteDialog = pendingDelete ? (
    <div className="fixed inset-0 z-100 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={() => setPendingDelete(null)}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-101 bg-white rounded-2xl p-6 shadow-xl border border-slate-200 w-full max-w-sm"
      >
        <h2 className="text-lg font-bold text-slate-900 mb-2">Delete Report</h2>
        <p className="text-sm text-slate-600 mb-6">
          Are you sure you want to delete this report? This action cannot be undone.
        </p>
        <div className="flex gap-3">
          <button
            onClick={handleConfirmDelete}
            className="flex-1 py-2.5 text-sm font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors shadow-sm"
          >
            Yes, Delete
          </button>
          <button
            onClick={() => setPendingDelete(null)}
            className="flex-1 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  ) : null;

  const shareDialog = shareTarget ? (
    <div className="fixed inset-0 z-100 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={() => setShareTarget(null)}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-101 bg-white rounded-2xl p-6 shadow-xl border border-slate-200 w-full max-w-sm"
      >
        <h2 className="text-lg font-bold text-slate-900 mb-2">Share Report</h2>
        <p className="text-sm text-slate-600 mb-6">Share report document as PDF package?</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            onClick={() => {
              setShareTarget(null);
              shareReportPDF(shareTarget);
            }}
            className="flex-1 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors shadow-sm flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" /> Share PDF
          </button>
          <button
            onClick={() => setShareTarget(null)}
            className="flex-1 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8">
      <SyncBanner
        isOffline={typeof navigator !== 'undefined' && !navigator.onLine}
        isSyncing={false}
        syncError={syncError}
        onRetrySync={handleRetrySyncList}
        missingSession={!userSession}
      />
      {deleteDialog}
      {shareDialog}
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Notifications Toast / Banner Stack */}
        {notifications.length > 0 && (
          <div className="space-y-2">
            {notifications.map((note, idx) => (
              <motion.div
                key={`notification-${idx}`}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl shadow-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                  <p className="text-sm font-medium text-emerald-900">{note}</p>
                </div>
                <button
                  onClick={() => dismissNotification(idx)}
                  className="p-1 text-emerald-700 hover:text-emerald-900 transition-colors rounded-lg"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-2">
              Cedars Workspace
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Saved Site Reports</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Manage, export, and review submitted daily site logs and offline drafts.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/report?new=1"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl transition-all shadow-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> New Report
            </Link>

            <div className="relative" ref={exitMenuRef}>
              <button
                onClick={() => setShowExitMenu((prev) => !prev)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-all flex items-center gap-2"
              >
                <LogOut className="w-4 h-4 text-slate-500" /> Exit App
              </button>
              {showExitMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute right-0 mt-2 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50"
                >
                  <p className="text-sm font-semibold text-slate-900 mb-3">
                    Are you sure you want to exit the application?
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setShowExitMenu(false);
                        handleExitApp();
                      }}
                      className="flex-1 py-2 text-xs font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors"
                    >
                      Yes, Exit
                    </button>
                    <button
                      onClick={() => setShowExitMenu(false)}
                      className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by project, report no, location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all"
            />
          </div>

          {!loading && allItemKeys.length > 0 && (
            <div className="flex items-center justify-between w-full sm:w-auto gap-4">
              <button
                onClick={handleToggleSelectAll}
                className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors"
              >
                {isAllSelected ? (
                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                {selectedItems.size > 0 ? `${selectedItems.size} selected` : 'Select All'}
              </button>

              {selectedItems.size > 0 && (
                <div className="relative" ref={bulkDeleteMenuRef}>
                  <button
                    onClick={() => setShowBulkDeleteMenu((prev) => !prev)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedItems.size})
                  </button>
                  {showBulkDeleteMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="absolute right-0 mt-2 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50"
                    >
                      <p className="text-xs font-semibold text-slate-900 mb-3">
                        Delete {selectedItems.size} selected report(s)? Cannot be undone.
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={handleBulkDelete}
                          className="flex-1 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setShowBulkDeleteMenu(false)}
                          className="flex-1 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </motion.div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Report Cards Grid */}
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500 font-medium">Loading reports...</div>
        ) : filteredReports.length === 0 && filteredDrafts.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">No reports found</h3>
            <p className="text-sm text-slate-500 mt-1">
              {searchQuery ? 'Try adjusting your search query.' : 'Create your first daily site report to get started.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            <AnimatePresence>
              {filteredReports.map((report) => {
                const itemKey = `supabase:${report.id}`;
                const isSelected = selectedItems.has(itemKey);
                return (
                  <motion.div
                    key={report.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className={`p-4 bg-white border rounded-2xl transition-all shadow-sm hover:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected ? 'border-emerald-500 bg-emerald-50/20 ring-1 ring-emerald-500/20' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <button
                        onClick={() => handleToggleItem(itemKey)}
                        className="text-slate-400 hover:text-emerald-600 transition-colors"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </button>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-bold text-slate-900 text-base">{report.project_name}</h2>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-mono font-semibold">
                            #{report.report_no}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Location: {report.location || '—'} · Date: {formatDate(report.report_date)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleEditReport(report);
                        }}
                        aria-label="Edit report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Edit3 className="w-4 h-4" /> Edit
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleDeleteReport('supabase', report.id);
                        }}
                        aria-label="Delete report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-rose-50 hover:text-rose-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Trash2 className="w-4 h-4" /> Delete
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          void loadSavedReportData(report, (d) => exportReportToPDF(d));
                        }}
                        aria-label="Export PDF"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-blue-50 hover:text-blue-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Download className="w-4 h-4" /> PDF
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          setShareTarget(null);
                          void loadSavedReportData(report, (d) => setShareTarget(d));
                        }}
                        aria-label="Share report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Share2 className="w-4 h-4" /> Share
                      </button>
                    </div>
                  </motion.div>
                );
              })}

              {filteredDrafts.map((draft) => {
                const itemKey = `local:${draft.local_id}`;
                const isSelected = selectedItems.has(itemKey);
                return (
                  <motion.div
                    key={draft.local_id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className={`p-4 bg-white border rounded-2xl transition-all shadow-sm hover:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected ? 'border-emerald-500 bg-emerald-50/20 ring-1 ring-emerald-500/20' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <button
                        onClick={() => handleToggleItem(itemKey)}
                        className="text-slate-400 hover:text-emerald-600 transition-colors"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </button>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-bold text-slate-900 text-base">
                            {draft.data.project_name || 'Untitled Report'}
                          </h2>
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-xs font-mono font-semibold border border-amber-200">
                            Local draft
                          </span>
                          {draft.hasUnsyncedChanges && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Unsynced changes
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Report No: {draft.data.report_no || '—'} · Local draft storage
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleEditReport(draft);
                        }}
                        aria-label="Edit report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Edit3 className="w-4 h-4" /> Edit
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleDeleteReport('local', draft.local_id);
                        }}
                        aria-label="Delete report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-rose-50 hover:text-rose-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Trash2 className="w-4 h-4" /> Delete
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          exportReportToPDF(draft.data);
                        }}
                        aria-label="Export PDF"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-blue-50 hover:text-blue-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Download className="w-4 h-4" /> PDF
                      </button>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          setShareTarget(draft.data);
                        }}
                        aria-label="Share report"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all border border-slate-200/60 flex items-center gap-1 text-xs font-semibold"
                      >
                        <Share2 className="w-4 h-4" /> Share
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

export default ReportList;
