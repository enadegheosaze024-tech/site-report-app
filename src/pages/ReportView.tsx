// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React state/effect for data loading.
// react-router-dom for route params and navigation.
// lucide-react icons for action buttons.
// Supabase client + reportSupabase for fetching/deleting a report.
// useDailyReport / useReportCalculations hooks for state + totals.
// SyncBadge / SyncBanner components for sync status UI.
// Read-only section components for header, materials, equipment,
// stockpile, work, sign-off.
// -------------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Edit3, Trash2, Download, Share2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  fetchReportSections,
  deleteReportFromSupabase,
} from '@/lib/reportSupabase';
import { useDailyReport } from '@/hooks/useDailyReport';
import { useReportCalculations } from '@/hooks/useReportCalculations';
import { SyncBadge } from '@/components/SyncBadge';
import { SyncBanner } from '@/components/SyncBanner';
import type { ReportFormData } from '@/features/daily-report/types';
import type { DailyReport } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import {
  ReportViewHeaderSection,
  ReportViewMaterialsSection,
  ReportViewEquipmentSection,
  ReportViewStockpileSection,
  ReportViewWorkSection,
  ReportViewSignOffSection,
} from '@/features/daily-report/components/ReportViewReadOnly';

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

// -------------------------------------------------------------------
// Component: ReportView
// -------------------------------------------------------------------
// Read-only page for viewing a saved daily report at /report/view/:id.
// Loads the report header + all six sections from Supabase (offline
// fallback to local snapshot). Renders every section as read-only text.
// Shows a totals strip, per-record SyncBadge, global SyncBanner, and
// action buttons: Edit, Delete, Export PDF, Share. No link to /ledger
// (private ledger isolation rule).

export function ReportView() {
  // -------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------
  const { id: reportIdParam } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<ReportFormData | null>(null);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'pending' | 'conflict'>(
    'synced'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // -------------------------------------------------------------------
  // Hooks
  // -------------------------------------------------------------------
  const { forceSync } = useDailyReport({
    localId: reportIdParam ?? null,
    initialData: null,
  });
  const calculations = useReportCalculations({
    materials: data?.materials ?? [],
    equipment: data?.equipment ?? [],
    stockpile: data?.stockpile ?? [],
    work: data?.work ?? [],
  });

  // -------------------------------------------------------------------
  // Data Loading
  // -------------------------------------------------------------------
  // Load a single report by id: header row from daily_reports, then all
  // section rows via fetchReportSections. Falls back to the local
  // snapshot store when offline. Sets sync status to 'synced' once
  // loaded. Never links to /ledger.
  const resolveUserId = async (): Promise<string | null> => {
    const testUserId = resolveTestUserId();
    if (testUserId) return testUserId;
    return resolveSupabaseUserId();
  };

  const loadReport = async () => {
    if (!reportIdParam) {
      setLoading(false);
      setError('No report id provided.');
      return;
    }
    setLoading(true);
    setError(null);
    let mounted = true;

    try {
      // 1. Try Supabase header lookup (online path).
      let row: DailyReport | null = null;
      const userId = await resolveUserId();
      let query = supabase.from('daily_reports').select('*').eq('id', reportIdParam);
      if (userId) {
        query = query.eq('user_id', userId);
      }
      const { data: reportData, error: reportError } = await query.single();

      if (!reportError && reportData) {
        row = reportData as DailyReport;
      }

      if (!row) {
        // 2. Offline fallback: local snapshot store (header only).
        // Scope snapshot reads by user_id so one user's offline snapshot is
        // never served to another user in the shared IndexedDB origin.
        const { reportSnapshotStore } = await import('@/lib/idb');
        const snapshots = await reportSnapshotStore.getAll<DailyReport>();
        const record = snapshots.find((s) => {
          const rec = s as { local_id?: string; user_id?: string; data?: DailyReport };
          if (rec.user_id && rec.user_id !== userId) return false;
          return rec.local_id === reportIdParam || rec.data?.id === reportIdParam;
        });
        if (record) {
          row = record.data ?? null;
        }
      }

      if (!row) {
        if (mounted) {
          setError('Report not found.');
          setLoading(false);
        }
        return;
      }

      // 3. Load sections (online only; offline shows empty sections).
      let sections;
      try {
        sections = await fetchReportSections(reportIdParam);
      } catch {
        sections = {
          materials: [],
          equipment: [],
          stockpile: [],
          work: [],
        };
      }

      const formData: ReportFormData = {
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

      if (mounted) {
        setData(formData);
        setSyncStatus('synced');
        setLoading(false);
      }
    } catch (err) {
      if (mounted) {
        setError(err instanceof Error ? err.message : 'Failed to load report.');
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadReport();
  }, [reportIdParam]);

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  const handleEdit = () => {
    if (!reportIdParam) return;
    navigate(`/report/${reportIdParam}`);
  };

  const handleDelete = async () => {
    if (!reportIdParam) return;
    if (!window.confirm('Are you sure you want to delete this report? This cannot be undone.')) {
      return;
    }
    try {
      await deleteReportFromSupabase(reportIdParam);
      navigate('/report/list');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleExport = async () => {
    if (!data) return;
    try {
      const { exportReportToPDF } = await import('@/features/daily-report/utils/exportReport');
      await exportReportToPDF(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleShare = async () => {
    if (!data) return;
    try {
      const { shareReportPDF } = await import('@/features/daily-report/utils/exportReport');
      await shareReportPDF(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Share failed.');
    }
  };

  // -------------------------------------------------------------------
  // Derived: Calculations (zero-safe, defaults to 0)
  // -------------------------------------------------------------------
  const htsTotal = calculations?.htsTotal ?? 0;
  const equipmentCount = calculations?.equipmentCount ?? 0;
  const materialsCount = calculations?.materialsCount ?? 0;
  const stockpileCount = calculations?.stockpileCount ?? 0;
  const workItemCount = calculations?.workItemCount ?? 0;

  if (loading || data === null) {
    return (
      <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8 flex items-center justify-center">
        <div className="text-slate-500 font-medium animate-pulse">Loading report…</div>
      </div>
    );
  }

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8">
      <SyncBanner
        isOffline={typeof navigator !== 'undefined' && !navigator.onLine}
        isSyncing={syncStatus === 'pending'}
        syncError={syncStatus === 'conflict' ? error ?? 'Sync failed' : null}
        onRetrySync={forceSync}
        missingSession={false}
      />
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header Bar: title + sync badge + actions */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-2">
                Cedars Daily Log
              </div>
              <h1 className="text-xl font-bold text-slate-950">Daily Site Report</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatDate(data.report_date)} — {data.project_name || 'Untitled Project'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <SyncBadge status={syncStatus} />
              <Link
                to="/report/list"
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-all"
              >
                Back to List
              </Link>
              <button
                onClick={handleEdit}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-all shadow-sm flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                onClick={handleDelete}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-all shadow-sm flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
              <button
                onClick={handleExport}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-all shadow-sm flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF
              </button>
              <button
                onClick={handleShare}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-all shadow-sm flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" /> Share
              </button>
            </div>
          </div>
        </div>

        {/* Read-only sections */}
        <ReportViewHeaderSection data={data} />
        <ReportViewMaterialsSection materials={data.materials} />
        <ReportViewEquipmentSection equipment={data.equipment} />
        <ReportViewStockpileSection stockpile={data.stockpile} />
        <ReportViewWorkSection work={data.work} />
        <ReportViewSignOffSection data={data} />

        {/* Totals Summary Strip */}
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <h2 className="text-sm font-bold text-slate-900 mb-4 uppercase tracking-wider">
            Zero-Safe Report Totals
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">HTS (hrs)</p>
              <p data-testid="hts-total" className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {htsTotal}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Equipment Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {equipmentCount}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Materials Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {materialsCount}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Stockpile Count</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {stockpileCount}
              </p>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Work Items</p>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1 tabular-nums">
                {workItemCount}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default ReportView;
