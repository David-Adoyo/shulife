"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cancelParentLink, normaliseEmail, parentCanSeeFamily, requestParentLink } from "@shulife/db";
import { withDb } from "@/lib/db";
import { getParent } from "@/lib/parent";
import { signParentToken } from "@/lib/session";
import { supabaseConfigured, supabaseServer } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";

const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const lang = (f: FormData) => (text(f, "lang") === "sw" ? "sw" : "en");

/**
 * Sends a one-time sign-in link. The answer is the same whether or not the address is known,
 * so this can't be used to find out who has an account. A new address gets an account that
 * can do nothing until a school links it to a family.
 */
export async function sendSignInLink(f: FormData) {
  const l = lang(f);
  const email = normaliseEmail(text(f, "email", 200));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`/family/sign-in/?lang=${l}&error=email`);
  if (!supabaseConfigured()) redirect(`/family/sign-in/?lang=${l}&error=offline`);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const admin = supabaseAdmin();
  if (admin) {
    // Sign-up is closed to the public (staff are invited), so parents' accounts are made here.
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { kind: "parent" } });
    if (error && !/already|registered|exists/i.test(error.message)) console.error("parent account create failed", error.message);
  }
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirm/?next=/family/` } });
  if (error) {
    console.error("parent sign-in link failed", error.message);
    if (/rate|limit|seconds/i.test(error.message)) redirect(`/family/sign-in/?lang=${l}&error=busy`);
  }
  redirect(`/family/sign-in/?lang=${l}&sent=1`);
}

export async function signOutParent(f: FormData) {
  if (supabaseConfigured()) await (await supabaseServer()).auth.signOut();
  else (await cookies()).delete("demo_parent");
  redirect(`/family/sign-in/?lang=${lang(f)}`);
}

async function parent(f: FormData) {
  const p = await getParent();
  if (!p) redirect(`/family/sign-in/?lang=${lang(f)}`);
  return p;
}

export async function requestLinkAction(f: FormData) {
  const p = await parent(f);
  const l = lang(f);
  let result = "pending";
  try {
    const r = await withDb((c) =>
      requestParentLink(c, p.id, p.email, { orgId: text(f, "school", 64), admission: text(f, "admission", 30), firstName: text(f, "firstName", 60), relationship: text(f, "relationship", 40), phone: text(f, "phone", 20) || null }),
    );
    result = r?.status ?? "pending";
  } catch (e) {
    const m = (e as Error).message;
    redirect(`/family/?lang=${l}&error=${["too_many", "admission", "name", "relationship", "school"].includes(m) ? m : "request"}#add`);
  }
  redirect(`/family/?lang=${l}&done=${result}`);
}

export async function cancelLinkAction(f: FormData) {
  const p = await parent(f);
  await withDb((c) => cancelParentLink(c, p.id, text(f, "id", 64))).catch(() => undefined);
  redirect(`/family/?lang=${lang(f)}&done=cancelled`);
}

/** Opens a family's hub with a short-lived link that only works while this parent is signed in. */
export async function openFamilyAction(f: FormData) {
  const p = await parent(f);
  const familyId = text(f, "family", 64);
  if (!(await withDb((c) => parentCanSeeFamily(c, p.id, familyId)))) redirect(`/family/?lang=${lang(f)}`);
  redirect(`/p/${signParentToken(familyId, 1, Date.now(), "session")}/?lang=${lang(f)}`);
}
