"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { decideParentLink, revokeParentLink, setGuardianEmail, setParentSettings } from "@shulife/db";
import { school, withDb } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";

/** Parent access decisions (§5.1, §3.7). Every change is recorded in parent_link_events. */
const text = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const go = (tab: string, key: "error" | "done", v: string): never => redirect(`/app/parents/?tab=${tab}&${key}=${encodeURIComponent(v)}`);

export async function decideParentAction(f: FormData) {
  const session = await getSession();
  if (!can.approveParents(session.role)) go("waiting", "error", "Only the director, head teacher or front office can decide parent access.");
  const s = await school(session.orgId);
  const decision = text(f, "decision") === "approve" ? "approve" : "reject";
  try {
    await withDb((c) => decideParentLink(c, s.org.id, actorId(session), text(f, "id", 64), { decision, note: text(f, "note") || null, admission: text(f, "admission", 30) || null }));
  } catch (e) {
    go("waiting", "error", (e as Error).message);
  }
  revalidatePath("/app", "layout");
  go("waiting", "done", decision === "approve" ? "approved" : "rejected");
}

export async function revokeParentAction(f: FormData) {
  const session = await getSession();
  if (!can.approveParents(session.role)) go("access", "error", "Not allowed.");
  const s = await school(session.orgId);
  try {
    await withDb((c) => revokeParentLink(c, s.org.id, actorId(session), text(f, "id", 64), text(f, "reason")));
  } catch (e) {
    go("access", "error", (e as Error).message);
  }
  go("access", "done", "revoked");
}

export async function parentSettingsAction(f: FormData) {
  const session = await getSession();
  if (!can.settings(session.role)) go("settings", "error", "Only the director can change these settings.");
  const s = await school(session.orgId);
  await withDb((c) => setParentSettings(c, s.org.id, { autoLink: f.get("autoLink") === "on", familyLinks: f.get("familyLinks") === "on" }));
  go("settings", "done", "settings");
}

export async function guardianEmailAction(f: FormData) {
  const session = await getSession();
  const back = `/app/families/${text(f, "family", 64)}/`;
  if (!can.parentAccess(session.role)) redirect(`${back}?error=${encodeURIComponent("Not allowed.")}`);
  const s = await school(session.orgId);
  try {
    await withDb((c) => setGuardianEmail(c, s.org.id, text(f, "guardian", 64), text(f, "email", 200) || null));
  } catch (e) {
    redirect(`${back}?error=${encodeURIComponent((e as Error).message)}`);
  }
  redirect(`${back}?done=email`);
}
