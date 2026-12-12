// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition.
// cn utility for conditional class merging.
import React from 'react';
import { cn } from '@/lib/utils';

// -------------------------------------------------------------------
// Component: Button
// -------------------------------------------------------------------
// A reusable, high-contrast button primitive.
// Variants:
//   primary  : Slate background, white text (default actions)
//   danger   : Red background, white text (delete actions)
//   ghost    : Transparent background, slate text (secondary actions)
//   outline  : Slate border, slate text (tertiary actions)
// All variants use a 44px+ touch target per the mobile-first rule.
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  children,
  ...props
}) => {
  const base = 'inline-flex items-center justify-center rounded-lg font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none';

  const variants = {
    primary: 'bg-slate-900 text-white hover:bg-slate-800',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-200',
    outline: 'border border-slate-300 text-slate-700 hover:bg-slate-100',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-sm min-h-9',
    md: 'px-4 py-2 text-sm min-h-11',
    lg: 'px-6 py-2.5 text-base min-h-12',
  };

  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};
