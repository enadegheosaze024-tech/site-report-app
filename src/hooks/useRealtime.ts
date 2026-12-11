// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// supabase is the typed Supabase client (anon key only).
import { supabase } from '@/lib/supabase';

// -------------------------------------------------------------------
// Realtime Listener
// -------------------------------------------------------------------
// authListener wraps supabase.auth.onAuthStateChange so components can
// subscribe to auth state changes (sign in, sign out, token refresh,
// etc.) across tabs. It returns the subscription data and a null error.
// onAuthChange receives (event, session) from Supabase.
export const authListener = (
  onAuthChange: (event: string, session: any) => void,
): { data: any; error: Error | null } => {
  const { data } = supabase.auth.onAuthStateChange(onAuthChange);
  return { data, error: null };
};

export default { authListener };
