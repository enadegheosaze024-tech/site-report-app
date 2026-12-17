
// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useEffect / useState manage component state and side effects.
// Link / navigate handle client-side routing.
// supabase is the typed Supabase client (anon key only).
// reportDraftStore reads locally persisted IndexedDB drafts.
// DailyReport / ReportFormData are the domain types.
// formatDate formats dates for display.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { reportDraftStore } from '@/lib/idb';
import type { DailyReport } from '@/lib/types';
import type { ReportFormData } from '@/features/daily-report/types';
import { formatDate } from '@/lib/utils';

// -------------------------------------------------------------------
// Component: ReportList
// -------------------------------------------------------------------
// Displays saved reports fetched from Supabase plus locally persisted
// IndexedDB drafts (offline-first). Each row links to the report editor.
// No links to the private cash ledger — ledger isolation rule.
export function ReportList() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [localDrafts, setLocalDrafts] = useState<ReportFormData[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // -------------------------------------------------------------------
  // Data Loading
  // -------------------------------------------------------------------
  // Fetch saved reports from Supabase, then also read locally persisted
  // IndexedDB drafts so offline-saved reports appear in the list too.
  useEffect(() => {
    let mounted = true;
    const fetchReports = async () => {
      // Under test-auth bypass there is no real Supabase session, so auth.uid()
      // is null and RLS would filter out every row. Fall back to the same
      // hardcoded test user id used when saving (see ReportEditor.handleSaveReport).
      // With a real session, read the authenticated user's id so RLS and the
      // explicit filter agree.
      const testAuth = typeof window !== 'undefined' && (
        new URLSearchParams(window.location.search).get('test-auth') === '1' ||
        sessionStorage.getItem('test-auth') === '1'
      );

      let userId: string | null = null;
      if (testAuth) {
        userId = 'test-user-0000-0000-0000-000000000001';
      } else {
        const { data: authData } = await supabase.auth.getUser();
        userId = authData?.user?.id ?? null;
        if (!userId) {
          setLoading(false);
          return;
        }
      }

      // Fetch from Supabase (server state). Filter by user_id so rows are
      // returned even when RLS cannot resolve auth.uid() (test-auth bypass).
      let query = supabase
        .from('daily_reports')
        .select('*')
        .order('report_date', { ascending: false });
      query = query.eq('user_id', userId);
      const { data, error } = await query;

      if (mounted) {
        if (error) {
          console.error('Error fetching reports:', error);
        } else {
          setReports(data || []);
        }

        // Also read locally persisted drafts from IndexedDB
        try {
          const drafts = await reportDraftStore.getAll<ReportFormData>();
          setLocalDrafts(drafts.map((d) => d.data));
        } catch (idbErr) {
          console.error('Error reading local drafts:', idbErr);
        }

        setLoading(false);
      }
    };

    fetchReports();
    return () => {
      mounted = false;
    };
  }, []);

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  // handleOpenDraft navigates to the report editor. The editor loads the
  // most recent draft from IndexedDB on mount.
  const handleOpenDraft = () => {
    // Navigate to editor — it loads the latest IndexedDB draft on mount.
    navigate('/report');
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h1 className="text-xl font-semibold text-slate-900">Saved Reports</h1>
          <Link
            to="/report"
            className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
          >
            New Report
          </Link>
        </div>

        {loading ? (
          <p>Loading...</p>
        ) : reports.length === 0 && localDrafts.length === 0 ? (
          <p>No saved reports found.</p>
        ) : (
          <div className="grid gap-4">
            {/* Supabase-persisted reports */}
            {reports.map((report) => (
              <Link
                key={report.id}
                to={`/report/${report.id}`}
                className="block p-4 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors"
              >
                <div className="flex justify-between">
                  <h2 className="font-semibold">{report.project_name}</h2>
                  <span className="text-sm text-slate-500">
                    {formatDate(report.report_date)}
                  </span>
                </div>
                <p className="text-sm text-slate-600">Report No: {report.report_no}</p>
              </Link>
            ))}

            {/* Locally persisted IndexedDB drafts (offline-first) */}
            {localDrafts.map((draft, i) => {
              const key = `draft-${i}-${draft.report_no || Date.now()}`;
              return (
                <Link
                  key={key}
                  to="/report"
                  onClick={(e) => {
                    e.preventDefault();
                    handleOpenDraft();
                  }}
                  className="block p-4 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors"
                >
                  <div className="flex justify-between">
                    <h2 className="font-semibold">
                      {draft.project_name || 'Untitled Report'}
                    </h2>
                    <span className="text-sm text-slate-500">
                      {formatDate(draft.report_date)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    Report No: {draft.report_no || '—'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Local draft (synced to Supabase when online)
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
