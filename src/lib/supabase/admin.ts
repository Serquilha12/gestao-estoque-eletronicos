import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const defaultSupabaseUrl = 'https://cdfhnmjcbohmiwpnebln.supabase.co';

function getAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || defaultSupabaseUrl;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn(
      '[Supabase Admin] SUPABASE_SERVICE_ROLE_KEY não está configurada nos Secrets do ambiente.'
    );
  }

  return createClient(supabaseUrl, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getAdminClient();
    const value = (client as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === 'function' ? (value as Function).bind(client) : value;
  },
});
