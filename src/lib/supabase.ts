// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// createClient builds a typed Supabase client.
// Database is the project-wide database type interface (see lib/types.ts).
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types';

// -------------------------------------------------------------------
// Configuration / Supabase Client
// -------------------------------------------------------------------
// Reads the Supabase URL and anon key from Vite env variables.
// Only the anon key is used in the frontend — never a service role key.
// Note: we use placeholder fallbacks instead of throwing at module load so
// the app boots even when env vars are empty (e.g. CI without secrets).
// API calls fail naturally if the config is absent — tests mock endpoints,
// and production always has real values.
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://placeholder.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'placeholder-key';

// -------------------------------------------------------------------
// Revocation checker callback (registered by useAuth.ts to avoid circular import)
// -------------------------------------------------------------------
// When a Supabase REST/auth response returns 401 or 403, the registered
// checker (verifyActiveSession in useAuth.ts) re-validates the session
// against public.profiles.is_active so revoked/deactivated users are
// signed out promptly. A re-entrancy guard prevents infinite loops.
let revocationChecker: (() => Promise<void>) | null = null;
let isCheckingRevocation = false;

export function registerRevocationChecker(fn: () => Promise<void>) {
  revocationChecker = fn;
}

// Capture the native fetch before we override global.fetch so the
// revocation wrapper can delegate to the real implementation.
const originalFetch = globalThis.fetch.bind(globalThis);

async function revocationAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const response = await originalFetch(input, init);

  // Skip triggering revocation checks for the check itself or auth user calls
  // to avoid recursive loops and redundant traffic.
  const isAuthOrProfile = url.includes('/auth/v1/user') || url.includes('/rest/v1/profiles');

  if (
    (response.status === 401 || response.status === 403) &&
    revocationChecker &&
    !isCheckingRevocation &&
    !isAuthOrProfile
  ) {
    isCheckingRevocation = true;
    try {
      await revocationChecker();
    } finally {
      isCheckingRevocation = false;
    }
  }
  return response;
}

// -------------------------------------------------------------------
// Supabase Client (exported)
// -------------------------------------------------------------------
// Typed Supabase client with session persistence and auto-refresh enabled.
// Exported for use by hooks, pages, and data modules across the app.
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: revocationAwareFetch,
  },
});
