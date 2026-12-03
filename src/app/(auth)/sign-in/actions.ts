"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { hasSupabaseEnv } from "@/lib/db/env";
import { createClient } from "@/lib/db/server";

export type SignInState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

const EmailSchema = z.email({ message: "Enter a valid email address." });

// A Server Action: a function that runs on the server but can be called
// straight from a form in the browser.
export async function sendMagicLink(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const parsed = EmailSchema.safeParse(email);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0].message, email };
  }

  if (!hasSupabaseEnv) {
    return { status: "error", message: "Sign-in isn't set up yet.", email };
  }

  // Supabase only follows links to URLs on its allow-list
  // (Dashboard → Authentication → URL Configuration), so a forged Origin
  // header can't redirect the email link elsewhere.
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      emailRedirectTo: origin ? `${origin}/auth/confirm?next=/river` : undefined,
    },
  });

  if (error) {
    // Don't echo Supabase's internal message; keep it generic.
    return {
      status: "error",
      message:
        error.status === 429
          ? "Too many sign-in emails were sent recently. Please try again later (it can take up to an hour)."
          : "We couldn't send the link. Please try again.",
      email,
    };
  }
  return { status: "sent", email: parsed.data };
}
