// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// supabase is the typed Supabase client (anon key only).
// User / Session are Supabase JS types for typing the return shape.
import { supabase } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// UseSupabaseReturn describes what the hook exposes:
//   supabase : the typed Supabase client instance
//   user / session : current auth state (stubbed to null here)
//   loading : whether auth state is still resolving (hardcoded false)
export interface UseSupabaseReturn {
  supabase: typeof supabase;
  user: User | null;
  session: Session | null;
  loading: boolean;
}

// -------------------------------------------------------------------
// Hook
// -------------------------------------------------------------------
// useSupabase is a stub hook for Milestone 1. It returns the Supabase
// client plus placeholder auth state (user/session null, loading false).
// Real session tracking will be wired up in a later milestone.
export function useSupabase(): UseSupabaseReturn {
  const user: User | null = null;
  const session: Session | null = null;
  const loading = false;

  return {
    supabase,
    user,
    session,
    loading,
  };
}
