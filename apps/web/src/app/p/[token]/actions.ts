"use server";

import { redirect } from "next/navigation";
import { acknowledgeNotice, createClaim, openEnquiry, parentReply, respondToEvent } from "@shulife/db";
import { kes } from "@shulife/core";
import { orgForFamily, school, withDb } from "@/lib/db";
import { verifyParentToken } from "@/lib/session";

/**
 * Parent actions from the Family Hub. Each one checks the signed family link again and
 * then only touches records belonging to that family in its own school.
 */
const text = (f: FormData, k: string, max = 4000) => String(f.get(k) ?? "").trim().slice(0, max);

async function family(f: FormData) {
  const token = text(f, "token", 600);
  const familyId = verifyParentToken(token);
  if (!familyId) redirect("/");
  const org = await orgForFamily(familyId);
  if (!org) redirect("/");
  const lang = text(f, "lang") === "sw" ? "sw" : "en";
  return { token, familyId, org, lang, back: (q: string) => `/p/${token}/?lang=${lang}&${q}` };
}

export async function acknowledgeAction(f: FormData) {
  const p = await family(f);
  const id = text(f, "noticeId", 64);
  const response = text(f, "response", 500) || null;
  let ok = true;
  try {
    await withDb((c) => acknowledgeNotice(c, p.org, p.familyId, id, response));
  } catch {
    ok = false;
  }
  redirect(p.back(`tab=updates&n=${id}${ok ? "&done=ack" : "&error=1"}`));
}

export async function rsvpAction(f: FormData) {
  const p = await family(f);
  const id = text(f, "eventId", 64);
  const r = text(f, "response");
  const response = r === "yes" || r === "no" || r === "maybe" ? r : null;
  let ok = Boolean(response);
  if (response) {
    try {
      await withDb((c) => respondToEvent(c, p.org, p.familyId, id, response));
    } catch {
      ok = false;
    }
  }
  redirect(p.back(`tab=calendar${ok ? "&done=rsvp" : "&error=1"}`));
}

export async function newEnquiryAction(f: FormData) {
  const p = await family(f);
  const tags = ["fees", "academic", "transport", "general", "other"];
  const tag = tags.includes(text(f, "tag")) ? text(f, "tag") : "general";
  const subject = text(f, "subject", 140);
  const body = text(f, "body");
  const author = text(f, "author", 80) || "Parent";
  if (subject.length < 3 || body.length < 3) redirect(p.back("tab=enquiries&new=1&error=short"));
  const id = await withDb((c) => openEnquiry(c, p.org, p.familyId, author, tag, subject, body));
  redirect(p.back(`tab=enquiries&t=${id}&done=sent`));
}

export async function replyAction(f: FormData) {
  const p = await family(f);
  const id = text(f, "threadId", 64);
  const body = text(f, "body");
  if (body.length < 2) redirect(p.back(`tab=enquiries&t=${id}&error=short`));
  let ok = true;
  try {
    await withDb((c) => parentReply(c, p.org, p.familyId, id, text(f, "author", 80) || "Parent", body));
  } catch {
    ok = false;
  }
  redirect(p.back(`tab=enquiries&t=${id}${ok ? "&done=sent" : "&error=1"}`));
}

/** "I've paid but it isn't showing": recorded for the school to check. */
export async function claimAction(f: FormData) {
  const p = await family(f);
  let amount = 0;
  try {
    amount = kes(text(f, "amount", 20) || "0");
  } catch {
    amount = 0;
  }
  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(text(f, "paidOn", 10)) ? text(f, "paidOn", 10) : null;
  let result = "error=claim";
  try {
    const s = await school(p.org);
    const r = await withDb((c) => createClaim(c, s, p.familyId, { ref: text(f, "ref", 40), amount, paidOn, note: text(f, "note", 500) || null }));
    result = r?.status === "matched" ? `done=claim_matched${r.receiptNo ? `&receipt=${encodeURIComponent(r.receiptNo)}` : ""}` : "done=claim";
  } catch (e) {
    const m = (e as Error).message;
    result = m === "too_many" ? "error=claims" : m === "amount" ? "error=amount" : "error=claim";
  }
  redirect(p.back(`tab=fees&${result}#claims`));
}
