// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// create from zustand creates a small, reactive store for auth state.
// supabase is the typed Supabase client (anon key only).
// User / Session are Supabase JS types for typing the store shape.
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';
import type { Subscription } from '@supabase/supabase-js';

// -------------------------------------------------------------------
// Types / State
// -------------------------------------------------------------------
// AuthState describes the shape of the auth store:
//   user / session   : current Supabase user and session (null when signed out)
//   loading          : true while the initial session is being restored
//   signIn / signUp  : email/password auth actions
//   signOut          : sign out action
//   refreshSession   : re-reads the session from Supabase (used on app start)
interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ data: { user: User | null; session: Session | null } | null; error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
  refreshSession: () => Promise<void>;
  init: () => Subscription;
  resetPassword: (email: string, options?: { redirectTo?: string }) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  updateEmail: (email: string) => Promise<{ error: Error | null }>;
  reauthenticate: (email: string, password: string) => Promise<{ error: Error | null }>;
}

// -------------------------------------------------------------------
// Store (Zustand)
// -------------------------------------------------------------------
// The store starts with no user/session and loading=true.
// Each action calls Supabase, then updates the store with the result.
// All errors are captured and returned as { error } rather than thrown,
// so UI components can render them as friendly messages.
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
    if (data.session) {
      set({ user: data.user ?? null, session: data.session ?? null, loading: false });
    }
    return {
      data: data ? { user: data.user, session: data.session } : null,
      error: error ?? null,
    };
  },

  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    set({ user: null, session: null, loading: false });
    return { error: error ?? null };
  },

  refreshSession: async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error) {
        set({ session: data.session, user: data.session?.user ?? null });
      }
    } finally {
      set({ loading: false });
    }
  },

  resetPassword: async (email: string, options?: { redirectTo?: string }) => {
    const callOptions: { redirectTo?: string; captchaToken?: string } = {};
    if (options?.redirectTo !== undefined) {
      callOptions.redirectTo = options.redirectTo;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, callOptions);
    return { error: error ?? null };
  },

  updatePassword: async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error ?? null };
  },

  updateEmail: async (email: string) => {
    const { error } = await supabase.auth.updateUser({ email });
    return { error: error ?? null };
  },

  reauthenticate: async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) return { error: error ?? null };
    set({ user: data.user ?? null, session: data.session ?? null });
    return { error: null };
  },

  init: () => {
    // Initial session check
    useAuth.getState().refreshSession();

    // Listen for auth state changes (sign in, sign out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        window.location.href = '/reset-password';
      }
      set({ session, user: session?.user ?? null, loading: false });
    });

    return subscription;
  },
}));
