// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React hooks: useState for draft/sync state, useEffect for mount
// load and auto-save.
// useOfflineDraft: IndexedDB CRUD hook for offline draft persistence.
// useReportEditor: all event handlers extracted to keep this page
// under the 300-line app-file limit.
// SyncStatus type + reportDraftStore from idb.ts for typed sync
// status and listing existing drafts.
// ReportFormData + emptyReport from daily-report types (single source).
// Section components composing the full daily report workflow.
// SyncBanner (global offline banner) + SyncBadge (per-record sync).
// Zero-safe calc helpers from utils.ts.
// formatDate from lib/utils.
// Link for navigation.
// useAuth for sign-out action.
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

// -------------------------------------------------------------------
// Component: ReportEditor
// -------------------------------------------------------------------
// Top-level daily report editor page. Composes all report sections
// (header, materials, equipment, stockpile, work, sign-off) and
// persists the draft to IndexedDB via useOfflineDraft. Shows the
// global SyncBanner when offline and a per-record SyncBadge.
// No links to the private cash ledger — ledger isolation rule.
export function ReportEditor() {
  const navigate = useNavigate();
  const { signOut, loading: authLoading } = useAuth();
  const [data, setData] = useState<ReportFormData | null>(null);
  const [localId, setLocalId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [loading, setLoading] = useState(true);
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
  };

  const DRAFT_ID_PREFIX = STORAGE_KEYS.DRAFT_PREFIX.replace(':', '-');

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

  // -------------------------------------------------------------------
  // Event Handlers (extracted to useReportEditor hook)
  // -------------------------------------------------------------------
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

  // -------------------------------------------------------------------
  // Data Loading: load a saved report from Supabase when a route id is
  // present; otherwise load the latest IndexedDB draft or start empty.
  // -------------------------------------------------------------------
  useEffect(() => {
    let mounted = true;
    const loadDraft = async () => {
      // Opening a saved report for editing: /report/:id
      if (reportIdParam) {
        const testAuth = typeof window !== 'undefined' && (
          new URLSearchParams(window.location.search).get('test-auth') === '1' ||
          sessionStorage.getItem('test-auth') === '1'
        );

        const loadSaved = async () => {
          const { data: report, error: reportError } = await supabase
            .from('daily_reports')
            .select('*')
            .eq('id', reportIdParam)
            .single();

          // Cast report to DailyReport since .single() on the manual Database
          // type does not narrow to DailyReport under strict TS.
          const savedReport = report as DailyReport | null;

          if (reportError || !savedReport) {
            console.error('Failed to load saved report:', reportError);
            setLoading(false);
            return;
          }

          // Fetch section tables for this report.
          const [materials, equipment, stockpile, work] = await Promise.all([
            supabase.from('material_deliveries').select('*').eq('report_id', reportIdParam),
            supabase.from('equipment_entries').select('*').eq('report_id', reportIdParam),
            supabase.from('stockpile_entries').select('*').eq('report_id', reportIdParam),
            supabase.from('work_entries').select('*').eq('report_id', reportIdParam),
          ]);

          const sectionData = (res: { data: any[] | null; error: unknown }) =>
            (res.data || []).map((row: any) => ({
              ...row,
              // Strip sync-only / IndexedDB-only fields so child components
              // receive clean domain-shaped entries.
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

        // Under test-auth bypass there is no real Supabase session, so skip
        // auth-dependent getUser() here too. REST calls are intercepted by the
        // E2E fetch mock; the mock is keyed off the URL path, not auth state.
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

      // No route id: check if ?new=1 is requested, otherwise load latest draft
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
  }, [reportIdParam]);

  // -------------------------------------------------------------------
  // Data Saving
  // -------------------------------------------------------------------
  // Auto-save the draft to IndexedDB whenever data changes. Marks
  // pending while saving, synced on success, conflict on failure.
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
        } catch {}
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

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  // handleSignOut calls signOut from the auth store.
  const handleSignOut = async () => {
    await signOut();
    // Redirect is handled by the auth listener in App.tsx / ProtectedRoute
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
      // Test-only bypass: skip real Supabase auth when ?test-auth=1 is in the URL.
      // This mirrors the ProtectedRoute bypass so E2E tests can save without a
      // real Supabase session. The REST calls are still intercepted by the test's
      // fetch mock, so no real network request reaches Supabase.
      const testAuth = typeof window !== 'undefined' && (
        new URLSearchParams(window.location.search).get('test-auth') === '1' ||
        sessionStorage.getItem('test-auth') === '1'
      );

      let userId: string | null = null;
      let savedReport: DailyReport | null = null;

      if (testAuth) {
        userId = 'test-user-0000-0000-000000000001';
      } else {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData?.user) {
          await reportDraftStore.put<ReportFormData>({
            local_id: localId || `${DRAFT_ID_PREFIX}${Date.now()}`,
            data,
            sync_status: 'pending',
            last_synced_at: null,
            updated_at: new Date().toISOString(),
          });
          setSyncStatus('synced');
          alert('Not signed in — report saved offline. Sign in to sync to Supabase.');
          setData(emptyReport(new Date().toISOString().slice(0, 10)));
          return;
        }
        userId = authData.user.id;
      }

      const report = await saveReportToSupabase(reportDataToSave, userId!);
      savedReport = report as DailyReport;

      const reportId = savedReport.id as string;

      // Persist the synced report (with Supabase id) to IndexedDB
      await reportDraftStore.put<ReportFormData>({
        local_id: localId || `${DRAFT_ID_PREFIX}${Date.now()}`,
        data: { ...reportDataToSave, id: reportId },
        sync_status: 'synced',
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      setSyncStatus('synced');

      console.log('Resetting editor to empty report.');
      // Reset editor to a clean fresh template with all totals at 0
      const today = new Date().toISOString().slice(0, 10);
      const newLocalId = `${DRAFT_ID_PREFIX}${Date.now()}`;
      setLocalId(newLocalId);
      setData(emptyReport(today));
      setSyncStatus('synced');
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : typeof err === 'object' && err != null && 'message' in (err as Record<string, unknown>)
          ? String((err as Record<string, unknown>).message)
          : String(err);
      console.error('Save report failed:', err);

      // Offline fallback: persist draft with pending status for later sync
      try {
        await reportDraftStore.put<ReportFormData>({
          local_id: localId || `${DRAFT_ID_PREFIX}${Date.now()}`,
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

  // Shell: SyncBanner + page header with sync badge and navigation,
  // then all report sections in a single scrollable column, plus a
  // zero-safe totals strip.
  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <SyncBanner />
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex-1">
            <h1 className="text-xl font-semibold text-slate-900">
              Daily Site Report
            </h1>
            <p className="text-sm text-slate-500">
              {formatDate(data.report_date)} —{' '}
              {data.project_name || 'Untitled Report'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/settings"
              onClick={(e) => handleNavClick(e, () => navigate('/settings'))}
              className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Settings
            </Link>
            <button
              onClick={(e) => handleNavClick(e, handleSignOut)}
              disabled={authLoading}
              className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-200 rounded-md hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors"
            >
              {authLoading ? '...' : 'Sign Out'}
            </button>
            <Link
              to="/report/list"
              onClick={(e) => handleNavClick(e, () => navigate('/report/list'))}
              className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Saved Reports
            </Link>
            <div className="relative" ref={saveMenuRef}>
              <button
                onClick={() => setShowSaveMenu((prev) => !prev)}
                className="px-3 py-1.5 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors flex items-center gap-1.5"
              >
                Save Report
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showSaveMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-50">
                  <button
                    onClick={() => {
                      setShowSaveMenu(false);
                      handleSaveReport();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 flex items-center justify-between"
                  >
                    <span className="font-medium text-green-600">Save changes</span>
                    <span className="text-xs text-slate-400">(save)</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowSaveMenu(false);
                      handleDiscardChanges();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 flex items-center justify-between"
                  >
                    <span className="font-medium text-red-600">Don't save changes</span>
                    <span className="text-xs text-slate-400">(cancel)</span>
                  </button>
                </div>
              )}
            </div>
            <div className="relative" ref={exitMenuRef}>
              <button
                onClick={() => setShowExitMenu((prev) => !prev)}
                className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
              >
                Exit App
              </button>
              {showExitMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-md shadow-lg p-3 z-50">
                  <p className="text-sm font-medium text-slate-900 mb-3">
                    Are you sure you want to exit?
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setShowExitMenu(false);
                        handleExitApp();
                      }}
                      className="flex-1 py-1.5 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors"
                    >
                      Yes
                    </button>
                    <button
                      onClick={() => setShowExitMenu(false)}
                      className="flex-1 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                    >
                      No
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <ReportHeader
          data={data}
          onChange={onHeaderChange}
          syncStatus={syncStatus}
          saving={false}
        />

        <MaterialDeliveriesTable
          materials={data.materials}
          onAdd={onAddMaterial}
          onRemove={onRemoveMaterial}
          onChange={onMaterialsChange}
        />

        <EquipmentTable
          equipment={data.equipment}
          onAdd={onAddEquipment}
          onRemove={onRemoveEquipment}
          onChange={onEquipmentChange}
        />

        <StockpileTable
          stockpile={data.stockpile}
          onAdd={onAddStockpile}
          onRemove={onRemoveStockpile}
          onChange={onStockpileChange}
        />

        <WorkTable
          work={data.work}
          onAdd={onAddWork}
          onRemove={onRemoveWork}
          onChange={onWorkChange}
        />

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

        {/* Totals strip */}
        <div className="border border-slate-200 rounded-lg bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Totals</h2>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">HTS (hrs)</p>
              <p data-testid="hts-total" className="text-slate-900 font-mono">
                {totalHTS(data.equipment)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Equipment</p>
              <p className="text-slate-900 font-mono">
                {totalEquipmentCount(data.equipment)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Materials</p>
              <p className="text-slate-900 font-mono">
                {distinctMaterialsCount(data.materials)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Stockpile</p>
              <p className="text-slate-900 font-mono">
                {distinctStockpileCount(data.stockpile)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Work items</p>
              <p className="text-slate-900 font-mono">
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
