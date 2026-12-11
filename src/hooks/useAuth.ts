import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
  refreshSession: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  session: null,
  loading: true,

  signIn: async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    set({ user: data.user ?? null, session: data.session ?? null, loading: false });
    return { error: error ?? null };
  },

  signUp: async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });
    set({ user: data.user ?? null, session: data.session ?? null, loading: false });
    return { error: error ?? null };
  },

  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    set({ user: null, session: null, loading: false });
    return { error: error ?? null };
  },

  refreshSession: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (!error) {
      set({ session: data.session, user: data.session?.user ?? null, loading: false });
    }
  },
}));
