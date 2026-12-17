import { supabase } from '@/lib/supabase';
import type { ReportFormData } from '@/features/daily-report/types';
import type { DailyReport } from '@/lib/types';

// -------------------------------------------------------------------
// saveReportToSupabase persists a ReportFormData to Supabase and its
// related section tables (material_deliveries, equipment_entries,
// stockpile_entries, work_entries).
//
// For a new report (data.id empty/undefined) the id column is omitted
// from the upsert so Supabase generates a fresh UUID. Section rows are
// inserted with only the columns the DB expects — we do NOT spread the
// full item objects, which carry empty id/report_id/user_id placeholders
// that would violate unique or FK constraints.
// -------------------------------------------------------------------
export async function saveReportToSupabase(
  data: ReportFormData,
  userId: string
): Promise<DailyReport> {
  // -------------------------------------------------------------------
  // Build upsert payload for daily_reports. Omit id for new reports so
  // Supabase generates one. Pass existing id for updates.
  // -------------------------------------------------------------------
  const upsertPayload: Record<string, unknown> = {
    user_id: userId,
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
  };

  if (data.id && data.id !== '') {
    upsertPayload.id = data.id;
  }

  const { data: report, error } = await supabase
    .from('daily_reports')
    .upsert(upsertPayload as any, { onConflict: 'user_id,report_no' })
    .select()
    .single();

  if (error || !report) {
    console.error('Supabase save report error:', error);
    throw error || new Error('Failed to save report to Supabase');
  }

  const reportId = (report as any).id as string;

  // -------------------------------------------------------------------
  // Section tables: delete + re-insert all rows for this report.
  // Only send DB columns, not the empty placeholder fields from form items.
  // -------------------------------------------------------------------
  await supabase.from('material_deliveries').delete().eq('report_id', reportId);
  await supabase.from('material_deliveries').insert(
    data.materials.map((m, i) => ({
      report_id: reportId,
      user_id: userId,
      sort_order: i,
      material_name: m.material_name,
      unit: m.unit,
      quantity: m.quantity,
    })) as any
  );

  await supabase.from('equipment_entries').delete().eq('report_id', reportId);
  await supabase.from('equipment_entries').insert(
    data.equipment.map((e, i) => ({
      report_id: reportId,
      user_id: userId,
      sort_order: i,
      equipment_id: e.equipment_id,
      category: e.category,
      unit_no: e.unit_no,
      hts: e.hts,
    })) as any
  );

  await supabase.from('stockpile_entries').delete().eq('report_id', reportId);
  await supabase.from('stockpile_entries').insert(
    data.stockpile.map((s, i) => ({
      report_id: reportId,
      user_id: userId,
      sort_order: i,
      material_name: s.material_name,
      unit: s.unit,
      quantity: s.quantity,
    })) as any
  );

  await supabase.from('work_entries').delete().eq('report_id', reportId);
  await supabase.from('work_entries').insert(
    data.work.map((w, i) => ({
      report_id: reportId,
      user_id: userId,
      sort_order: i,
      item_no: w.item_no,
      work_description: w.work_description,
      unit: w.unit,
      quantity: w.quantity,
    })) as any
  );

  return report as unknown as DailyReport;
}

// -------------------------------------------------------------------
// deleteReportFromSupabase removes a daily_reports row. The section
// tables (material_deliveries, equipment_entries, stockpile_entries,
// work_entries) have ON DELETE CASCADE FKs so they are cleaned up
// automatically by Postgres.
// -------------------------------------------------------------------
export async function deleteReportFromSupabase(reportId: string): Promise<void> {
  const { error } = await supabase
    .from('daily_reports')
    .delete()
    .eq('id', reportId);

  if (error) {
    console.error('Supabase delete report error:', error);
    throw error;
  }
}

// -------------------------------------------------------------------
// fetchReportSections loads all child rows for a single report so the
// caller can reconstruct a full ReportFormData (needed for export/share
// from the Saved Reports list, where only the header row is in state).
// -------------------------------------------------------------------
export async function fetchReportSections(
  reportId: string
): Promise<Pick<ReportFormData, 'materials' | 'equipment' | 'stockpile' | 'work'>> {
  const [materials, equipment, stockpile, work] = await Promise.all([
    supabase.from('material_deliveries').select('*').eq('report_id', reportId).order('sort_order'),
    supabase.from('equipment_entries').select('*').eq('report_id', reportId).order('sort_order'),
    supabase.from('stockpile_entries').select('*').eq('report_id', reportId).order('sort_order'),
    supabase.from('work_entries').select('*').eq('report_id', reportId).order('sort_order'),
  ]);

  return {
    materials: (materials.data ?? []).map((r: any) => ({
      id: r.id as string,
      report_id: r.report_id as string,
      user_id: r.user_id as string,
      sort_order: r.sort_order as number,
      material_name: r.material_name as string,
      unit: r.unit as string,
      quantity: r.quantity as number,
    })),
    equipment: (equipment.data ?? []).map((r: any) => ({
      id: r.id as string,
      report_id: r.report_id as string,
      user_id: r.user_id as string,
      sort_order: r.sort_order as number,
      equipment_id: r.equipment_id as string,
      category: r.category as string,
      unit_no: r.unit_no as string,
      hts: r.hts as number,
    })),
    stockpile: (stockpile.data ?? []).map((r: any) => ({
      id: r.id as string,
      report_id: r.report_id as string,
      user_id: r.user_id as string,
      sort_order: r.sort_order as number,
      material_name: r.material_name as string,
      unit: r.unit as string,
      quantity: r.quantity as number,
    })),
    work: (work.data ?? []).map((r: any) => ({
      id: r.id as string,
      report_id: r.report_id as string,
      user_id: r.user_id as string,
      sort_order: r.sort_order as number,
      item_no: r.item_no as number,
      work_description: r.work_description as string,
      unit: r.unit as string,
      quantity: r.quantity as number,
    })),
  };
}
