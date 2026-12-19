import "server-only";
import { redirect } from "next/navigation";
import { supabaseConfigured, supabaseServer } from "./supabase";
import { isShulifeAdmin } from "./supabase-admin";

/**
 * Guard for the Shulife admin console. Admins can see every school, so they must have
 * signed in with their authenticator (AAL2), like directors, heads and bursars.
 * Without Supabase (local development) the console is open.
 */
export async function requireAdmin(): Promise<{ id: string; email: string | null } | null> {
  if (!supabaseConfigured()) return null;
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user || !(await isShulifeAdmin(data.user.id))) redirect("/login/");
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect(aal?.nextLevel === "aal2" ? "/login/mfa/" : "/login/mfa/?enrol=1");
  return { id: data.user.id, email: data.user.email ?? null };
}
