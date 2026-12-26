// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import React, { useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import type { StockpileEntry } from '@/lib/types';

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface StockpileTableProps {
  stockpile: StockpileEntry[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, partial: Partial<StockpileEntry>) => void;
}

// -------------------------------------------------------------------
// Component: StockpileTable
// -------------------------------------------------------------------
export const StockpileTable: React.FC<StockpileTableProps> = ({
  stockpile,
  onAdd,
  onRemove,
  onChange,
}) => {
  const handleChange = useCallback(
    (index: number, field: keyof StockpileEntry, value: string | number) => {
      onChange(index, { [field]: value });
    },
    [onChange]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">MATERIAL STOCKPILE</h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          + Add Stockpile
        </Button>
      </div>

      {stockpile.length === 0 ? (
        <p className="text-sm text-slate-500 italic">No material stockpile entries yet.</p>
      ) : (
        <table className="w-full border-collapse border border-slate-200 rounded-lg">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200">
              <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2 w-12">
                NO.
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                MATERIAL STOCKPILE
              </th>
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2 w-28">
                UNIT
              </th>
              <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2 w-32">
                QTY
              </th>
              <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2 w-24">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {stockpile.map((entry, index) => (
              <tr key={entry.id || `stk-${index}`}>
                <td className="px-3 py-2 text-center text-xs text-slate-600 font-semibold tabular-nums">
                  {index + 1}
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    placeholder="Material stockpile"
                    defaultValue={entry.material_name}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e =>
                      handleChange(index, 'material_name', e.target.value)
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
                    title="Remove stockpile"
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
