// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React useMemo for memoized calculations.
// Calculation helpers from the daily-report utils module:
// totalHTS, totalEquipmentCount, totalMaterialsQty, distinctMaterialsCount,
// totalStockpileQty, distinctStockpileCount, totalWorkQty, distinctWorkItemCount.
// Domain types from src/lib/types for the memo input shapes.
import { useMemo } from 'react';
import type { EquipmentEntry, MaterialDelivery, StockpileEntry, WorkEntry } from '@/lib/types';
import {
  totalHTS,
  totalEquipmentCount,
  totalMaterialsQty,
  distinctMaterialsCount,
  totalStockpileQty,
  distinctStockpileCount,
  totalWorkQty,
  distinctWorkItemCount,
} from '@/features/daily-report/utils';

// -------------------------------------------------------------------
// Hook: useReportCalculations
// -------------------------------------------------------------------
// Memoized wrapper around the existing zero-safe calculation helpers.
// Returns all section totals and counts. Empty sections produce 0 (never
// null or blank), matching the zero-safe sums rule. Memoized via useMemo
// so re-renders are cheap when the underlying section arrays are unchanged.
export function useReportCalculations({
  materials,
  equipment,
  stockpile,
  work,
}: {
  materials: MaterialDelivery[];
  equipment: EquipmentEntry[];
  stockpile: StockpileEntry[];
  work: WorkEntry[];
}) {
  // -------------------------------------------------------------------
  // Memoized Totals
  // -------------------------------------------------------------------
  const htsTotal = useMemo(() => totalHTS(equipment), [equipment]);
  const equipmentCount = useMemo(() => totalEquipmentCount(equipment), [equipment]);
  const materialsQty = useMemo(() => totalMaterialsQty(materials), [materials]);
  const materialsCount = useMemo(() => distinctMaterialsCount(materials), [materials]);
  const stockpileQty = useMemo(() => totalStockpileQty(stockpile), [stockpile]);
  const stockpileCount = useMemo(() => distinctStockpileCount(stockpile), [stockpile]);
  const workQty = useMemo(() => totalWorkQty(work), [work]);
  const workItemCount = useMemo(() => distinctWorkItemCount(work), [work]);

  return {
    htsTotal,
    equipmentCount,
    materialsQty,
    materialsCount,
    stockpileQty,
    stockpileCount,
    workQty,
    workItemCount,
  };
}
