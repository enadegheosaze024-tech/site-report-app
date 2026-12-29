// -------------------------------------------------------------------
// Unit tests for daily report calculation helpers.
// Covers zero-safe math and distinct item counts used by ReportEditor/ReportView.
// -------------------------------------------------------------------
import { describe, it, expect } from 'vitest'

// From tests/unit/daily-report.utils.test.ts → ../../src/features/daily-report/utils
import {
  totalMaterialsQty,
  distinctMaterialsCount,
  totalEquipmentCount,
  totalHTS,
  totalStockpileQty,
  totalWorkQty,
  distinctStockpileCount,
  distinctWorkItemCount,
} from '../../src/features/daily-report/utils'

import type { MaterialDelivery, EquipmentEntry, StockpileEntry, WorkEntry } from '../../src/lib/types'

describe('totalMaterialsQty', () => {
  it('returns 0 for empty array', () => {
    expect(totalMaterialsQty([])).toBe(0)
  })

  it('sums quantities correctly', () => {
    expect(totalMaterialsQty([{ quantity: 10 }, { quantity: 20 }])).toBe(30)
  })
})

describe('distinctMaterialsCount', () => {
  it('returns 0 for empty array', () => {
    expect(distinctMaterialsCount([])).toBe(0)
  })

  it('counts unique material names', () => {
    expect(
      distinctMaterialsCount([
        { material_name: 'Cement' },
        { material_name: 'Sand' },
        { material_name: 'Cement' },
      ])
    ).toBe(2)
  })
})

describe('totalEquipmentCount', () => {
  it('returns 0 for empty array', () => {
    expect(totalEquipmentCount([])).toBe(0)
  })

  it('counts rows correctly', () => {
    expect(
      totalEquipmentCount([
        { equipment_id: 'E1', category: 'Excavator', unit_no: '1', hts: 5 },
        { equipment_id: 'E2', category: 'Bulldozer', unit_no: '2', hts: 8 },
      ])
    ).toBe(2)
  })
})

describe('totalHTS', () => {
  it('returns 0 for empty array', () => {
    expect(totalHTS([])).toBe(0)
  })

  it('sums HTS values zero-safe', () => {
    expect(totalHTS([{ hts: 3.5 }, { hts: 2.0 }])).toBe(5.5)
  })
})

describe('totalStockpileQty', () => {
  it('returns 0 for empty array', () => {
    expect(totalStockpileQty([])).toBe(0)
  })

  it('sums quantities zero-safe', () => {
    expect(
      totalStockpileQty([
        { quantity: 100.5 },
        { quantity: 200.25 },
      ])
    ).toBe(300.75)
  })
})

describe('distinctStockpileCount', () => {
  it('returns 0 for empty array', () => {
    expect(distinctStockpileCount([])).toBe(0)
  })

  it('counts unique material names', () => {
    expect(
      distinctStockpileCount([
        { material_name: 'Gravel' },
        { material_name: 'Sand' },
        { material_name: 'Gravel' },
      ])
    ).toBe(2)
  })
})

describe('totalWorkQty', () => {
  it('returns 0 for empty array', () => {
    expect(totalWorkQty([])).toBe(0)
  })

  it('sums quantities zero-safe', () => {
    expect(
      totalWorkQty([
        { quantity: 2 },
        { quantity: 3 },
        { quantity: 5 },
      ])
    ).toBe(10)
  })
})

describe('distinctWorkItemCount', () => {
  it('returns 0 for empty array', () => {
    expect(distinctWorkItemCount([])).toBe(0)
  })

  it('counts unique work descriptions', () => {
    expect(
      distinctWorkItemCount([
        { work_description: 'Excavation' },
        { work_description: 'Paving' },
        { work_description: 'Excavation' },
      ])
    ).toBe(2)
  })
})