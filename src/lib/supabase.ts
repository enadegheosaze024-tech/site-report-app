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
// Throws a clear error if either env variable is missing.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables. See .env.example',
  );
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
});
