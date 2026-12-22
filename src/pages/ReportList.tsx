import { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { reportDraftStore } from '@/lib/idb';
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

interface LocalDraftRow {
  local_id: string;
  data: ReportFormData;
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
    const fetchReports = async () => {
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

        try {
          const drafts = await reportDraftStore.getAll<ReportFormData>();
          const validDrafts = [];
          for (const d of drafts) {
            const isBlank =
              !d.data.report_no?.trim() &&
              d.data.materials.length === 0 &&
              d.data.equipment.length === 0 &&
              d.data.stockpile.length === 0 &&
              d.data.work.length === 0 &&
              !d.data.remark?.trim();

            if (isBlank) {
              try {
                await reportDraftStore.delete(d.local_id);
              } catch {}
            } else if (d.sync_status !== 'synced') {
              validDrafts.push(d);
            }
          }
          setLocalDrafts(
            validDrafts.map((d): LocalDraftRow => ({ local_id: d.local_id, data: d.data }))
          );
        } catch (idbErr) {
          console.error('Error reading local drafts:', idbErr);
        }

        setLoading(false);
      }
    };

    fetchReports();

    const handleOnlineEvent = async () => {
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
      }
      if (userId) {
        try {
          const drafts = await reportDraftStore.getAll<ReportFormData>();
          const pendingDrafts = drafts.filter((d) => d.sync_status === 'pending');
          for (const draft of pendingDrafts) {
            try {
              await saveReportToSupabase(draft.data, userId);
              await reportDraftStore.delete(draft.local_id);
            } catch (err) {
              console.error('Background sync on online event failed:', err);
            }
          }
          fetchReports();
        } catch (e) {
          console.error('Error in online event sync:', e);
        }
      }
    };
    window.addEventListener('online', handleOnlineEvent);

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnlineEvent);
    };
  }, []);

  const handleEditReport = (report: DailyReport | LocalDraftRow) => {
    if ('id' in report) {
      navigate(`/report/${report.id}`);
    } else {
      navigate('/report');
    }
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

  const allItemKeys = [
    ...reports.map((r) => `supabase:${r.id}`),
    ...localDrafts.map((d) => `local:${d.local_id}`),
  ];

  const isAllSelected = allItemKeys.length > 0 && allItemKeys.every((k) => selectedItems.has(k));
  const isSomeSelected = selectedItems.size > 0 && !isAllSelected;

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
  };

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
          Share report as PDF?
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <h1 className="text-xl font-semibold text-slate-900">Saved Reports</h1>
          <div className="flex items-center gap-3">
            <Link
              to="/report?new=1"
              className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
            >
              New Report
            </Link>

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

        {!loading && allItemKeys.length > 0 && (
          <div className="flex items-center justify-between bg-white border border-slate-200 p-3 rounded-lg">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                aria-label="Select all reports"
                checked={isAllSelected}
                ref={(input) => {
                  if (input) input.indeterminate = isSomeSelected;
                }}
                onChange={handleToggleSelectAll}
                className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-slate-700">
                {selectedItems.size > 0
                  ? `${selectedItems.size} selected`
                  : 'Select all'}
              </span>
            </div>

            {selectedItems.size > 0 && (
              <div className="relative" ref={bulkDeleteMenuRef}>
                <button
                  onClick={() => setShowBulkDeleteMenu((prev) => !prev)}
                  className="px-3 py-1.5 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors flex items-center gap-1.5"
                >
                  Delete Selected ({selectedItems.size})
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {showBulkDeleteMenu && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-md shadow-lg p-3 z-50">
                    <p className="text-sm font-medium text-slate-900 mb-3">
                      Are you sure you want to delete {selectedItems.size} selected report(s)?
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={handleBulkDelete}
                        className="flex-1 py-1.5 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setShowBulkDeleteMenu(false)}
                        className="flex-1 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        No
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <p>Loading...</p>
        ) : reports.length === 0 && localDrafts.length === 0 ? (
          <p>No saved reports found.</p>
        ) : (
          <div className="grid gap-4">
            {reports.map((report) => {
              const itemKey = `supabase:${report.id}`;
              const isSelected = selectedItems.has(itemKey);
              return (
                <div
                  key={report.id}
                  className={`p-4 bg-white border rounded-lg transition-colors ${
                    isSelected ? 'border-blue-500 bg-blue-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Select report ${report.report_no}`}
                        checked={isSelected}
                        onChange={() => handleToggleItem(itemKey)}
                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                      />
                      <div>
                        <h2 className="font-semibold">{report.project_name}</h2>
                        <p className="text-sm text-slate-600">
                          Report No: {report.report_no}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(report.report_date)}
                        </p>
                      </div>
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
                            setShareTarget(null);
                            void loadSavedReportData(report, (d) => {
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
              );
            })}

            {localDrafts.map((draft) => {
              const itemKey = `local:${draft.local_id}`;
              const isSelected = selectedItems.has(itemKey);
              return (
                <div
                  key={draft.local_id}
                  className={`p-4 bg-white border rounded-lg transition-colors ${
                    isSelected ? 'border-blue-500 bg-blue-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Select local draft ${draft.data.report_no || 'draft'}`}
                        checked={isSelected}
                        onChange={() => handleToggleItem(itemKey)}
                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                      />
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default ReportList;
