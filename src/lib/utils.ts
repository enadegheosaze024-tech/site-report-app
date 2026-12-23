// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// clsx and tailwind-merge are used by cn to merge Tailwind classes safely.
// ClassValue is the type accepted by clsx.
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// -------------------------------------------------------------------
// Utilities
// -------------------------------------------------------------------
// cn merges any number of class values into a single Tailwind class string,
// resolving conflicts via tailwind-merge. Used throughout components.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

// -------------------------------------------------------------------
// Formatting
// -------------------------------------------------------------------
// formatCurrency renders a number (or null/undefined, treated as 0) as USD
// currency with exactly two fraction digits.
export function formatCurrency(value: number | null | undefined): string {
  const num = value ?? 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

// formatDate renders an ISO date string as a short locale date (e.g. "Dec 11, 2026").
// Returns '' for null/undefined input.
export function formatDate(isoString: string | null | undefined): string {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// -------------------------------------------------------------------
// Math Helpers
// -------------------------------------------------------------------
// zeroSafeSum sums an array of numbers, treating null/undefined as 0.
// Empty arrays and missing values always yield 0, never null — matching
// the zero-safe sums rule for totals across the app.
export function zeroSafeSum(values: (number | null | undefined)[]): number {
  return values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
}

// Format auth errors (rate limit friendly message, etc.)
export function formatAuthError(err: any): string {
  if (!err) return '';
  const msg = typeof err === 'string' ? err : err.message || String(err);
  const lower = msg.toLowerCase();
  if (
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('over_email_rate_limit') ||
    lower.includes('rate_limit')
  ) {
    return 'Too many email requests sent recently. Please wait a few minutes before trying again.';
  }
  return msg;
}
