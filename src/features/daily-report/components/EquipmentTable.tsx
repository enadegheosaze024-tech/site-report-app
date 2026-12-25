// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition (useCallback).
// Button shared UI primitive.
// EquipmentEntry type from domain types.
import React, { useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import type { EquipmentEntry } from '@/lib/types';

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface EquipmentTableProps {
  equipment: EquipmentEntry[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, partial: Partial<EquipmentEntry>) => void;
}

// -------------------------------------------------------------------
// Component: EquipmentTable
// -------------------------------------------------------------------
// A table of equipment rows with add/remove and per-cell editing.
// Each row: Equipment ID, Category, Unit No., HTS (hours).
// - HTS = numeric operating hours, labeled "HTS (hrs)".
// - Equipment count = row count; total HTS auto-summed (zero-safe).
// Changes bubble up via onChange so the editor owns the state.
export const EquipmentTable: React.FC<EquipmentTableProps> = ({
  equipment,
  onAdd,
  onRemove,
  onChange,
}) => {
  const handleChange = useCallback(
    (index: number, field: keyof EquipmentEntry, value: string | number) => {
      onChange(index, { [field]: value });
    },
    [onChange]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">Equipment Entries</h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          + Add Equipment
        </Button>
      </div>

      {equipment.length === 0 ? (
        <p className="text-sm text-slate-500 italic">No equipment entries yet.</p>
      ) : (
        <table className="w-full border-collapse border border-slate-200 rounded-lg">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200">
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Equipment ID
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Category
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Unit No.
              </th>
              <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2">
                HTS (hrs)
              </th>
              <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {equipment.map((entry, index) => (
              <tr key={entry.id || `eq-${index}`}>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    name="equipment_id"
                    placeholder="Equipment ID"
                    defaultValue={entry.equipment_id}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'equipment_id', e.target.value)}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    name="category"
                    placeholder="Category"
                    defaultValue={entry.category}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'category', e.target.value)}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    name="unit_no"
                    placeholder="No."
                    defaultValue={entry.unit_no}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'unit_no', e.target.value)}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    name="hts"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    defaultValue={entry.hts}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'hts', e.target.valueAsNumber)}
                  />
                </td>
                <td className="px-3 py-2 text-center">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onRemove(index)}
                    title="Remove equipment"
                  >
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};
