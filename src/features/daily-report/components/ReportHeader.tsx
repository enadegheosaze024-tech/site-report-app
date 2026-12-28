import React, { useCallback, useEffect, useRef } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import { WEATHER_OPTIONS, WEATHER_VALUES } from '@/lib/constants';
import type { ReportFormData } from '../types';

const ReportHeaderSchema = z.object({
  report_no: z.string().min(1, 'Report number is required'),
  report_date: z.string().min(1, 'Report date is required'),
  weather: z.enum(WEATHER_VALUES),
});

type ReportHeaderForm = z.infer<typeof ReportHeaderSchema>;

interface ReportHeaderProps {
  data: ReportFormData;
  onChange: (partial: Partial<ReportHeaderForm>) => void;
  syncStatus: 'synced' | 'pending' | 'conflict';
  saving: boolean;
}

export const ReportHeader: React.FC<ReportHeaderProps> = ({
  data,
  onChange,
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
      report_no: data.report_no,
      report_date: data.report_date,
      weather: data.weather,
    },
  });

  React.useEffect(() => {
    isFirstLoad.current = true;
    reset({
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Report Header</h2>
          <p className="text-sm text-slate-500">Date, report number, and weather.</p>
        </div>
      </div>

      <form id="header-form" onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
          Header changes are saved locally and synced when you sign in.
        </span>
      </div>
    </section>
  );
};
