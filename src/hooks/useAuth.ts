// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// create from zustand creates a small, reactive store for auth state.
// supabase is the typed Supabase client (anon key only).
// User / Session are Supabase JS types for typing the store shape.
import { create } from 'zustand';
import { supabase, registerRevocationChecker } from '@/lib/supabase';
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
  accountStatus: 'active' | 'deactivated' | 'unknown' | null;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ data: { user: User | null; session: Session | null } | null; error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
  refreshSession: () => Promise<void>;
  init: () => Subscription;
  verifyActiveSession: () => Promise<void>;
  resetPassword: (email: string, options?: { redirectTo?: string }) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  updateEmail: (email: string) => Promise<{ error: Error | null }>;
  reauthenticate: (email: string, password: string) => Promise<{ error: Error | null }>;
  deleteMyAccount: () => Promise<{ error: Error | null }>;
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
  accountStatus: null,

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
    // Auto-create a public.profiles row for new users (role='user', is_active=true).
    if (data?.user && !error) {
      try {
        // ensure_profile_for_user is added by migration 0002; cast to any since the
        // local Database type may not yet include it.
        await (supabase.rpc as any)('ensure_profile_for_user', { p_user_id: data.user.id });
      } catch {
        // Best-effort: profile creation should not block signup.
      }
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

  verifyActiveSession: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) {
      set({ user: null, session: null, accountStatus: null, loading: false });
      return;
    }

    // Query the user's profile. Fail open: if the table is missing, the row
    // isn't found yet, or the fetch is offline/mocked, fall back to the
    // standard Supabase Auth state rather than deactivating the account.
    let profile: { is_active?: boolean } | null = null;
    try {
      const { data: profileData, error: profileError } = await (supabase.from as any)('public.profiles')
        .select('is_active, role')
        .eq('id', data.user.id)
        .maybeSingle();

      profile = profileData ?? null;

      // Only deactivate when the profile explicitly says is_active = false.
      // Missing row / missing table / transient errors fail open.
      if (profileError && profileError.code !== 'PGRST116') {
        // Real error other than "no rows found": don't deactivate on uncertainty.
        set({ user: data.user, session: useAuth.getState().session ?? null, accountStatus: null, loading: false });
        return;
      }
    } catch {
      // Network offline / unreachable: fail open, keep standard auth state.
      set({ user: data.user, session: useAuth.getState().session ?? null, accountStatus: null, loading: false });
      return;
    }

    if (profile?.is_active === false) {
      // User is deactivated: sign out cleanly.
      // Do NOT clear IndexedDB report-drafts — offline drafts are preserved.
      await supabase.auth.signOut();
      set({ user: null, session: null, accountStatus: 'deactivated', loading: false });
      return;
    }

    set({
      user: data.user,
      session: useAuth.getState().session ?? null,
      accountStatus: 'active',
      loading: false,
    });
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

  deleteMyAccount: async () => {
    const { error } = await supabase.rpc('delete_my_account');
    return { error: error ?? null };
  },

  init: () => {
    // Initial session check
    useAuth.getState().refreshSession();
    useAuth.getState().verifyActiveSession();

    // Listen for auth state changes (sign in, sign out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        window.location.href = '/reset-password';
      }
      set({ session, user: session?.user ?? null, loading: false });
    });

    // Re-verify session when the tab becomes visible or the browser comes back online.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        useAuth.getState().verifyActiveSession();
      }
    };
    const handleOnline = () => {
      useAuth.getState().verifyActiveSession();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('online', handleOnline);
    }

    return {
      ...subscription,
      unsubscribe: () => {
        subscription.unsubscribe();
        if (typeof window !== 'undefined') {
          window.removeEventListener('visibilitychange', handleVisibilityChange);
          window.removeEventListener('online', handleOnline);
        }
      },
    };
  },
}));

// Register the revocation checker with the Supabase client so 401/403 responses
// trigger verifyActiveSession (e.g. after an admin deactivates the user).
registerRevocationChecker(useAuth.getState().verifyActiveSession);
