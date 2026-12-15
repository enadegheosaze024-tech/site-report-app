
import { supabase } from '@/lib/supabase';
import type { ReportFormData } from '@/features/daily-report/types';
import type { DailyReport } from '@/lib/types';

export async function saveReportToSupabase(
  data: ReportFormData,
  userId: string
): Promise<DailyReport> {
  const { data: report, error } = await supabase
    .from('daily_reports')
    .upsert({
      id: data.id,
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
    } as any) // Cast as any to bypass strict type inference issues for now
    .select()
    .single();

  if (error || !report) throw error || new Error('Failed to save report');

  const reportId = (report as any).id;

  // We also need to upsert the related tables.
  // For simplicity, we can delete and re-insert or upsert all.
  // Given this is a simple app, deleting and re-inserting is safer for now.

  await supabase.from('material_deliveries').delete().eq('report_id', reportId);
  await supabase.from('material_deliveries').insert(
    data.materials.map((m, i) => ({
      ...m,
      report_id: reportId,
      user_id: userId,
      sort_order: i,
    })) as any
  );

  await supabase.from('equipment_entries').delete().eq('report_id', reportId);
  await supabase.from('equipment_entries').insert(
    data.equipment.map((e, i) => ({
      ...e,
      report_id: reportId,
      user_id: userId,
      sort_order: i,
    })) as any
  );

  await supabase.from('stockpile_entries').delete().eq('report_id', reportId);
  await supabase.from('stockpile_entries').insert(
    data.stockpile.map((s, i) => ({
      ...s,
      report_id: reportId,
      user_id: userId,
      sort_order: i,
    })) as any
  );

  await supabase.from('work_entries').delete().eq('report_id', reportId);
  await supabase.from('work_entries').insert(
    data.work.map((w, i) => ({
      ...w,
      report_id: reportId,
      user_id: userId,
      sort_order: i,
    })) as any
  );

  return report as unknown as DailyReport;
}
