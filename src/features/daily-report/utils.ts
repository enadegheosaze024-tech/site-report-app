// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// Domain types used only for their shape in calculations.
// zeroSafeSum from src/lib/utils.ts for zero-safe arithmetic.
import type { MaterialDelivery, EquipmentEntry, StockpileEntry, WorkEntry } from '@/lib/types';
import { zeroSafeSum } from '@/lib/utils';

// -------------------------------------------------------------------
// Report Calculations
// -------------------------------------------------------------------
// Zero-safe calculation helpers used by ReportEditor and ReportView.
// Every sum returns 0 for empty sections (never null).
// Counts follow the rule: equipment count = row count;
// material/work count = distinct item count.

// -------------------------------------------------------------------
// Material totals
// -------------------------------------------------------------------
// totalMaterialsQty sums quantity across all material deliveries (zero-safe).
export function totalMaterialsQty(materials: MaterialDelivery[]): number {
  return zeroSafeSum(materials.map(m => m.quantity));
}

// distinctMaterialsCount counts unique material names across deliveries.
export function distinctMaterialsCount(materials: MaterialDelivery[]): number {
  const names = new Set(materials.map(m => m.material_name));
  return names.size;
}

// -------------------------------------------------------------------
// Equipment totals
// -------------------------------------------------------------------
// totalEquipmentCount returns the row count of equipment entries.
export function totalEquipmentCount(equipment: EquipmentEntry[]): number {
  return equipment.length;
}

// totalHTS sums operating hours across equipment entries (zero-safe).
export function totalHTS(equipment: EquipmentEntry[]): number {
  return zeroSafeSum(equipment.map(e => e.hts));
}

// -------------------------------------------------------------------
// Stockpile totals
// -------------------------------------------------------------------
// totalStockpileQty sums quantity across all stockpile entries (zero-safe).
export function totalStockpileQty(stockpile: StockpileEntry[]): number {
  return zeroSafeSum(stockpile.map(s => s.quantity));
}

// distinctStockpileCount counts unique material names across stockpile.
export function distinctStockpileCount(stockpile: StockpileEntry[]): number {
  const names = new Set(stockpile.map(s => s.material_name));
  return names.size;
}

// -------------------------------------------------------------------
// Work totals
// -------------------------------------------------------------------
// totalWorkQty sums quantity across all work entries (zero-safe).
export function totalWorkQty(work: WorkEntry[]): number {
  return zeroSafeSum(work.map(w => w.quantity));
}

// distinctWorkItemCount counts unique work descriptions across work entries.
export function distinctWorkItemCount(work: WorkEntry[]): number {
  const descs = new Set(work.map(w => w.work_description));
  return descs.size;
}
