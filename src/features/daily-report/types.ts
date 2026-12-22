// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// Domain types reused from src/lib/types.ts as the single source of truth:
// DailyReport, MaterialDelivery, EquipmentEntry, StockpileEntry, WorkEntry,
// DraftReport, DraftMaterialDelivery, DraftEquipmentEntry, DraftStockpileEntry,
// DraftWorkEntry, Weather.
import type {
  MaterialDelivery,
  EquipmentEntry,
  StockpileEntry,
  WorkEntry,
  DraftReport,
  Weather,
} from '@/lib/types';

// -------------------------------------------------------------------
// Types: Report Form State
// -------------------------------------------------------------------
// ReportFormData is the editable shape of a report as managed by the editor.
// Sections are kept separate so each child component owns its own slice.
// All numeric fields default to zero-safe values (never null).
export interface ReportFormData {
  id?: string; // Database UUID, present after first save to Supabase
  project_name: string;
  location: string;
  report_no: string;
  report_date: string;
  weather: Weather;
  remark: string;
  materials: MaterialDelivery[];
  equipment: EquipmentEntry[];
  stockpile: StockpileEntry[];
  work: WorkEntry[];
  contractor_submitted_by: string | null;
  contractor_submitted_at: string | null;
  engineer_received_by: string | null;
  engineer_received_at: string | null;
}

// -------------------------------------------------------------------
// Types: Report List Item
// -------------------------------------------------------------------
// ReportListItem is a lightweight row shown in ReportList. Only the fields
// needed for listing are carried here to keep the list fast and focused.
export interface ReportListItem {
  id: string;
  report_no: string;
  project_name: string;
  location: string;
  report_date: string;
  weather: Weather;
  sync_status: 'synced' | 'pending' | 'conflict';
  updated_at: string;
}

// -------------------------------------------------------------------
// Types: Editor Action / Status
// -------------------------------------------------------------------
// SaveResult is returned by save actions so the editor can surface
// sync status to the user via SyncBadge / SyncBanner.
export interface SaveResult {
  ok: boolean;
  error: Error | null;
  synced: boolean;
}

// -------------------------------------------------------------------
// Helpers: Empty / Default Values
// -------------------------------------------------------------------
// emptyReport returns a brand-new ReportFormData with zero-safe defaults:
// blank text fields, empty arrays for each section, today's date as the
// default report date, SUNNY as the default weather.
export function emptyReport(todayISO: string): ReportFormData {
  return {
    project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
    location: '',
    report_no: '',
    report_date: todayISO,
    weather: 'SUNNY',
    remark: '',
    materials: [],
    equipment: [],
    stockpile: [],
    work: [],
    contractor_submitted_by: null,
    contractor_submitted_at: null,
    engineer_received_by: null,
    engineer_received_at: null,
  };
}

// -------------------------------------------------------------------
// Helpers: Draft <-> Report Conversion
// -------------------------------------------------------------------
// draftToReport converts a DraftReport (IndexedDB shape) into a plain
// ReportFormData for editing. Child draft sections are flattened back
// into their own arrays.
export function draftToReport(draft: DraftReport): ReportFormData {
  return {
    project_name: draft.project_name,
    location: draft.location,
    report_no: draft.report_no,
    report_date: draft.report_date,
    weather: draft.weather,
    remark: draft.remark ?? '',
    materials: draft.deliveries.map(d => ({
      id: d.id,
      report_id: d.report_id,
      user_id: d.user_id,
      sort_order: d.sort_order,
      material_name: d.material_name,
      unit: d.unit,
      quantity: d.quantity,
    })),
    equipment: draft.equipment.map(d => ({
      id: d.id,
      report_id: d.report_id,
      user_id: d.user_id,
      sort_order: d.sort_order,
      equipment_id: d.equipment_id,
      category: d.category,
      unit_no: d.unit_no,
      hts: d.hts,
    })),
    stockpile: draft.stockpile.map(d => ({
      id: d.id,
      report_id: d.report_id,
      user_id: d.user_id,
      sort_order: d.sort_order,
      material_name: d.material_name,
      unit: d.unit,
      quantity: d.quantity,
    })),
    work: draft.work.map(d => ({
      id: d.id,
      report_id: d.report_id,
      user_id: d.user_id,
      sort_order: d.sort_order,
      item_no: d.item_no,
      work_description: d.work_description,
      unit: d.unit,
      quantity: d.quantity,
    })),
    contractor_submitted_by: draft.contractor_submitted_by,
    contractor_submitted_at: draft.contractor_submitted_at,
    engineer_received_by: draft.engineer_received_by,
    engineer_received_at: draft.engineer_received_at,
  };
}

// reportToDraft converts a ReportFormData plus metadata (local_id, sync
// status, timestamps) into a DraftReport suitable for IndexedDB storage.
export function reportToDraft(
  data: ReportFormData,
  meta: {
    local_id: string;
    sync_status: 'synced' | 'pending' | 'conflict';
    last_synced_at: string | null;
    created_at: string;
    updated_at: string;
  }
): DraftReport {
  return {
    id: data.report_no, // use report_no as stable id for drafts
    user_id: '',
    project_name: data.project_name,
    location: data.location,
    report_no: data.report_no,
    report_date: data.report_date,
    weather: data.weather,
    remark: data.remark,
    contractor_submitted_by: data.contractor_submitted_by,
    contractor_submitted_at: data.contractor_submitted_at,
    engineer_received_by: data.engineer_received_by,
    engineer_received_at: data.engineer_received_at,
    created_at: meta.created_at,
    updated_at: meta.updated_at,
    local_id: meta.local_id,
    sync_status: meta.sync_status,
    last_synced_at: meta.last_synced_at,
    deliveries: data.materials.map((m, i) => ({
      id: m.id,
      report_id: m.report_id,
      user_id: m.user_id,
      sort_order: i,
      material_name: m.material_name,
      unit: m.unit,
      quantity: m.quantity,
      local_id: `mat-${i}`,
      sync_status: meta.sync_status,
    })),
    equipment: data.equipment.map((e, i) => ({
      id: e.id,
      report_id: e.report_id,
      user_id: e.user_id,
      sort_order: i,
      equipment_id: e.equipment_id,
      category: e.category,
      unit_no: e.unit_no,
      hts: e.hts,
      local_id: `eq-${i}`,
      sync_status: meta.sync_status,
    })),
    stockpile: data.stockpile.map((s, i) => ({
      id: s.id,
      report_id: s.report_id,
      user_id: s.user_id,
      sort_order: i,
      material_name: s.material_name,
      unit: s.unit,
      quantity: s.quantity,
      local_id: `stk-${i}`,
      sync_status: meta.sync_status,
    })),
    work: data.work.map((w, i) => ({
      id: w.id,
      report_id: w.report_id,
      user_id: w.user_id,
      sort_order: i,
      item_no: w.item_no,
      work_description: w.work_description,
      unit: w.unit,
      quantity: w.quantity,
      local_id: `wrk-${i}`,
      sync_status: meta.sync_status,
    })),
  };
}
