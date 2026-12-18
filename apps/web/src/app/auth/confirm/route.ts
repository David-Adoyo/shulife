import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase";

/**
 * Links in Supabase emails land here and become a session. Shulife's own templates send a
 * token_hash; Supabase's default template (used until custom SMTP is on) goes through
 * Supabase first and arrives with a one-time ?code= for the browser that asked for it.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  // Only same-site paths ("/family/"), never "//elsewhere.example".
  const next = url.searchParams.get("next") ?? (type === "invite" || type === "recovery" ? "/login/set-password/" : "/app/");
  const safe = /^\/(?![\/\\])/.test(next) ? next : "/app/";
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safe, url.origin));
  }
  if (token_hash && type) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.verifyOtp({ type, token_hash });
    if (!error) return NextResponse.redirect(new URL(safe, url.origin));
  }
  return NextResponse.redirect(new URL(next.startsWith("/family") ? "/family/sign-in/?error=link" : "/login/?error=link", url.origin));
}
