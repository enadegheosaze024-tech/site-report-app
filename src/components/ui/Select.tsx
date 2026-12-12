// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition.
// cn utility for conditional class merging.
import React from 'react';
import { cn } from '@/lib/utils';

// -------------------------------------------------------------------
// Component: Select
// -------------------------------------------------------------------
// A reusable, high-contrast select dropdown.
// - Label is optional; when provided it's rendered above the select.
// - Disabled state shows reduced opacity.
// - min-h-[44px] touch target per mobile-first rule.
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const Select: React.FC<SelectProps> = ({ label, className, ...props }) => {
  return (
    <div className="w-full space-y-1">
      {label && (
        <label className="block text-xs font-medium text-slate-600">{label}</label>
      )}
      <select
        className={cn(
          'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900',
          'focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600',
          'disabled:bg-slate-100 disabled:text-slate-500 disabled:pointer-events-none',
          'appearance-none',
          'min-h-11',
          className
        )}
        {...props}
      />
    </div>
  );
};
