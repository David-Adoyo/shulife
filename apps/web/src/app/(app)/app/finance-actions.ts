"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { kes } from "@shulife/core";
import { cancelFinance, closeClaim, decideFinance, markRefundPaid, requestFinance, type FinanceKind } from "@shulife/db";
import { invalidate, school, UUID_RE, withDb, writeStep } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";

/**
 * Finance controls (§10.6–10.9). Requests come from finance staff; the director or head
 * approves; the database refuses an approval by the person who asked. Approval posts new
 * ledger entries, so the school is reloaded from Postgres afterwards.
 */
const text = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const back = (f: FormData, fallback: string) => {
  const to = text(f, "back", 200);
  return to.startsWith("/app/") ? to : fallback;
};
const go = (path: string, key: "error" | "done", value: string): never => redirect(`${path.split("#")[0]}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}${path.includes("#") ? `#${path.split("#")[1]}` : ""}`);
const KINDS: FinanceKind[] = ["waiver", "charge", "credit_apply", "refund", "reversal", "reallocate"];

/** Run a finance write under the school lock, then drop the cached copy so the next read sees it. */
async function write(fn: (s: Awaited<ReturnType<typeof school>>) => Promise<unknown>) {
  await writeStep(async (s) => {
    try {
      await fn(s);
    } finally {
      invalidate(s.org.id);
    }
  });
  revalidatePath("/app", "layout");
}

export async function requestFinanceAction(f: FormData) {
  const session = await getSession();
  const to = back(f, "/app/approvals/");
  if (!can.requestFinance(session.role)) go(to, "error", "Only finance staff, the head teacher or the director can ask for this.");
  const kind = text(f, "kind") as FinanceKind;
  if (!KINDS.includes(kind)) go(to, "error", "Choose what you are asking for.");
  const amount = ["reversal", "reallocate"].includes(kind) ? 0 : kes(text(f, "amount") || "0");
  const id = (k: string) => (UUID_RE.test(text(f, k, 64)) ? text(f, k, 64) : null);
  try {
    await write((s) => withDb((c) => requestFinance(c, s, actorId(session), { kind, amount, reason: text(f, "reason"), evidence: text(f, "evidence", 300) || null, learnerId: id("learner"), familyId: id("family"), paymentId: id("payment"), lineId: id("line"), feeItemId: id("feeItem") })));
  } catch (e) {
    go(to, "error", (e as Error).message);
  }
  go(to, "done", "requested");
}

export async function decideFinanceAction(f: FormData) {
  const session = await getSession();
  const to = back(f, "/app/approvals/");
  if (!can.approveFinance(session.role)) go(to, "error", "Only the director or head teacher can approve.");
  const id = text(f, "id", 64);
  const decision = text(f, "decision") === "reject" ? "reject" : "approve";
  try {
    await write((s) => withDb((c) => decideFinance(c, s, actorId(session), id, decision, text(f, "note") || null)));
  } catch (e) {
    go(to, "error", (e as Error).message);
  }
  go(to, "done", decision === "approve" ? "approved" : "rejected");
}

export async function cancelFinanceAction(f: FormData) {
  const session = await getSession();
  const to = back(f, "/app/approvals/");
  try {
    await write((s) => withDb((c) => cancelFinance(c, s.org.id, actorId(session), text(f, "id", 64))));
  } catch (e) {
    go(to, "error", (e as Error).message);
  }
  go(to, "done", "cancelled");
}

export async function refundPaidAction(f: FormData) {
  const session = await getSession();
  const to = back(f, "/app/approvals/?tab=refunds");
  if (!can.requestFinance(session.role)) go(to, "error", "Not allowed.");
  try {
    await write((s) => withDb((c) => markRefundPaid(c, s.org.id, actorId(session), text(f, "id", 64), text(f, "ref", 120))));
  } catch (e) {
    go(to, "error", (e as Error).message);
  }
  go(to, "done", "paid");
}

export async function closeClaimAction(f: FormData) {
  const session = await getSession();
  if (!can.review(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  try {
    await withDb((c) => closeClaim(c, s.org.id, actorId(session), text(f, "id", 64), text(f, "note")));
  } catch (e) {
    go("/app/review/", "error", (e as Error).message);
  }
  revalidatePath("/app", "layout");
  go("/app/review/", "done", "claim");
}
