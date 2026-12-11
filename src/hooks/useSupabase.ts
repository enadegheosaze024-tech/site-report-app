import { supabase } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';

export interface UseSupabaseReturn {
  supabase: typeof supabase;
  user: User | null;
  session: Session | null;
  loading: boolean;
}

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
