// Public Supabase settings. Both are safe in the browser: the URL is public
// and the publishable key only allows what Row Level Security allows.
// Secret keys (service role) must never be read here — server-only code only.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const hasSupabaseEnv = Boolean(supabaseUrl && supabasePublishableKey);
