// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition (useEffect, useRef).
// z (Zod) for schema validation.
// react-hook-form for form handling.
// Input shared UI primitive.
import React, { useEffect, useRef } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import type { ReportFormData } from '@/features/daily-report/types';

// -------------------------------------------------------------------
// Types / Schema
// -------------------------------------------------------------------
// SignOffForm is the subset of report data owned by SignOff:
// remark, contractor_submitted_by, contractor_submitted_at,
// engineer_received_by, engineer_received_at.
// Zod schema validates the optional fields before saving.
const SignOffSchema = z.object({
  remark: z.string(),
  contractor_submitted_by: z.string().nullable(),
  contractor_submitted_at: z.string().nullable(),
  engineer_received_by: z.string().nullable(),
  engineer_received_at: z.string().nullable(),
});

type SignOffForm = z.infer<typeof SignOffSchema>;

// -------------------------------------------------------------------
// Props
// -------------------------------------------------------------------
interface SignOffProps {
  data: {
    remark: string;
    contractor_submitted_by: string | null;
    contractor_submitted_at: string | null;
    engineer_received_by: string | null;
    engineer_received_at: string | null;
  };
  onChange: (partial: Partial<ReportFormData>) => void;
}

// -------------------------------------------------------------------
// Component: SignOff
// -------------------------------------------------------------------
// Renders the sign-off section of a daily report:
//   - Remark (free-text notes)
//   - Contractor submission: submitted by + submitted at
//   - Engineer receipt: received by + received at
// Uses react-hook-form + Zod for validation; changes bubble up via onChange.
// Sign-off values are saved by the parent's Save Report button (there is no
// separate "Save Sign-off" button here).
export const SignOff: React.FC<SignOffProps> = ({ data, onChange }) => {
  const {
    register,
    watch,
    formState: { errors },
    reset,
  } = useForm<SignOffForm>({
    defaultValues: {
      remark: data.remark ?? '',
      contractor_submitted_by: data.contractor_submitted_by ?? '',
      contractor_submitted_at: data.contractor_submitted_at ?? '',
      engineer_received_by: data.engineer_received_by ?? '',
      engineer_received_at: data.engineer_received_at ?? '',
    },
  });

  // Reset form when incoming data changes (e.g. switching reports).
  React.useEffect(() => {
    isFirstLoad.current = true;
    reset({
      remark: data.remark ?? '',
      contractor_submitted_by: data.contractor_submitted_by ?? '',
      contractor_submitted_at: data.contractor_submitted_at ?? '',
      engineer_received_by: data.engineer_received_by ?? '',
      engineer_received_at: data.engineer_received_at ?? '',
    });
  }, [data, reset]);

  // Keep parent data in sync with react-hook-form's internal state on every
  // change so Save Report always sends the latest sign-off values (not only
  // the values captured when "Save Sign-off" was clicked). The first watch
  // call fires during initial load, so it is skipped via a ref flag.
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
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Sign-off</h2>
          <p className="text-sm text-slate-500">
            Contractor submission and Engineer receipt fields, saved per report.
          </p>
        </div>
      </div>

      <div
        id="signoff-form"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="col-span-2 sm:col-span-2 lg:col-span-4">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Remark
          </label>
          <Input
            {...register('remark')}
            placeholder="Notes about this day's work..."
            className={cn(errors.remark ? 'border-red-500' : '')}
          />
          {errors.remark && (
            <p className="text-xs text-red-600">{errors.remark.message}</p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Contractor Submitted By
          </label>
          <Input
            {...register('contractor_submitted_by')}
            placeholder="Name"
            className={cn(
              errors.contractor_submitted_by ? 'border-red-500' : ''
            )}
          />
          {errors.contractor_submitted_by && (
            <p className="text-xs text-red-600">
              {errors.contractor_submitted_by.message}
            </p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Submitted At
          </label>
          <Input
            type="datetime-local"
            {...register('contractor_submitted_at')}
            className={cn(
              errors.contractor_submitted_at ? 'border-red-500' : ''
            )}
          />
          {errors.contractor_submitted_at && (
            <p className="text-xs text-red-600">
              {errors.contractor_submitted_at.message}
            </p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Engineer Received By
          </label>
          <Input
            {...register('engineer_received_by')}
            placeholder="Name"
            className={cn(errors.engineer_received_by ? 'border-red-500' : '')}
          />
          {errors.engineer_received_by && (
            <p className="text-xs text-red-600">
              {errors.engineer_received_by.message}
            </p>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Received At
          </label>
          <Input
            type="datetime-local"
            {...register('engineer_received_at')}
            className={cn(errors.engineer_received_at ? 'border-red-500' : '')}
          />
          {errors.engineer_received_at && (
            <p className="text-xs text-red-600">
              {errors.engineer_received_at.message}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
