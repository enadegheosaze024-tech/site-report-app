// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for functional components.
// Domain types from src/lib/types and feature types.
// formatDate from src/lib/utils for rendering dates.
// Calculations come from the caller (passed as props) to keep this file
// presentational only.
// -------------------------------------------------------------------
import type { ReportFormData } from '@/features/daily-report/types';
import type {
  MaterialDelivery,
  EquipmentEntry,
  StockpileEntry,
  WorkEntry,
} from '@/lib/types';
import { formatDate } from '@/lib/utils';

// -------------------------------------------------------------------
// Component: ReportViewHeaderSection
// -------------------------------------------------------------------
// Renders the report header (report no, date, weather, project, location,
// remark) as read-only key/value pairs.
interface ReportViewHeaderSectionProps {
  data: ReportFormData;
}
export function ReportViewHeaderSection({ data }: ReportViewHeaderSectionProps) {
  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Report Header</h2>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
          Read-only view
        </span>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Report No.
          </dt>
          <dd className="text-slate-900 font-medium">{data.report_no}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Report Date
          </dt>
          <dd className="text-slate-900 font-medium">{formatDate(data.report_date)}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Weather
          </dt>
          <dd className="text-slate-900 font-medium">{data.weather}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 col-span-2 sm:col-span-1">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">Project</dt>
          <dd className="text-slate-900 font-medium">{data.project_name || '—'}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 col-span-2 sm:col-span-1">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">Location</dt>
          <dd className="text-slate-900 font-medium">{data.location || '—'}</dd>
        </div>
        {data.remark && (
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 col-span-full">
            <dt className="text-[10px] font-semibold text-slate-500 uppercase">
              Remark
            </dt>
            <dd className="text-slate-900">{data.remark}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

// -------------------------------------------------------------------
// Read-only Table Helpers
// -------------------------------------------------------------------
// Each read-only table renders an array of entries as plain text rows.
// Empty arrays render an "no entries yet" italic note instead of a table.

interface ReadOnlyTableProps<T> {
  title: string;
  emptyNote: string;
  rows: T[];
  renderHeader: () => React.ReactElement;
  renderRow: (item: T, index: number) => React.ReactElement;}

function ReadOnlyTable<T>({
  title,
  emptyNote,
  rows,
  renderHeader,
  renderRow,
}: ReadOnlyTableProps<T>) {
  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500 italic">{emptyNote}</p>
      ) : (
        <table className="w-full border-collapse border border-slate-200 rounded-lg">
          <thead>{renderHeader()}</thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((item, index) => renderRow(item, index))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// -------------------------------------------------------------------
// Component: ReportViewMaterialsSection
// -------------------------------------------------------------------
interface ReportViewMaterialsSectionProps {
  materials: MaterialDelivery[];
}
export function ReportViewMaterialsSection({ materials }: ReportViewMaterialsSectionProps) {
  return (
    <ReadOnlyTable<MaterialDelivery>
      title="Delivery of Materials"
      emptyNote="No delivery of materials entries yet."
      rows={materials}
      renderHeader={() => (
        <tr className="bg-slate-100 border-b border-slate-200">
          <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2 w-12">
            NO.
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            MATERIAL
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2 w-28">
            UNIT
          </th>
          <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2 w-32">
            QTY
          </th>
        </tr>
      )}
      renderRow={(m, index) => (
        <tr key={m.id || `mat-${index}`}>
          <td className="px-3 py-2 text-center text-xs text-slate-600 font-semibold tabular-nums">
            {index + 1}
          </td>
          <td className="px-3 py-2 text-xs text-slate-900">{m.material_name}</td>
          <td className="px-3 py-2 text-xs text-slate-900">{m.unit}</td>
          <td className="px-3 py-2 text-right text-xs text-slate-900 tabular-nums">
            {m.quantity}
          </td>
        </tr>
      )}
    />
  );
}

// -------------------------------------------------------------------
// Component: ReportViewEquipmentSection
// -------------------------------------------------------------------
interface ReportViewEquipmentSectionProps {
  equipment: EquipmentEntry[];
}
export function ReportViewEquipmentSection({ equipment }: ReportViewEquipmentSectionProps) {
  return (
    <ReadOnlyTable<EquipmentEntry>
      title="Machines & Equipment"
      emptyNote="No equipment entries yet."
      rows={equipment}
      renderHeader={() => (
        <tr className="bg-slate-100 border-b border-slate-200">
          <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2 w-12">
            NO.
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            ID
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            CATEGORY
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2 w-28">
            NO.
          </th>
          <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2 w-32">
            HTS
          </th>
        </tr>
      )}
      renderRow={(e, index) => (
        <tr key={e.id || `eq-${index}`}>
          <td className="px-3 py-2 text-center text-xs text-slate-600 font-semibold tabular-nums">
            {index + 1}
          </td>
          <td className="px-3 py-2 text-xs text-slate-900">{e.equipment_id}</td>
          <td className="px-3 py-2 text-xs text-slate-900">{e.category}</td>
          <td className="px-3 py-2 text-xs text-slate-900">{e.unit_no}</td>
          <td className="px-3 py-2 text-right text-xs text-slate-900 tabular-nums">
            {e.hts}
          </td>
        </tr>
      )}
    />
  );
}

// -------------------------------------------------------------------
// Component: ReportViewStockpileSection
// -------------------------------------------------------------------
interface ReportViewStockpileSectionProps {
  stockpile: StockpileEntry[];
}
export function ReportViewStockpileSection({ stockpile }: ReportViewStockpileSectionProps) {
  return (
    <ReadOnlyTable<StockpileEntry>
      title="Material Stockpile"
      emptyNote="No material stockpile entries yet."
      rows={stockpile}
      renderHeader={() => (
        <tr className="bg-slate-100 border-b border-slate-200">
          <th className="text-center text-xs font-semibold text-slate-600 px-3 py-2 w-12">
            NO.
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            MATERIAL
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2 w-28">
            UNIT
          </th>
          <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2 w-32">
            QTY
          </th>
        </tr>
      )}
      renderRow={(s, index) => (
        <tr key={s.id || `stk-${index}`}>
          <td className="px-3 py-2 text-center text-xs text-slate-600 font-semibold tabular-nums">
            {index + 1}
          </td>
          <td className="px-3 py-2 text-xs text-slate-900">{s.material_name}</td>
          <td className="px-3 py-2 text-xs text-slate-900">{s.unit}</td>
          <td className="px-3 py-2 text-right text-xs text-slate-900 tabular-nums">
            {s.quantity}
          </td>
        </tr>
      )}
    />
  );
}

// -------------------------------------------------------------------
// Component: ReportViewWorkSection
// -------------------------------------------------------------------
interface ReportViewWorkSectionProps {
  work: WorkEntry[];
}
export function ReportViewWorkSection({ work }: ReportViewWorkSectionProps) {
  return (
    <ReadOnlyTable<WorkEntry>
      title="Work Entries"
      emptyNote="No work entries yet."
      rows={work}
      renderHeader={() => (
        <tr className="bg-slate-100 border-b border-slate-200">
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            ITEM NO.
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            WORK DESCRIPTION
          </th>
          <th className="text-left text-xs font-semibold text-slate-600 px-3 py-2">
            UNIT
          </th>
          <th className="text-right text-xs font-semibold text-slate-600 px-3 py-2">
            QUANTITY
          </th>
        </tr>
      )}
      renderRow={(w, index) => (
        <tr key={w.id || `wrk-${index}`}>
          <td className="px-3 py-2 text-xs text-slate-900 tabular-nums">
            {w.item_no}
          </td>
          <td className="px-3 py-2 text-xs text-slate-900">{w.work_description}</td>
          <td className="px-3 py-2 text-xs text-slate-900">{w.unit}</td>
          <td className="px-3 py-2 text-right text-xs text-slate-900 tabular-nums">
            {w.quantity}
          </td>
        </tr>
      )}
    />
  );
}

// -------------------------------------------------------------------
// Component: ReportViewSignOffSection
// -------------------------------------------------------------------
interface ReportViewSignOffSectionProps {
  data: ReportFormData;
}
export function ReportViewSignOffSection({ data }: ReportViewSignOffSectionProps) {
  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Sign-off</h2>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Contractor Submitted By
          </dt>
          <dd className="text-slate-900">{data.contractor_submitted_by || '—'}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Submitted At
          </dt>
          <dd className="text-slate-900">
            {data.contractor_submitted_at
              ? formatDate(data.contractor_submitted_at)
              : '—'}
          </dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Engineer Received By
          </dt>
          <dd className="text-slate-900">{data.engineer_received_by || '—'}</dd>
        </div>
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <dt className="text-[10px] font-semibold text-slate-500 uppercase">
            Received At
          </dt>
          <dd className="text-slate-900">
            {data.engineer_received_at ? formatDate(data.engineer_received_at) : '—'}
          </dd>
        </div>
      </dl>
    </section>
  );
}
