import { useCallback } from 'react';
import { emptyReport, type ReportFormData } from '@/features/daily-report/types';
import {
  exportReportToPDF,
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
  const exportToPDF = useCallback(async () => {
    if (data === null) return;
    await exportReportToPDF(data);
  }, [data]);

  const sharePDF = useCallback(() => {
    if (data === null) return;
    shareReportPDF(data);
  }, [data]);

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

  const newReport = useCallback(() => {
    const id = `${DRAFT_ID_PREFIX}${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);
    setLocalId(id);
    setData(emptyReport(today));
    setSyncStatus('synced');
  }, [setLocalId, setData, setSyncStatus]);

  return { exportToPDF, sharePDF, forceSync, newReport };
}
