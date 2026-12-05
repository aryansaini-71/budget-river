import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Supabase client for code that runs in the browser ("use client" components).
export function createClient() {
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
