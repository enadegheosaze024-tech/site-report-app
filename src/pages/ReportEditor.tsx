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
import { useEffect, useRef, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
import { ReportHeader } from '@/features/daily-report/components/ReportHeader';
import { MaterialDeliveriesTable } from '@/features/daily-report/components/MaterialDeliveriesTable';
import { EquipmentTable } from '@/features/daily-report/components/EquipmentTable';
import { StockpileTable } from '@/features/daily-report/components/StockpileTable';
import { WorkTable } from '@/features/daily-report/components/WorkTable';
import { SignOff } from '@/features/daily-report/components/SignOff';
import { SyncBanner } from '@/components/SyncBanner';
import { SyncBadge } from '@/components/SyncBadge';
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
  const { signOut, loading: authLoading } = useAuth();
  const [data, setData] = useState<ReportFormData | null>(null);
  const [localId, setLocalId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [loading, setLoading] = useState(true);
  const saveRun = useRef(0);

  const DRAFT_ID_PREFIX = STORAGE_KEYS.DRAFT_PREFIX.replace(':', '-');

  const { save } = useOfflineDraft<ReportFormData>('site-report', 'report-drafts');

  const {
    exportToPDF,
    exportToCSV,
    sharePDF,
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
  } = useReportEditor(setData, {
    onForceSync: forceSync,
    onExportPrint: () => exportToPDF(),
    onNewReport: newReport,
  });

  // -------------------------------------------------------------------
  // Data Loading
  // -------------------------------------------------------------------
  // Load the most recent draft from IndexedDB on mount, or start a new
  // empty report with today's date as the default report date.
  useEffect(() => {
    let mounted = true;
    const loadDraft = async () => {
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
        } else {
          const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
          setLocalId(id);
          setData(emptyReport(new Date().toISOString().slice(0, 10)));
        }
        setLoading(false);
      }
    };
    loadDraft();
    return () => {
      mounted = false;
    };
  }, []);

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
    setSyncStatus('pending');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      await saveReportToSupabase(data, user.id);
      setSyncStatus('synced');
      alert('Report saved to Supabase!');
    } catch (err) {
      console.error(err);
      setSyncStatus('conflict');
      alert('Failed to save report to Supabase.');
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
              className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Settings
            </Link>
            <button
              onClick={handleSignOut}
              disabled={authLoading}
              className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-200 rounded-md hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors"
            >
              {authLoading ? '...' : 'Sign Out'}
            </button>
            <button
              onClick={handleSaveReport}
              className="px-3 py-1.5 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors"
            >
              Save Report
            </button>
            <button
              onClick={exportToPDF}
              aria-label="Export PDF"
              className="no-print px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Export PDF
            </button>
            <button
              onClick={exportToCSV}
              aria-label="Export CSV"
              className="no-print px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Export CSV
            </button>
            <button
              onClick={sharePDF}
              aria-label="Share PDF"
              className="no-print px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Share PDF
            </button>
            <SyncBadge status={syncStatus} />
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
              <p className="text-slate-900 font-mono">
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
