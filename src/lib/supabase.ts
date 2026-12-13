import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface SupabaseConnectionStatus {
  configured: boolean;
  connected: boolean;
  url: string | null;
  authReachable: boolean;
  schemaReady: boolean;
  message: string;
}

export async function testSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  if (!supabase || !supabaseUrl) {
    return {
      configured: false,
      connected: false,
      url: null,
      authReachable: false,
      schemaReady: false,
      message: 'Supabase environment variables are not configured.',
    };
  }

  const { error: authError } = await supabase.auth.getSession();
  const { error: tableError } = await supabase.from('organizations').select('id').limit(1);

  const authReachable = !authError;
  const schemaReady = !tableError;

  return {
    configured: true,
    connected: authReachable,
    url: supabaseUrl,
    authReachable,
    schemaReady,
    message: !authReachable
      ? `Auth connection failed: ${authError.message}`
      : schemaReady
        ? 'Connected to Supabase Auth and database schema.'
        : `Connected to Supabase project (${tableError.message}). Database tables have not been created yet.`,
  };
}
