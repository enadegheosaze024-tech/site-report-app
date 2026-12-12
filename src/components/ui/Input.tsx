// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition.
// cn utility for conditional class merging.
import React from 'react';
import { cn } from '@/lib/utils';

// -------------------------------------------------------------------
// Component: Input
// -------------------------------------------------------------------
// A reusable, high-contrast text input.
// - Underline-style focus ring (blue) with slate border default.
// - Disabled state shows reduced opacity.
// - Label is optional; when provided it's rendered above the input.
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input: React.FC<InputProps> = ({ label, className, ...props }) => {
  return (
    <div className="w-full space-y-1">
      {label && (
        <label className="block text-xs font-medium text-slate-600">{label}</label>
      )}
      <input
        className={cn(
          'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400',
          'focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600',
          'disabled:bg-slate-100 disabled:text-slate-500 disabled:pointer-events-none',
          'min-h-11',
          className
        )}
        {...props}
      />
    </div>
  );
};
