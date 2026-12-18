import "server-only";
import { cookies } from "next/headers";
import { familyLinksEnabled, parentCanSeeFamily } from "@shulife/db";
import { getPool, withDb } from "@/lib/db";
import { parentTokenKind, verifyParentToken } from "@/lib/session";
import { supabaseConfigured, supabaseServer } from "@/lib/supabase";

export type Parent = { id: string; email: string };

/**
 * The signed-in parent, if any. On the live site this is a Supabase user who proved their
 * email with a sign-in link. Without Supabase (local demo and tests) a `demo_parent` cookie
 * stands in; that path does not exist when Supabase is configured.
 */
export async function getParent(): Promise<Parent | null> {
  if (supabaseConfigured()) {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    return data.user?.email ? { id: data.user.id, email: data.user.email } : null;
  }
  const raw = (await cookies()).get("demo_parent")?.value;
  const [id, email] = raw ? decodeURIComponent(raw).split("|") : [];
  return id && email && /^[0-9a-f-]{36}$/.test(id) ? { id, email } : null;
}

/**
 * Who may open a family's hub with this token. Session tokens need the same parent signed in
 * with access still approved (so removing access works at once); older private links work
 * unless the school has switched them off.
 */
export async function familyAccess(token: string): Promise<string | null> {
  const familyId = verifyParentToken(token);
  if (!familyId) return null;
  if (!getPool()) return familyId; // offline demo: no accounts
  if (parentTokenKind(token) === "session") {
    const p = await getParent();
    if (!p) return null;
    return (await withDb((c) => parentCanSeeFamily(c, p.id, familyId))) ? familyId : null;
  }
  return (await withDb((c) => familyLinksEnabled(c, familyId))) === false ? null : familyId;
}
