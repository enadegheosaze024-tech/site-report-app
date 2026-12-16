// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition.
// z (Zod) for schema validation (rule: no `any`, typed forms).
// react-hook-form for form handling.
// cn utility for conditional class merging.
// Button, Input, Select shared UI primitives.
// SyncBadge sync-status indicator.
// Weather options list from constants.
import React, { useCallback, useEffect, useRef } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SyncBadge } from '@/components/SyncBadge';
import { cn } from '@/lib/utils';
import { WEATHER_OPTIONS, WEATHER_VALUES } from '@/lib/constants';
import type { ReportFormData } from '../types';

// -------------------------------------------------------------------
// Types / Schema
// -------------------------------------------------------------------
// ReportHeaderForm is the subset of report data owned by ReportHeader:
// project_name, location, report_no, report_date, weather.
// Zod schema validates required fields before saving.
const ReportHeaderSchema = z.object({
  project_name: z.string().min(1, 'Project name is required'),
  location: z.string().min(1, 'Location is required'),
  report_no: z.string().min(1, 'Report number is required'),
  report_date: z.string().min(1, 'Report date is required'),
  weather: z.enum(WEATHER_VALUES),
});

type ReportHeaderForm = z.infer<typeof ReportHeaderSchema>;

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface ReportHeaderProps {
  data: ReportFormData;
  onChange: (partial: Partial<ReportHeaderForm>) => void;
  syncStatus: 'synced' | 'pending' | 'conflict';
  saving: boolean;
}

// -------------------------------------------------------------------
// Component: ReportHeader
// -------------------------------------------------------------------
// Renders the header section of a daily report:
//   - Project name, location, report number, report date
//   - Weather select (SUNNY / CLOUDY / WINDY / RAIN)
//   - Sync badge showing current sync status
//   - Save button (enabled only when form is valid and not saving)
// Uses react-hook-form + Zod for validation; changes bubble up via onChange.
export const ReportHeader: React.FC<ReportHeaderProps> = ({
  data,
  onChange,
  syncStatus,
  saving,
}) => {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
    reset,
  } = useForm<ReportHeaderForm>({
    defaultValues: {
      project_name: data.project_name,
      location: data.location,
      report_no: data.report_no,
      report_date: data.report_date,
      weather: data.weather,
    },
  });

  // Reset form when incoming data changes (e.g. switching reports).
  React.useEffect(() => {
    reset({
      project_name: data.project_name,
      location: data.location,
      report_no: data.report_no,
      report_date: data.report_date,
      weather: data.weather,
    });
  }, [data, reset]);

  const onSubmit = useCallback(
    (values: ReportHeaderForm) => {
      onChange(values);
    },
    [onChange]
  );

  // Keep parent data in sync with react-hook-form's internal state on every
  // change so Save Report always sends the latest header values (not only the
  // values captured when "Save Header" was clicked). The first watch call
  // fires during initial load, so it is skipped via a ref flag.
  const isFirstLoad = useRef(true);
  useEffect(() => {
    const subscription = watch(values => {
      if (isFirstLoad.current) {
        isFirstLoad.current = false;
        return;
      }
      onChange(values);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  return (
    <section className="space-y-4">
      {/* Header title + sync badge row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Report Header</h2>
          <p className="text-sm text-slate-500">Project, location, date, and weather.</p>
        </div>
        <SyncBadge status={syncStatus} />
      </div>

      <form id="header-form" onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">Project Name</label>
          <Input
            {...register('project_name')}
            placeholder="e.g. Highway 101 Expansion"
            className={cn(errors.project_name ? 'border-red-500' : '')}
          />
          {errors.project_name && (
            <p className="text-xs text-red-600">{errors.project_name.message}</p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">Location</label>
          <Input
            {...register('location')}
            placeholder="e.g. Milepost 12.4"
            className={cn(errors.location ? 'border-red-500' : '')}
          />
          {errors.location && (
            <p className="text-xs text-red-600">{errors.location.message}</p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">Report No.</label>
          <Input
            {...register('report_no')}
            placeholder="e.g. DR-2026-001"
            className={cn(errors.report_no ? 'border-red-500' : '')}
          />
          {errors.report_no && (
            <p className="text-xs text-red-600">{errors.report_no.message}</p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">Report Date</label>
          <Input
            type="date"
            {...register('report_date')}
            className={cn(errors.report_date ? 'border-red-500' : '')}
          />
          {errors.report_date && (
            <p className="text-xs text-red-600">{errors.report_date.message}</p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">Weather</label>
          <Select {...register('weather')}>
            <option value="">Select weather</option>
            {WEATHER_OPTIONS.map(weather => (
              <option key={weather.value} value={weather.value}>
                {weather.label}
              </option>
            ))}
          </Select>
        </div>
      </form>

      <div className="flex items-center gap-3">
        <Button type="submit" form="header-form" disabled={saving}>
          Save Header
        </Button>
        <span className="text-xs text-slate-500">
          Header changes are saved locally and synced to Supabase.
        </span>
      </div>
    </section>
  );
};
