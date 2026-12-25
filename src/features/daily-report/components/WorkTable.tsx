// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition (useCallback).
// Button shared UI primitive.
// WorkEntry type from domain types.
import React, { useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import type { WorkEntry } from '@/lib/types';

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface WorkTableProps {
  work: WorkEntry[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, partial: Partial<WorkEntry>) => void;
}

// -------------------------------------------------------------------
// Component: WorkTable
// -------------------------------------------------------------------
// A table of work-entry rows with add/remove and per-cell editing.
// Each row: Item No., Work Description, Unit, Quantity.
// - Work count = distinct work descriptions; qty auto-summed (zero-safe).
// Changes bubble up via onChange so the editor owns the state.
export const WorkTable: React.FC<WorkTableProps> = ({
  work,
  onAdd,
  onRemove,
  onChange,
}) => {
  const handleChange = useCallback(
    (index: number, field: keyof WorkEntry, value: string | number) => {
      onChange(index, { [field]: value });
    },
    [onChange]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">Work Entries</h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          + Add Work Entry
        </Button>
      </div>

      {work.length === 0 ? (
        <p className="text-sm text-slate-500 italic">No work entries yet.</p>
      ) : (
        <table className="w-full border-collapse border border-slate-200 rounded-lg">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200">
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Item No.
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Work Description
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Unit
              </th>
              <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2">
                Quantity
              </th>
              <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {work.map((entry, index) => (
              <tr key={entry.id || `wrk-${index}`}>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    defaultValue={entry.item_no}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e =>
                      handleChange(index, 'item_no', e.target.valueAsNumber)
                    }
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    placeholder="Work description"
                    defaultValue={entry.work_description}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e =>
                      handleChange(index, 'work_description', e.target.value)
                    }
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    placeholder="Unit"
                    defaultValue={entry.unit}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'unit', e.target.value)}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    placeholder="0"
                    defaultValue={entry.quantity}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e =>
                      handleChange(index, 'quantity', e.target.valueAsNumber)
                    }
                  />
                </td>
                <td className="px-3 py-2 text-center">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onRemove(index)}
                    title="Remove work entry"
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
