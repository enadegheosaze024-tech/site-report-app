import { supabase } from '@/lib/supabase';

export const authListener = (
  onAuthChange: (event: string, session: any) => void,
): { data: any; error: Error | null } => {
  const { data } = supabase.auth.onAuthStateChange(onAuthChange);
  return { data, error: null };
};

export default { authListener };
