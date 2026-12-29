import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

const missingConfigurationMessage =
  'Backend setup required: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) to .env, then apply the Supabase migrations.';

let client: SupabaseClient | null = null;
let initializationError = '';

// Keep the UI usable when environment variables are missing or malformed. A
// bad backend configuration should produce a setup message, not a white screen.
if (url && key) {
  try {
    client = createClient(url, key, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  } catch (error) {
    initializationError = error instanceof Error ? error.message : 'The Supabase client could not be initialized.';
  }
}

export const supabase: SupabaseClient | null = client;
export const isSupabaseConfigured = Boolean(client);
export const supabaseSetupMessage = initializationError
  ? `Supabase configuration is invalid: ${initializationError}`
  : missingConfigurationMessage;
