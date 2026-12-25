// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition (useCallback).
// Button shared UI primitive.
// MaterialDelivery type from domain types.
import React, { useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import type { MaterialDelivery } from '@/lib/types';

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface MaterialDeliveriesTableProps {
  materials: MaterialDelivery[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, partial: Partial<MaterialDelivery>) => void;
}

// -------------------------------------------------------------------
// Component: MaterialDeliveriesTable
// -------------------------------------------------------------------
// A table of material delivery rows with add/remove and per-cell editing.
// Each row: Material Name, Unit, Quantity.
// - Empty section totals to 0 (zero-safe rule).
// - Material count = distinct material names.
// - Qty inputs are numeric (type="number", min=0, step any).
// Changes bubble up via onChange so the editor owns the state.
export const MaterialDeliveriesTable: React.FC<MaterialDeliveriesTableProps> = ({
  materials,
  onAdd,
  onRemove,
  onChange,
}) => {
  const handleChange = useCallback(
    (index: number, field: keyof MaterialDelivery, value: string | number) => {
      onChange(index, { [field]: value });
    },
    [onChange]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">Material Deliveries</h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          + Add Material
        </Button>
      </div>

      {materials.length === 0 ? (
        <p className="text-sm text-slate-500 italic">No material deliveries yet.</p>
      ) : (
        <table className="w-full border-collapse border border-slate-200 rounded-lg">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200">
              <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
                Material Name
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
            {materials.map((material, index) => (
              <tr key={material.id || `mat-${index}`}>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    name="material_name"
                    placeholder="Material name"
                    defaultValue={material.material_name}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e =>
                      handleChange(index, 'material_name', e.target.value)
                    }
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    name="unit"
                    placeholder="Unit"
                    defaultValue={material.unit}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-11"
                    onChange={e => handleChange(index, 'unit', e.target.value)}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    name="quantity"
                    min="0"
                    step="0.001"
                    placeholder="0"
                    defaultValue={material.quantity}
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
                    title="Remove material"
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
