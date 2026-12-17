// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useEffect / useState manage component state and side effects.
// Link / navigate handle client-side routing.
// supabase is the typed Supabase client (anon key only).
// reportDraftStore reads locally persisted IndexedDB drafts.
// deleteReportFromSupabase / fetchReportSections handle server-side
// report deletion and section loading for export/share.
// DailyReport / ReportFormData are the domain types.
// exportReportToCSV / exportReportToPDF / shareReportCSV / shareReportPDF
// are the client-side export utilities.
// formatDate formats dates for display.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { reportDraftStore } from '@/lib/idb';
import {
  deleteReportFromSupabase,
  fetchReportSections,
} from '@/lib/reportSupabase';
import type { DailyReport } from '@/lib/types';
import type { ReportFormData } from '@/features/daily-report/types';
import {
  exportReportToCSV,
  exportReportToPDF,
  shareReportCSV,
  shareReportPDF,
} from '@/features/daily-report/utils/exportReport';
import { formatDate } from '@/lib/utils';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// LocalDraftRow pairs an IndexedDB draft's local_id with its payload so
// we can delete a specific draft by local_id.
interface LocalDraftRow {
  local_id: string;
  data: ReportFormData;
}

type DeleteKind = 'supabase' | 'local';
interface PendingDelete {
  kind: DeleteKind;
  id: string;
}

// -------------------------------------------------------------------
// Component: ReportList
// -------------------------------------------------------------------
// Displays saved reports fetched from Supabase plus locally persisted
// IndexedDB drafts (offline-first). Each row shows small icon buttons:
// Edit (re-open in editor), Delete (confirmation dialog), Export PDF,
// Export CSV, and Share (prompts Share as PDF / Share as CSV).
// No links to the private cash ledger — ledger isolation rule.
export function ReportList() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [localDrafts, setLocalDrafts] = useState<LocalDraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // Delete confirmation dialog state. kind tells us whether the record
  // lives in Supabase or IndexedDB; id is the row/local_id to remove.
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  // Share prompt state. Holds the full ReportFormData for the report the
  // user wants to share; the prompt offers Share as PDF / Share as CSV.
  const [shareTarget, setShareTarget] = useState<ReportFormData | null>(null);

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

        // Also read locally persisted drafts from IndexedDB, keeping the
        // local_id so we can delete a specific draft later.
        // We filter out drafts that are already synced, as they are
        // now fetched from Supabase to avoid duplicates.
        try {
          const drafts = await reportDraftStore.getAll<ReportFormData>();
          setLocalDrafts(
            drafts
              .filter((d) => d.sync_status !== 'synced')
              .map((d): LocalDraftRow => ({ local_id: d.local_id, data: d.data }))
          );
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
  // handleEditReport opens a saved report for editing. Supabase reports
  // open via /report/:id (editor loads header + sections). Local drafts
  // open the editor, which loads the latest IndexedDB draft on mount.
  const handleEditReport = (report: DailyReport | LocalDraftRow) => {
    console.log('Edit clicked, report/draft:', report);
    if ('id' in report) {
      console.log('Navigating to:', `/report/${report.id}`);
      navigate(`/report/${report.id}`);
    } else {
      console.log('Navigating to: /report');
      navigate('/report');
    }
  };

  // handleDeleteReport opens the delete confirmation dialog.
  const handleDeleteReport = (kind: DeleteKind, id: string) => {
    console.log('Delete button clicked for:', kind, id);
    setPendingDelete({ kind, id });
  };

  useEffect(() => {
    console.log('ReportList rendered. pendingDelete:', pendingDelete);
  });

  // handleConfirmDelete performs the actual deletion and refreshes the
  // in-memory list so the removed row disappears immediately.
  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setPendingDelete(null);
    try {
      if (pendingDelete.kind === 'supabase') {
        await deleteReportFromSupabase(pendingDelete.id);
        setReports((r) => r.filter((x) => x.id !== pendingDelete!.id));
      } else {
        await reportDraftStore.delete(pendingDelete.id);
        setLocalDrafts((d) => d.filter((x) => x.local_id !== pendingDelete!.id));
      }
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Failed to delete report.');
    }
  };

  // loadSavedReportData fetches the full ReportFormData (header + sections)
  // for a Supabase-saved report, then calls fn with it. Used by export
  // and share so they operate on complete report data.
  const loadSavedReportData = async (
    report: DailyReport,
    fn: (data: ReportFormData) => void | Promise<void>
  ) => {
    const { data: reportRow, error } = await supabase
      .from('daily_reports')
      .select('*')
      .eq('id', report.id)
      .single();
    if (error || !reportRow) {
      alert('Failed to load report.');
      return;
    }
    const row = reportRow as DailyReport;
    const sections = await fetchReportSections(report.id);
    const data: ReportFormData = {
      id: row.id,
      project_name: row.project_name,
      location: row.location,
      report_no: row.report_no,
      report_date: row.report_date,
      weather: row.weather,
      remark: row.remark,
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
  };

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  // Delete confirmation dialog overlay.
  const deleteDialog = pendingDelete ? (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={() => setPendingDelete(null)}
      />
      <div className="relative z-[101] bg-white rounded-lg p-6 shadow-xl w-full max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          Delete Report
        </h2>
        <p className="text-sm text-slate-600 mb-6">
          Are you sure you want to delete this report? This cannot be undone.
        </p>
        <div className="flex gap-2">
          <button
            onClick={handleConfirmDelete}
            className="flex-1 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors"
          >
            Yes, delete
          </button>
          <button
            onClick={() => setPendingDelete(null)}
            className="flex-1 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // Share prompt dialog overlay. Offers Share as PDF / Share as CSV.
  const shareDialog = shareTarget ? (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={() => setShareTarget(null)}
      />
      <div className="relative z-[101] bg-white rounded-lg p-6 shadow-xl w-full max-w-sm">
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          Share Report
        </h2>
        <p className="text-sm text-slate-600 mb-6">
          Share as PDF or CSV?
        </p>
        <div className="flex gap-2 flex-col sm:flex-row">
          <button
            onClick={() => {
              setShareTarget(null);
              shareReportPDF(shareTarget);
            }}
            className="flex-1 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
          >
            Share as PDF
          </button>
          <button
            onClick={() => {
              setShareTarget(null);
              shareReportCSV(shareTarget);
            }}
            className="flex-1 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
          >
            Share as CSV
          </button>
          <button
            onClick={() => setShareTarget(null)}
            className="mt-2 sm:mt-0 sm:flex-1 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      {deleteDialog}
      {shareDialog}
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
              <div
                key={report.id}
                className="p-4 bg-white border border-slate-200 rounded-lg"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{report.project_name}</h2>
                    <p className="text-sm text-slate-600">
                      Report No: {report.report_no}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(report.report_date)}
                    </p>
                  </div>
                    <div className="flex items-center gap-4">
                      <div className="flex flex-col items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            handleEditReport(report);
                          }}
                          aria-label="Edit report"
                          className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                        </button>
                        <span className="text-[10px] text-slate-500 font-medium">Edit</span>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            handleDeleteReport('supabase', report.id);
                          }}
                          aria-label="Delete report"
                          className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                        <span className="text-[10px] text-slate-500 font-medium">Delete</span>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            void loadSavedReportData(report, (d) =>
                              exportReportToPDF(d)
                            );
                          }}
                          aria-label="Export PDF"
                          className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                            />
                          </svg>
                        </button>
                        <span className="text-[10px] text-slate-500 font-medium">PDF</span>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            void loadSavedReportData(report, (d) =>
                              exportReportToCSV(d)
                            );
                          }}
                          aria-label="Export CSV"
                          className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                            />
                          </svg>
                        </button>
                        <span className="text-[10px] text-slate-500 font-medium">CSV</span>
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            console.log('Share button clicked for:', report.id);
                            setShareTarget(null);
                            void loadSavedReportData(report, (d) => {
                              console.log('Setting share target to:', d);
                              setShareTarget(d);
                            });
                          }}
                          aria-label="Share report"
                          className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368-2.684 3 3 0 00-5.368 2.684z"
                            />
                          </svg>
                        </button>
                        <span className="text-[10px] text-slate-500 font-medium">Share</span>
                      </div>
                    </div>
                </div>
              </div>
            ))}

            {/* Locally persisted IndexedDB drafts (offline-first) */}
            {localDrafts.map((draft) => (
              <div
                key={draft.local_id}
                className="p-4 bg-white border border-slate-200 rounded-lg"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">
                      {draft.data.project_name || 'Untitled Report'}
                    </h2>
                    <p className="text-sm text-slate-600">
                      Report No: {draft.data.report_no || '—'}
                    </p>
                    <p className="text-xs text-slate-400">
                      Local draft (synced to Supabase when online)
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleEditReport(draft);
                        }}
                        aria-label="Edit draft"
                        className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                          />
                        </svg>
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium">Edit</span>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleDeleteReport('local', draft.local_id);
                        }}
                        aria-label="Delete draft"
                        className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium">Delete</span>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          exportReportToPDF(draft.data);
                        }}
                        aria-label="Export PDF"
                        className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                          />
                        </svg>
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium">PDF</span>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          exportReportToCSV(draft.data);
                        }}
                        aria-label="Export CSV"
                        className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                          />
                        </svg>
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium">CSV</span>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          setShareTarget(draft.data);
                        }}
                        aria-label="Share draft"
                        className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-blue-50 hover:text-blue-600 transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368-2.684 3 3 0 00-5.368 2.684z"
                          />
                        </svg>
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium">Share</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
