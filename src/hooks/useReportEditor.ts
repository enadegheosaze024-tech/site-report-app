// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// Dispatch<SetStateAction<ReportFormData | null>> is the React state setter
// the editor passes in so each handler can update the draft.
// ReportFormData is the editable shape of a report managed by the editor.
// MaterialDelivery / EquipmentEntry / StockpileEntry / WorkEntry are the
// domain item types from src/lib/types.ts.
import type { Dispatch, SetStateAction } from 'react';
import type { ReportFormData } from '@/features/daily-report/types';
import type {
  MaterialDelivery,
  EquipmentEntry,
  StockpileEntry,
  WorkEntry,
} from '@/lib/types';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';

// -------------------------------------------------------------------
// Hook: useReportEditor
// -------------------------------------------------------------------
// Provides all event handlers for the daily report editor so ReportEditor
// itself stays under the 300-line app-file limit. Also wires global
// keyboard shortcuts: Cmd/Ctrl+S (Force Sync), Cmd/Ctrl+P (Export PDF),
// N (New Report). Handlers close over the passed-in setData and use
// functional updates to read the latest draft.
export function useReportEditor(
  setData: Dispatch<SetStateAction<ReportFormData | null>>,
  opts?: {
    onForceSync?: () => void;
    onExportPrint?: () => void;
    onNewReport?: () => void;
  },
) {
  // -------------------------------------------------------------------
  // Event Handlers: Header
  // -------------------------------------------------------------------
  // Merges top-level report fields into the current draft when the
  // ReportHeader section changes.
  const onHeaderChange = (partial: Partial<ReportFormData>) => {
    setData(d => {
      if (d === null) return d;
      return { ...d, ...partial };
    });
  };

  // -------------------------------------------------------------------
  // Event Handlers: Materials
  // -------------------------------------------------------------------
  // Appends a zero-safe blank MaterialDelivery row to the materials list.
  const onAddMaterial = () => {
    setData(d => {
      if (d === null) return d;
      const item: MaterialDelivery = {
        id: '',
        report_id: '',
        user_id: '',
        sort_order: d.materials.length,
        material_name: '',
        unit: '',
        quantity: 0,
      };
      return { ...d, materials: [...d.materials, item] };
    });
  };

  // Removes the material row at the given index; invalid indices are ignored.
  const onRemoveMaterial = (index: number) => {
    setData(d => {
      if (d === null) return d;
      if (index < 0 || index >= d.materials.length) return d;
      const next = [...d.materials];
      next.splice(index, 1);
      return { ...d, materials: next };
    });
  };

  // Replaces the material row at index with merged partial values.
  const onMaterialsChange = (index: number, partial: Partial<MaterialDelivery>) => {
    setData(d => {
      if (d === null) return d;
      const current = d.materials[index];
      if (current === undefined) return d;
      const next = [...d.materials];
      next[index] = { ...current, ...partial };
      return { ...d, materials: next };
    });
  };

  // -------------------------------------------------------------------
  // Event Handlers: Equipment
  // -------------------------------------------------------------------
  const onAddEquipment = () => {
    setData(d => {
      if (d === null) return d;
      const item: EquipmentEntry = {
        id: '',
        report_id: '',
        user_id: '',
        sort_order: d.equipment.length,
        equipment_id: '',
        category: '',
        unit_no: '',
        hts: 0,
      };
      return { ...d, equipment: [...d.equipment, item] };
    });
  };

  const onRemoveEquipment = (index: number) => {
    setData(d => {
      if (d === null) return d;
      if (index < 0 || index >= d.equipment.length) return d;
      const next = [...d.equipment];
      next.splice(index, 1);
      return { ...d, equipment: next };
    });
  };

  const onEquipmentChange = (index: number, partial: Partial<EquipmentEntry>) => {
    setData(d => {
      if (d === null) return d;
      const current = d.equipment[index];
      if (current === undefined) return d;
      const next = [...d.equipment];
      next[index] = { ...current, ...partial };
      return { ...d, equipment: next };
    });
  };

  // -------------------------------------------------------------------
  // Event Handlers: Stockpile
  // -------------------------------------------------------------------
  const onAddStockpile = () => {
    setData(d => {
      if (d === null) return d;
      const item: StockpileEntry = {
        id: '',
        report_id: '',
        user_id: '',
        sort_order: d.stockpile.length,
        material_name: '',
        unit: '',
        quantity: 0,
      };
      return { ...d, stockpile: [...d.stockpile, item] };
    });
  };

  const onRemoveStockpile = (index: number) => {
    setData(d => {
      if (d === null) return d;
      if (index < 0 || index >= d.stockpile.length) return d;
      const next = [...d.stockpile];
      next.splice(index, 1);
      return { ...d, stockpile: next };
    });
  };

  const onStockpileChange = (index: number, partial: Partial<StockpileEntry>) => {
    setData(d => {
      if (d === null) return d;
      const current = d.stockpile[index];
      if (current === undefined) return d;
      const next = [...d.stockpile];
      next[index] = { ...current, ...partial };
      return { ...d, stockpile: next };
    });
  };

  // -------------------------------------------------------------------
  // Event Handlers: Work
  // -------------------------------------------------------------------
  const onAddWork = () => {
    setData(d => {
      if (d === null) return d;
      const item: WorkEntry = {
        id: '',
        report_id: '',
        user_id: '',
        sort_order: d.work.length,
        item_no: 0,
        work_description: '',
        unit: '',
        quantity: 0,
      };
      return { ...d, work: [...d.work, item] };
    });
  };

  const onRemoveWork = (index: number) => {
    setData(d => {
      if (d === null) return d;
      if (index < 0 || index >= d.work.length) return d;
      const next = [...d.work];
      next.splice(index, 1);
      return { ...d, work: next };
    });
  };

  const onWorkChange = (index: number, partial: Partial<WorkEntry>) => {
    setData(d => {
      if (d === null) return d;
      const current = d.work[index];
      if (current === undefined) return d;
      const next = [...d.work];
      next[index] = { ...current, ...partial };
      return { ...d, work: next };
    });
  };

  // -------------------------------------------------------------------
  // Event Handlers: Sign-off
  // -------------------------------------------------------------------
  const onSignOffChange = (partial: Partial<ReportFormData>) => {
    setData(d => {
      if (d === null) return d;
      return { ...d, ...partial };
    });
  };

  // -------------------------------------------------------------------
  // Keyboard Shortcuts
  // -------------------------------------------------------------------
  // Wires global shortcuts provided by the caller (ReportEditor):
  //   Cmd/Ctrl+S -> onForceSync   (save pending drafts / force sync)
  //   Cmd/Ctrl+P -> onExportPrint (export PDF)
  //   N          -> onNewReport   (start a fresh report)
  useKeyboardShortcuts({
    ...(opts?.onForceSync !== undefined && { onForceSync: opts.onForceSync }),
    ...(opts?.onExportPrint !== undefined && { onExportPrint: opts.onExportPrint }),
    ...(opts?.onNewReport !== undefined && { onNewReport: opts.onNewReport }),
  });

  return {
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
  };
}
