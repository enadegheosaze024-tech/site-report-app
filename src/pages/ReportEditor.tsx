// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useEffect, useRef, useState, useMemo, type Dispatch, type SetStateAction } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useOfflineDraft } from '@/hooks/useOfflineDraft';
import { useReportEditor } from '@/hooks/useReportEditor';
import { useReportActions } from '@/hooks/useReportActions';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { reportDraftStore, type SyncStatus } from '@/lib/idb';
import { supabase } from '@/lib/supabase';
import { saveReportToSupabase } from '@/lib/reportSupabase';
import { emptyReport, type ReportFormData } from '@/features/daily-report/types';
import { STORAGE_KEYS } from '@/features/daily-report/constants';
import type {
  MaterialDelivery,
  EquipmentEntry,
  StockpileEntry,
  WorkEntry,
  DailyReport,
  Weather,
} from '@/lib/types';
import { ReportHeader } from '@/features/daily-report/components/ReportHeader';
import { MaterialDeliveriesTable } from '@/features/daily-report/components/MaterialDeliveriesTable';
import { EquipmentTable } from '@/features/daily-report/components/EquipmentTable';
import { StockpileTable } from '@/features/daily-report/components/StockpileTable';
import { WorkTable } from '@/features/daily-report/components/WorkTable';
import { SignOff } from '@/features/daily-report/components/SignOff';
import { SyncBanner } from '@/components/SyncBanner';
import {
  distinctMaterialsCount,
  totalEquipmentCount,
  totalHTS,
  distinctStockpileCount,
  distinctWorkItemCount,
} from '@/features/daily-report/utils';
import { formatDate } from '@/lib/utils';
import { motion } from 'framer-motion';

// -------------------------------------------------------------------
// Component: ReportEditor
// -------------------------------------------------------------------
export function ReportEditor() {
  const navigate = useNavigate();
  const { signOut, loading: authLoading, user: authUser } = useAuth();
  const [data, setData] = useState<ReportFormData | null>(null);
  const [localId, setLocalId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const saveMenuRef = useRef<HTMLDivElement>(null);
  const [showExitMenu, setShowExitMenu] = useState(false);
  const exitMenuRef = useRef<HTMLDivElement>(null);
  const saveRun = useRef(0);
  const [isDirty, setIsDirty] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const checkIsBlank = (d: ReportFormData | null) => {
    if (!d) return true;
    const domReportNo = typeof document !== 'undefined' ? (document.querySelector('input[name="report_no"]') as HTMLInputElement)?.value : '';
    const currentReportNo = (domReportNo !== undefined && domReportNo !== '' ? domReportNo : d.report_no);
    return (
      !currentReportNo?.trim() &&
      d.materials.length === 0 &&
      d.equipment.length === 0 &&
      d.stockpile.length === 0 &&
      d.work.length === 0 &&
      !d.remark?.trim()
    );
  };

  const handleSetData: Dispatch<SetStateAction<ReportFormData | null>> = (value) => {
    setData(value);
    if (!loading) {
      setIsDirty(true);
    }
  };

  const handleNavClick = (e: React.MouseEvent, actionCallback: () => void) => {
    const blank = checkIsBlank(data);
    const hasUnsaved = isDirty && !blank;

    if (hasUnsaved) {
      e.preventDefault();
      pendingActionRef.current = actionCallback;
      setShowSaveMenu(true);
      setShowExitMenu(false);
    } else {
      actionCallback();
    }
  };

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (saveMenuRef.current && !saveMenuRef.current.contains(e.target as Node)) {
        setShowSaveMenu(false);
      }
      if (exitMenuRef.current && !exitMenuRef.current.contains(e.target as Node)) {
        setShowExitMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSaveMenu(false);
        setShowExitMenu(false);
      }
    };
    if (showSaveMenu || showExitMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSaveMenu, showExitMenu]);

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

  const handleDiscardChanges = () => {
    const today = new Date().toISOString().slice(0, 10);
    const newLocalId = `${DRAFT_ID_PREFIX}${Date.now()}`;
    setLocalId(newLocalId);
    setData(emptyReport(today));
    setSyncStatus('synced');
    setIsDirty(false);
    if (pendingActionRef.current) {
      const cb = pendingActionRef.current;
      pendingActionRef.current = null;
      cb();
    }
  };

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

async function resolveSupabaseUserId(): Promise<string | null> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) return null;
  return authData.user.id;
}

  const { save } = useOfflineDraft<ReportFormData>('site-report', 'report-drafts');

  const { id: reportIdParam } = useParams();

  const {
    exportToPDF,
    forceSync,
    newReport,
  } = useReportActions({
    data,
    localId,
    save,
    setSyncStatus,
    setLocalId,
    setData,
  });

  const shortcuts = useMemo(() => ({
    s: () => handleSaveReport(),
    p: () => data && exportToPDF(),
    n: () => newReport(),
  }), [data, exportToPDF, newReport]);

  useKeyboardShortcuts(shortcuts);

  const {
    onHeaderChange,
    onAddMaterial,
    onRemoveMaterial,
    onMaterialsChange,
    onAddEquipment,
    onRemoveEquipment,
    onEquipmentChange,
    onAddStockpile,
    onRemoveStockpile,
    onStockpileChange,
    onAddWork,
    onRemoveWork,
    onWorkChange,
    onSignOffChange,
  } = useReportEditor(handleSetData, {
    onForceSync: forceSync,
    onExportPrint: () => exportToPDF(),
    onNewReport: newReport,
  });

  useEffect(() => {
    let mounted = true;
    const loadDraft = async () => {
      if (reportIdParam) {
        const isDev = import.meta.env.DEV;
        const testAuth = isDev && typeof window !== 'undefined' && (
          new URLSearchParams(window.location.search).get('test-auth') === '1' ||
          sessionStorage.getItem('test-auth') === '1'
        );

        const loadSaved = async () => {
          const { data: report, error: reportError } = await supabase
            .from('daily_reports')
            .select('*')
            .eq('id', reportIdParam)
            .single();

          const savedReport = report as DailyReport | null;

          if (reportError || !savedReport) {
            console.error('Failed to load saved report:', reportError);
            setLoading(false);
            return;
          }

          const [materials, equipment, stockpile, work] = await Promise.all([
            supabase.from('material_deliveries').select('*').eq('report_id', reportIdParam),
            supabase.from('equipment_entries').select('*').eq('report_id', reportIdParam),
            supabase.from('stockpile_entries').select('*').eq('report_id', reportIdParam),
            supabase.from('work_entries').select('*').eq('report_id', reportIdParam),
          ]);

          const sectionData = <T extends { local_id?: unknown; sync_status?: unknown }>(
            res: { data: T[] | null; error: unknown },
          ) =>
            (res.data || []).map((row: T) => ({
              ...row,
              local_id: undefined,
              sync_status: undefined,
            }));

          const savedData: ReportFormData = {
            id: savedReport.id,
            project_name: savedReport.project_name,
            location: savedReport.location,
            report_no: savedReport.report_no,
            report_date: savedReport.report_date,
            weather: savedReport.weather as Weather,
            remark: savedReport.remark ?? '',
            materials: sectionData(materials) as MaterialDelivery[],
            equipment: sectionData(equipment) as EquipmentEntry[],
            stockpile: sectionData(stockpile) as StockpileEntry[],
            work: sectionData(work) as WorkEntry[],
            contractor_submitted_by: savedReport.contractor_submitted_by,
            contractor_submitted_at: savedReport.contractor_submitted_at,
            engineer_received_by: savedReport.engineer_received_by,
            engineer_received_at: savedReport.engineer_received_at,
          };

          if (mounted) {
            const localId = `${STORAGE_KEYS.DRAFT_PREFIX.replace(':', '-')}${reportIdParam}`;
            setLocalId(localId);
            setData(savedData);
            setIsDirty(false);
            setLoading(false);
          }
        };

        if (testAuth) {
          await loadSaved();
          return;
        }

        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData?.user) {
          setLoading(false);
          return;
        }
        await loadSaved();
        return;
      }

      const searchParams = new URLSearchParams(window.location.search);
      const isNew = searchParams.get('new') === '1';

      if (isNew) {
        const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
        if (mounted) {
          setLocalId(id);
          setData(emptyReport(new Date().toISOString().slice(0, 10)));
          setIsDirty(false);
          setLoading(false);
        }
        return;
      }

      const drafts = await reportDraftStore.getAll<ReportFormData>();
      if (mounted) {
        if (drafts.length > 0) {
          const latest = drafts.sort(
            (a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)
          )[0];
          if (latest === undefined) {
            setLoading(false);
            return;
          }
          setLocalId(latest.local_id);
          setData(latest.data);
          setIsDirty(false);
        } else {
          const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
          setLocalId(id);
          setData(emptyReport(new Date().toISOString().slice(0, 10)));
          setIsDirty(false);
        }
        setLoading(false);
      }
    };
    loadDraft();
    return () => {
      mounted = false;
    };
  }, [reportIdParam, DRAFT_ID_PREFIX]);

  useEffect(() => {
    if (data === null || localId === null || loading) return;
    const run = ++saveRun.current;
    let mounted = true;
    const persist = async () => {
      const isBlank =
        !data.report_no?.trim() &&
        data.materials.length === 0 &&
        data.equipment.length === 0 &&
        data.stockpile.length === 0 &&
        data.work.length === 0 &&
        !data.remark?.trim();

      if (isBlank) {
        try {
          await reportDraftStore.delete(localId);
        } catch {
          // Delete failure is non-critical; treat as synced since the
          // report is blank and will be re-saved as needed.
        }
        if (mounted && run === saveRun.current) setSyncStatus('synced');
        return;
      }

      setSyncStatus('pending');
      try {
        await save(localId, data);
        if (mounted && run === saveRun.current) setSyncStatus('synced');
      } catch {
        if (mounted && run === saveRun.current) setSyncStatus('conflict');
      }
    };
    persist();
    return () => {
      mounted = false;
    };
  }, [data, localId, save, loading]);

  if (loading || data === null) {
    return null;
  }

  const handleSignOut = async () => {
    await signOut();
  };

  const handleSaveReport = async () => {
    if (!data) return;
    const domReportNo = typeof document !== 'undefined' ? (document.querySelector('input[name="report_no"]') as HTMLInputElement)?.value : '';
    const currentReportNo = (domReportNo !== undefined && domReportNo !== '' ? domReportNo : data.report_no);
    const reportDataToSave = domReportNo ? { ...data, report_no: domReportNo } : data;

    const isBlank =
      !currentReportNo?.trim() &&
      data.materials.length === 0 &&
      data.equipment.length === 0 &&
      data.stockpile.length === 0 &&
      data.work.length === 0 &&
      !data.remark?.trim();

    if (isBlank) {
      alert('Cannot save a blank report');
      setShowSaveMenu(false);
      return;
    }
    setSyncStatus('pending');
    try {
      const isDev = import.meta.env.DEV;
      const testAuth = isDev && typeof window !== 'undefined' && (
        new URLSearchParams(window.location.search).get('test-auth') === '1' ||
        sessionStorage.getItem('test-auth') === '1'
      );

      let userId: string | null = null;
      let savedReport: DailyReport | null = null;

      if (testAuth) {
        userId = resolveTestUserId();
      } else {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData?.user) {
          const uId = await resolveSupabaseUserId();
          if (!uId) {
            try {
              await reportDraftStore.put<ReportFormData>({
                local_id: localId || `${DRAFT_ID_PREFIX}${Date.now()}`,
                user_id: null,
                data: reportDataToSave,
                sync_status: 'pending',
                last_synced_at: null,
                updated_at: new Date().toISOString(),
              });
            } catch (putErr) {
              console.error('Offline IndexedDB put failed:', putErr);
              setSyncStatus('conflict');
              alert('Offline save failed — your changes were not saved. Please try again.');
              return;
            }
            setSyncStatus('pending');
            alert('Not signed in — report saved offline. Sign in to sync your reports.');
            return;
          }
          userId = uId;
        } else {
          userId = authData.user.id;
        }
      }

      const report = await saveReportToSupabase(reportDataToSave, userId!);
      savedReport = report as DailyReport;
      const reportId = savedReport.id as string;

      // Clean up matching local drafts from IndexedDB since it's now synced
      try {
        const allDrafts = await reportDraftStore.getAll<ReportFormData>();
        for (const d of allDrafts) {
          const isMatch =
            (d.data.id && d.data.id === reportId) ||
            (d.data.report_no && savedReport.report_no && d.data.report_no.trim().toLowerCase() === savedReport.report_no.trim().toLowerCase()) ||
            (d.data.project_name?.trim().toLowerCase() === savedReport.project_name.toLowerCase() && d.data.report_date === savedReport.report_date);
          if (isMatch && d.local_id !== localId) {
            await reportDraftStore.delete(d.local_id);
          }
        }
      } catch (cleanupErr) {
        console.error('Failed to cleanup synced draft during save:', cleanupErr);
      }

      await reportDraftStore.delete(localId || '');

      setSyncStatus('synced');
      const today = new Date().toISOString().slice(0, 10);
      const newLocalId = `${DRAFT_ID_PREFIX}${Date.now()}`;
      setLocalId(newLocalId);
      setData(emptyReport(today));
      setSyncStatus('synced');

      if (pendingActionRef.current) {
        const cb = pendingActionRef.current;
        pendingActionRef.current = null;
        cb();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Save report failed:', err);
      try {
        await reportDraftStore.put<ReportFormData>({
          local_id: localId || `${DRAFT_ID_PREFIX}${Date.now()}`,
          user_id: null,
          data,
          sync_status: 'pending',
          last_synced_at: null,
          updated_at: new Date().toISOString(),
        });
      } catch (idbErr) {
        console.error('IndexedDB fallback save failed:', idbErr);
      }
      setSyncStatus('conflict');
      alert(`Failed to save report to Supabase: ${message}`);
    }
  };

  const handleRetrySync = async () => {
    if (!data || !localId) return;
    setSyncError(null);
    setSyncStatus('pending');
    try {
      const domReportNo =
        typeof document !== 'undefined'
          ? (document.querySelector('input[name="report_no"]') as HTMLInputElement)?.value
          : '';
      const currentReportNo =
        domReportNo !== undefined && domReportNo !== '' ? domReportNo : data.report_no;
      const reportDataToSave = domReportNo ? { ...data, report_no: currentReportNo } : data;

      let userId: string | null = null;
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user) {
        setSyncError('Sign in to sync your reports.');
        setSyncStatus('conflict');
        return;
      }
      userId = authData.user.id;

      await saveReportToSupabase(reportDataToSave, userId!);
      await reportDraftStore.delete(localId || '');
      setSyncStatus('synced');
    } catch (err) {
      console.error('Retry sync failed:', err);
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      setSyncStatus('conflict');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8">
      <SyncBanner
        isOffline={typeof navigator !== 'undefined' && !navigator.onLine}
        isSyncing={syncStatus === 'pending'}
        syncError={syncStatus === 'conflict' ? syncError ?? 'Sync failed' : null}
        onRetrySync={handleRetrySync}
        missingSession={!authUser}
      />
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <div className="flex-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-2">
              Cedars Daily Log
            </div>
            <h1 className="text-xl font-bold text-slate-950">
              Daily Site Report
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatDate(data.report_date)} — {data.project_name || 'Untitled Project'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              to="/settings"
              onClick={(e) => handleNavClick(e, () => navigate('/settings'))}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-all"
            >
              Settings
            </Link>
            <button
              onClick={(e) => handleNavClick(e, handleSignOut)}
              disabled={authLoading}
              className="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 disabled:opacity-50 transition-all"
            >
              {authLoading ? '...' : 'Sign Out'}
            </button>
            <Link
              to="/report/list"
              onClick={(e) => handleNavClick(e, () => navigate('/report/list'))}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-all"
            >
              Saved Reports
            </Link>

            <div className="relative" ref={saveMenuRef}>
              <button
                onClick={() => setShowSaveMenu((prev) => !prev)}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-all shadow-sm flex items-center gap-1.5"
              >
                Save Report
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showSaveMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="fixed left-4 right-4 mt-2 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 sm:absolute sm:mt-0 sm:left-auto sm:right-0 sm:min-w-65"
                >
                  <p className="text-xs font-semibold text-slate-900 mb-3">Save changes to report?</p>
                  <div className="flex flex-row flex-nowrap gap-2 items-center w-full sm:gap-3">
                    <button
                      onClick={() => {
                        setShowSaveMenu(false);
                        handleSaveReport();
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold whitespace-nowrap text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-all sm:w-auto sm:text-center"
                    >
                      Save changes
                    </button>
                    <button
                      onClick={() => {
                        setShowSaveMenu(false);
                        handleDiscardChanges();
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold whitespace-nowrap text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all sm:w-auto sm:text-center"
                    >
                      Don't save changes (discard)
                    </button>
                  </div>
                </motion.div>
              )}
            </div>

            <div className="relative" ref={exitMenuRef}>
              <button
                onClick={() => setShowExitMenu((prev) => !prev)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-all"
              >
                Exit App
              </button>
              {showExitMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="fixed left-4 right-4 mt-2 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 sm:absolute sm:mt-0 sm:left-auto sm:right-0 sm:min-w-60"
                >
                  <p className="text-xs font-semibold text-slate-900 mb-3">
                    Are you sure you want to exit the app?
                  </p>
                  <div className="flex flex-row flex-nowrap gap-2 items-center w-full sm:gap-3">
                    <button
                      onClick={() => {
                        setShowExitMenu(false);
                        handleExitApp();
                      }}
                      className="w-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors sm:w-auto sm:text-center"
                    >
                      Yes, Exit
                    </button>
                    <button
                      onClick={() => setShowExitMenu(false)}
                      className="w-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors sm:w-auto sm:text-center"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Section 1: Header */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <ReportHeader
            data={data}
            onChange={onHeaderChange}
            syncStatus={syncStatus}
            saving={false}
          />
        </div>

        {/* Section 2: Material Deliveries */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <MaterialDeliveriesTable
            materials={data.materials}
            onAdd={onAddMaterial}
            onRemove={onRemoveMaterial}
            onChange={onMaterialsChange}
          />
        </div>

        {/* Section 3: Equipment Entries */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <EquipmentTable
            equipment={data.equipment}
            onAdd={onAddEquipment}
            onRemove={onRemoveEquipment}
            onChange={onEquipmentChange}
          />
        </div>

        {/* Section 4: Material Stockpile */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <StockpileTable
            stockpile={data.stockpile}
            onAdd={onAddStockpile}
            onRemove={onRemoveStockpile}
            onChange={onStockpileChange}
          />
        </div>

        {/* Section 5: Work Entries */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <WorkTable
            work={data.work}
            onAdd={onAddWork}
            onRemove={onRemoveWork}
            onChange={onWorkChange}
          />
        </div>

        {/* Section 6: Sign-off */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <SignOff
            data={{
              remark: data.remark,
              contractor_submitted_by: data.contractor_submitted_by,
              contractor_submitted_at: data.contractor_submitted_at,
              engineer_received_by: data.engineer_received_by,
              engineer_received_at: data.engineer_received_at,
            }}
            onChange={onSignOffChange}
          />
        </div>

        {/* Totals Summary Strip */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <h2 className="text-sm font-bold text-slate-900 mb-4 uppercase tracking-wider">
            Zero-Safe Report Totals
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">HTS (hrs)</p>
              <p data-testid="hts-total" className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {totalHTS(data.equipment)}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Equipment Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {totalEquipmentCount(data.equipment)}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Materials Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {distinctMaterialsCount(data.materials)}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Stockpile Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {distinctStockpileCount(data.stockpile)}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Work Items</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {distinctWorkItemCount(data.work)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ReportEditor;
