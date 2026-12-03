// Two throwaway users (A and B) on the hosted dev project for RLS tests.
// Created with the secret key (no emails sent), deleted afterwards; deleting a
// user cascades to all of their rows.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";

export const hasDbEnv = Boolean(url && publishable && secret);

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = () => createClient(url, secret, noSession);
export const anon = () => createClient(url, publishable, noSession);

export interface TestUser {
  id: string;
  client: SupabaseClient;
}

export async function createTestUser(label: string): Promise<TestUser> {
  const email = `rls-${label}-${randomUUID()}@example.com`;
  const password = randomBytes(24).toString("base64url"); // never stored
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  const client = createClient(url, publishable, noSession);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, client };
}

export async function deleteTestUser(user: TestUser | undefined) {
  if (user) await admin().auth.admin.deleteUser(user.id);
}
