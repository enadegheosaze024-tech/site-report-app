// -------------------------------------------------------------------
// Hook: useReportActions
// -------------------------------------------------------------------
// Encapsulates report export, print, sync, and new-report actions so
// ReportEditor.tsx stays under the app-file line limit.
//   exportToPDF(data)      -> client-side PDF via jsPDF (offline-capable)
//   exportToCSV(data)      -> client-side CSV via Blob download
//   sharePDF(data)         -> navigator.share when available, else download
//   forceSync(localId, data, setSyncStatus) -> save draft & mark synced
//   newReport(setLocalId, setData, setSyncStatus) -> start a fresh report
// navigator.share is the cross-platform fallback for mobile: shares the
// generated PDF as a file; falls back to a regular download if sharing
// is unsupported or fails.
import { useCallback } from 'react';
import { emptyReport, type ReportFormData } from '@/features/daily-report/types';
import {
  exportReportToPDF,
  exportReportToCSV,
  shareReportPDF,
} from '@/features/daily-report/utils/exportReport';
import { STORAGE_KEYS } from '@/features/daily-report/constants';

const DRAFT_ID_PREFIX = STORAGE_KEYS.DRAFT_PREFIX.replace(':', '-');

interface UseReportActionsProps {
  data: ReportFormData | null;
  localId: string | null;
  save: (localId: string, data: ReportFormData) => Promise<void>;
  setSyncStatus: (status: 'synced' | 'pending' | 'conflict') => void;
  setLocalId: (id: string | null) => void;
  setData: (d: ReportFormData | null) => void;
}

export function useReportActions({
  data,
  localId,
  save,
  setSyncStatus,
  setLocalId,
  setData,
}: UseReportActionsProps) {
  // -------------------------------------------------------------------
  // Export: PDF
  // -------------------------------------------------------------------
  const exportToPDF = useCallback(async () => {
    if (data === null) return;
    await exportReportToPDF(data);
  }, [data]);

  // -------------------------------------------------------------------
  // Export: CSV
  // -------------------------------------------------------------------
  const exportToCSV = useCallback(async () => {
    if (data === null) return;
    await exportReportToCSV(data);
  }, [data]);

  // -------------------------------------------------------------------
  // Export: Share (mobile) with download fallback
  // -------------------------------------------------------------------
  const sharePDF = useCallback(() => {
    if (data === null) return;
    shareReportPDF(data);
  }, [data]);

  // -------------------------------------------------------------------
  // Force Sync
  // -------------------------------------------------------------------
  const forceSync = useCallback(async () => {
    if (localId === null || data === null) return;
    setSyncStatus('pending');
    try {
      await save(localId, data);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('conflict');
    }
  }, [localId, data, save, setSyncStatus]);

  // -------------------------------------------------------------------
  // New Report
  // -------------------------------------------------------------------
  const newReport = useCallback(() => {
    const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);
    setLocalId(id);
    setData(emptyReport(today));
    setSyncStatus('synced');
  }, [setLocalId, setData, setSyncStatus]);

  return { exportToPDF, exportToCSV, sharePDF, forceSync, newReport };
}
