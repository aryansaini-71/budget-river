import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { createClient } from "@/lib/db/server";
import { safeNextPath } from "@/lib/safe-next";

// The magic link in the sign-in email lands here.
// Supports both link styles Supabase can send:
//  - ?token_hash=…&type=email  (works even if the link opens in another browser,
//    e.g. the phone's mail app; needs the custom email template — see docs/07)
//  - ?code=…                   (default template; must open in the same browser)
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  const supabase = await createClient();

  let failure = "missing token_hash/type or code";
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(next);
    failure = `verifyOtp: ${error.code ?? error.status} ${error.message}`;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect(next);
    failure = `exchangeCodeForSession: ${error.code ?? error.status} ${error.message}`;
  }

  // Server log only: the error code, never the email or token.
  console.error(`[auth/confirm] sign-in link failed — ${failure}`);
  redirect("/auth/error");
}
