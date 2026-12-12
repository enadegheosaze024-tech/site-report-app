// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React for component definition.
// Check, RefreshCw, AlertTriangle icons from lucide-react.
// cn utility for conditional class merging.
import React from 'react';
import { Check, RefreshCw, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// Props for SyncBadge:
//   status   : 'synced' | 'pending' | 'conflict'
//   className: optional additional CSS classes
interface SyncBadgeProps {
  status: 'synced' | 'pending' | 'conflict';
  className?: string;
}

// -------------------------------------------------------------------
// Component: SyncBadge
// -------------------------------------------------------------------
// Renders a small, high-contrast indicator of a record's sync state.
//   synced   : Green check mark (✓)
//   pending  : Blue spinning refresh icon (⟳)
//   conflict : Red warning triangle (⚠)
// Optimized for mobile touch-targets and desktop legibility.
export const SyncBadge: React.FC<SyncBadgeProps> = ({ status, className }) => {
  const configs = {
    synced: {
      icon: Check,
      color: 'text-green-600 bg-green-50 border-green-200',
      label: 'Synced',
    },
    pending: {
      icon: RefreshCw,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
      label: 'Syncing',
      animate: 'animate-spin',
    },
    conflict: {
      icon: AlertTriangle,
      color: 'text-red-600 bg-red-50 border-red-200',
      label: 'Conflict',
    },
  };

  const config = configs[status];
  const Icon = config.icon;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-1 rounded-full border text-xs font-medium',
        config.color,
        className
      )}
      title={config.label}
    >
      <Icon className={cn('w-3 h-3', 'animate' in config && config.animate)} />
      <span className="sr-only sm:not-sr-only">{config.label}</span>
    </div>
  );
};
