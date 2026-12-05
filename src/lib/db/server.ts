import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { hasSupabaseEnv, supabasePublishableKey, supabaseUrl } from "./env";
import type { Database } from "./types";

// Supabase client for Server Components, Server Actions and Route Handlers.
// Create a new one per request — never store it in a module-level variable,
// or one user's session could leak into another user's request.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, which can't set cookies.
          // Safe to ignore: src/proxy.ts refreshes the session on each request.
        }
      },
    },
  });
}

/** The signed-in user's id and email, or null. Verifies the token. */
export async function getCurrentUser() {
  // Wait for a real request: checking the login token reads the clock
  // (expiry), which Next.js won't allow while pre-building a page.
  await connection();
  if (!hasSupabaseEnv) return null; // keys not set yet → treat as signed out
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? "" };
}
