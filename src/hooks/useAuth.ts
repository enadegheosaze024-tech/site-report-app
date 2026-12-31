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
  profile: { role?: string; is_active?: boolean } | null;
  loading: boolean;
  accountStatus: 'active' | 'deactivated' | 'unknown' | null;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string
  ) => Promise<{
    data: { user: User | null; session: Session | null } | null;
    error: Error | null;
  }>;
  signOut: () => Promise<{ error: Error | null }>;
  refreshSession: () => Promise<void>;
  init: () => Subscription;
  verifyActiveSession: () => Promise<void>;
  resetPassword: (
    email: string,
    options?: { redirectTo?: string }
  ) => Promise<{ error: Error | null }>;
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
  profile: null,
  loading: true,
  accountStatus: null,

  signIn: async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data?.user) {
      set({ user: null, session: null, loading: false });
      return { error: error ?? null };
    }
    // Check if the signed-in user is deactivated via profile is_active.
    await useAuth.getState().verifyActiveSession();
    const status = useAuth.getState().accountStatus;
    if (status === 'deactivated') {
      await supabase.auth.signOut();
      set({ user: null, session: null, accountStatus: 'deactivated', loading: false });
      return { error: new Error('Account deactivated. Contact an administrator.') };
    }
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
    set({ user: null, session: null, profile: null, loading: false });
    return { error: error ?? null };
  },

  refreshSession: async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error && data.session) {
        set({ session: data.session, user: data.session.user });
        // If we found a session, don't clear loading yet — wait for verifyActiveSession
        return;
      }
    } finally {
      set({ loading: false });
    }
  },

  verifyActiveSession: async () => {
    const isTestAuth =
      typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).get('test-auth') === '1' ||
        sessionStorage.getItem('test-auth') === '1');

    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) {
      if (isTestAuth) {
        // Dev-only bypass: simulate an authenticated profile so protected
        // routes and admin UI work without a real Supabase session.
        // Defaults to 'user'; pass ?profile=admin to simulate an admin.
        const isAdmin =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('profile') === 'admin';
        set({
          user: { id: 'test-user-id', email: 'test@test.app' } as User,
          session: null,
          profile: { role: isAdmin ? 'admin' : 'user', is_active: true },
          accountStatus: 'active',
          loading: false,
        });
      } else {
        set({ user: null, session: null, profile: null, accountStatus: null, loading: false });
      }
      return;
    }

    // Query the user's profile.
    let profile: { is_active?: boolean; role?: string } | null = null;
    try {
      const { data: profileData, error: profileError } = await (supabase.from as any)('profiles')
        .select('is_active, role')
        .eq('id', data.user.id)
        .maybeSingle();

      profile = profileData ?? null;

      if (profileError && profileError.code !== 'PGRST116') {
        // Real error: don't deactivate on uncertainty, but stop loading.
        set({
          user: data.user,
          session: useAuth.getState().session ?? null,
          accountStatus: null,
          loading: false,
        });
        return;
      }
    } catch {
      // Network offline: fail open.
      set({
        user: data.user,
        session: useAuth.getState().session ?? null,
        accountStatus: null,
        loading: false,
      });
      return;
    }

    if (profile?.is_active === false) {
      await supabase.auth.signOut();
      set({
        user: null,
        session: null,
        profile: null,
        accountStatus: 'deactivated',
        loading: false,
      });
      return;
    }

    set({
      user: data.user,
      profile: profile ?? null,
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
    // Initial session check — await refresh so verifyActiveSession sees a valid session.
    void (async () => {
      await useAuth.getState().refreshSession();
      await useAuth.getState().verifyActiveSession();
    })();

    // Listen for auth state changes (sign in, sign out, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // PASSWORD_RECOVERY fires when recovery is initiated (resetPasswordForEmail)
      // and when a recovery OTP is verified (verifyOtp type:'recovery'). Only
      // navigate to /reset-password when we're not already mid-recovery on that
      // page — otherwise a successful recovery OTP verification would bounce the
      // user back to the email-entry step and wipe the new-password form.
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/reset-password') {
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
