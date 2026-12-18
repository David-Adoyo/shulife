import "server-only";
import { school } from "@/lib/db";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";

import { redirect } from "next/navigation";
import { supabaseConfigured, supabaseServer } from "./supabase";
import { isShulifeAdmin, membershipsFor } from "./supabase-admin";

/** The demo class teacher teaches Grade 4 East at Ruiru (looked up, so it works with database ids too). */
async function teacherStreams() {
  const s = await school();
  const rui = s.campuses.find((c) => c.code === "RUI");
  return s.streams.filter((st) => st.campusId === rui?.id && st.gradeCode === "G4" && st.name === "East").map((st) => st.id);
}

/**
 * Demo session. Production uses Supabase Auth (email + password + TOTP) and
 * memberships; here a cookie picks the role so every view can be tried. The
 * permission rules below mirror the Postgres RLS policies (packages/db).
 */
export type Role = "director" | "head" | "bursar" | "front_office" | "class_teacher";

export const ROLES: { id: Role; label: string; who: string }[] = [
  { id: "director", label: "Director", who: "Wanjiku Kamau" },
  { id: "head", label: "Head teacher", who: "Peter Mwangi" },
  { id: "bursar", label: "Bursar", who: "Priya Shah" },
  { id: "front_office", label: "Front office", who: "Grace Achieng" },
  { id: "class_teacher", label: "Class teacher", who: "Joseph Otieno · Grade 4 East" },
];

export type Session = { role: Role; name: string; campusId: string | null; streamIds: string[]; userId?: string; orgId?: string; schools?: { id: string; name: string }[] };

const MFA_ROLES: Role[] = ["director", "head", "bursar"];

/**
 * With Supabase configured: the signed-in user's membership decides role and scope,
 * and director, head and bursar roles must have passed TOTP (AAL2) (§13).
 */
async function supabaseSession(): Promise<Session> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login/");
  const all = await membershipsFor(data.user.id);
  const preferred = (await cookies()).get("shulife_org")?.value;
  const m = all.find((x) => x.org_id === preferred) ?? all[0];
  if (!m) redirect((await isShulifeAdmin(data.user.id)) ? "/admin/" : "/login/?error=no-access");
  const rows = [m];
  const role = rows[0].role as Role;
  if (MFA_ROLES.includes(role)) {
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== "aal2") redirect("/login/mfa/");
  }
  const c = await cookies();
  const campus = c.get("demo_campus")?.value;
  const allowed: string[] | null = rows[0].campus_ids;
  return {
    role,
    name: (data.user.user_metadata?.full_name as string) ?? data.user.email ?? "Staff",
    campusId: allowed?.length === 1 ? allowed[0] : campus && campus !== "all" && (!allowed || allowed.includes(campus)) ? campus : null,
    streamIds: rows[0].stream_ids ?? [],
    userId: data.user.id,
    orgId: rows[0].org_id,
    schools: [...new Map(all.map((x) => [x.org_id as string, { id: x.org_id as string, name: x.orgName }])).values()],
  };
}

export async function getSession(): Promise<Session> {
  if (supabaseConfigured()) return supabaseSession();
  const c = await cookies();
  const role = (ROLES.find((r) => r.id === c.get("demo_role")?.value)?.id ?? "director") as Role;
  const campus = c.get("demo_campus")?.value;
  return {
    role,
    name: ROLES.find((r) => r.id === role)!.who,
    campusId: campus && campus !== "all" ? campus : null,
    streamIds: role === "class_teacher" ? await teacherStreams() : [],
  };
}

/** What each role may do (§2). The UI hides what a role cannot do — no dead buttons. */
export const can = {
  seeMoney: (r: Role) => r !== "class_teacher",
  editFees: (r: Role) => r === "director" || r === "bursar",
  review: (r: Role) => r === "director" || r === "bursar",
  manualReceipt: (r: Role) => r === "director" || r === "bursar",
  sendNotice: (r: Role) => r !== "bursar",
  approveWaiver: (r: Role) => r === "director" || r === "head",
  reports: (r: Role) => r === "director" || r === "head" || r === "bursar",
  settings: (r: Role) => r === "director",
  approveNotice: (r: Role) => r === "director" || r === "head",
  manageEvents: (r: Role) => r === "director" || r === "head" || r === "front_office",
  enquiries: (r: Role) => r === "director" || r === "head" || r === "bursar" || r === "front_office",
  /** Academic records: not finance or front-office staff (§3.3–3.5). */
  academics: (r: Role) => r === "director" || r === "head" || r === "class_teacher",
  manageAcademics: (r: Role) => r === "director" || r === "head",
  attendance: (r: Role) => r === "director" || r === "head" || r === "class_teacher",
  /** Document Intelligence (§9): class teachers upload for their own classes; director or head approve. */
  documents: (r: Role) => r === "director" || r === "head" || r === "class_teacher",
  approveDocuments: (r: Role) => r === "director" || r === "head",
  /** Finance controls (§10.9): finance staff ask, the director or head approve; never the same person. */
  requestFinance: (r: Role) => r === "director" || r === "head" || r === "bursar",
  approveFinance: (r: Role) => r === "director" || r === "head",
  /** Parent access (§5.1, §3.7): the office sees requests; director, head or front office decide. */
  parentAccess: (r: Role) => r === "director" || r === "head" || r === "bursar" || r === "front_office",
  approveParents: (r: Role) => r === "director" || r === "head" || r === "front_office",
};

/* ---------- Parent links: signed, expiring, no password (§4.5) ---------- */

const SECRET = process.env.PARENT_TOKEN_SECRET ?? "demo-only-secret-change-me";

/**
 * A signed family link. `session` links are minted for a signed-in parent and only work
 * while that parent is signed in and still has access; plain links are the older private
 * links a school sends, which each school can switch off.
 */
export function signParentToken(familyId: string, ttlDays = 30, now = Date.now(), kind: "link" | "session" = "link") {
  const exp = Math.floor(now / 1000) + ttlDays * 86_400;
  const body = kind === "session" ? `${familyId}.${exp}.s` : `${familyId}.${exp}`;
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${Buffer.from(body).toString("base64url")}.${sig}`;
}

export function verifyParentToken(token: string, now = Date.now()): string | null {
  const [b, sig] = token.split(".");
  if (!b || !sig) return null;
  const body = Buffer.from(b, "base64url").toString();
  const expected = createHmac("sha256", SECRET).update(body).digest("base64url");
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const [familyId, exp] = body.split(".");
  if (!familyId || Number(exp) * 1000 < now) return null;
  return familyId;
}

export function parentTokenKind(token: string): "link" | "session" {
  const body = Buffer.from(token.split(".")[0] ?? "", "base64url").toString();
  return body.split(".")[2] === "s" ? "session" : "link";
}

/**
 * The id recorded as the actor on changes. Signed-in staff use their user id; the demo
 * (no sign-in) uses a fixed id per role, so "someone else must approve" still works there.
 */
export function actorId(session: Session): string {
  if (session.userId) return session.userId;
  const n = ROLES.findIndex((r) => r.id === session.role) + 1;
  return `00000000-0000-4000-a000-0000000001${String(n).padStart(2, "0")}`;
}
