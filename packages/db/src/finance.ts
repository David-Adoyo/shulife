import { randomUUID } from "node:crypto";
import type pg from "pg";
import { allocatePayment } from "@shulife/core";
import { childBalances, type School } from "@shulife/demo";

/**
 * Finance controls (masterplan v3 §10.6–10.9).
 *
 * One person requests a sensitive change; someone else approves it; only then is anything
 * posted, as new ledger entries linked back to the request. Nothing is edited or deleted.
 * Shulife never moves money: a refund is approved here and paid by the school itself.
 *
 * Functions take the current School (fresh from writeStep) to check balances, write to
 * Postgres in one transaction, and leave the caller to reload the school afterwards.
 */
type Db = pg.PoolClient | pg.Client;

export const FINANCE_KINDS = {
  waiver: "Waiver or discount",
  charge: "Extra charge",
  credit_apply: "Use credit on fees",
  refund: "Refund credit",
  reversal: "Reverse a payment",
  reallocate: "Move a payment to another family",
} as const;
export type FinanceKind = keyof typeof FINANCE_KINDS;
export type FinanceStatus = "pending" | "approved" | "rejected" | "cancelled" | "paid";

async function tx<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    const r = await fn();
    await db.query("commit");
    return r;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const event = (db: Db, org: string, id: string, actor: string, action: string, note?: string | null) =>
  db.query(`insert into finance_events (org_id, request_id, action, note, actor) values ($1,$2,$3,$4,$5)`, [org, id, action, note ?? null, actor]);
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const kes = (c: number) => `KSh ${(c / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

/* ---------- Checks against the current school ---------- */

function learnerOutstanding(s: School, learnerId: string, lineId?: string | null) {
  return [...s.lines.values()].filter((l) => l.learnerId === learnerId && (!lineId || l.lineId === lineId) && l.outstanding > 0);
}
const familyOwed = (s: School, familyId: string) => childBalances(s, familyId).reduce((a, c) => a + c.lines.reduce((x, l) => x + l.outstanding, 0), 0);
const matched = (p: School["payments"][number]) => (p.matchStatus === "auto" || p.matchStatus === "manual") && Boolean(p.familyId);

export type FinanceInput = {
  kind: FinanceKind;
  amount: number;          // cents; ignored for reversal/reallocate (the payment's amount is used)
  reason: string;
  evidence?: string | null;
  learnerId?: string | null;
  familyId?: string | null;
  paymentId?: string | null;
  lineId?: string | null;  // waiver: a specific fee line
  feeItemId?: string | null; // charge: which fee item
};

/** Throws a plain-language error if the request can't be carried out against today's balances. */
function check(s: School, r: FinanceInput): { familyId: string | null; amount: number } {
  const learner = r.learnerId ? s.learners.find((l) => l.id === r.learnerId) : null;
  if (r.learnerId && !learner) throw new Error("That learner isn’t in this school.");
  const amountOk = Number.isInteger(r.amount) && r.amount > 0;
  switch (r.kind) {
    case "waiver": {
      if (!learner) throw new Error("Choose the learner.");
      if (!amountOk) throw new Error("Enter an amount above zero.");
      const open = learnerOutstanding(s, learner.id, r.lineId).reduce((a, l) => a + l.outstanding, 0);
      if (r.lineId && !open) throw new Error("That fee line has nothing outstanding.");
      if (r.amount > open) throw new Error(`A waiver can’t be more than what is owed (${kes(open)}). Use a refund request for money already paid.`);
      return { familyId: learner.familyId, amount: r.amount };
    }
    case "charge": {
      if (!learner) throw new Error("Choose the learner.");
      if (!amountOk) throw new Error("Enter an amount above zero.");
      if (!s.feeItems.some((f) => f.id === r.feeItemId)) throw new Error("Choose the fee item for the charge.");
      const term = s.terms.find((t) => t.status === "open");
      if (!term || !s.invoices.some((i) => i.learnerId === learner.id && i.termId === term.id)) throw new Error("This learner hasn’t been invoiced for the current term yet.");
      return { familyId: learner.familyId, amount: r.amount };
    }
    case "credit_apply":
    case "refund": {
      const fam = s.families.find((f) => f.id === r.familyId);
      if (!fam) throw new Error("Choose the family.");
      if (!amountOk) throw new Error("Enter an amount above zero.");
      if (r.amount > fam.credit) throw new Error(`The family’s credit is ${kes(fam.credit)}, less than this amount.`);
      if (r.kind === "credit_apply") {
        const owed = familyOwed(s, fam.id);
        if (!owed) throw new Error("The family owes nothing at the moment, so there is nothing to use the credit on.");
        if (r.amount > owed) throw new Error(`The family owes ${kes(owed)}; use at most that much credit.`);
      }
      return { familyId: fam.id, amount: r.amount };
    }
    case "reversal":
    case "reallocate": {
      const p = s.payments.find((x) => x.id === r.paymentId);
      if (!p) throw new Error("That payment isn’t in this school.");
      if (!matched(p)) throw new Error(p.matchStatus === "reversed" ? "This payment has already been reversed." : "Only a payment that has been matched to a family can be reversed or moved.");
      const fam = s.families.find((f) => f.id === p.familyId)!;
      if (p.credit > fam.credit) throw new Error(`Part of this payment (${kes(p.credit)}) became family credit that has since been used or refunded. Reverse that first.`);
      return { familyId: fam.id, amount: p.amount };
    }
  }
}

/* ---------- Requests ---------- */

export async function requestFinance(db: Db, s: School, actor: string, r: FinanceInput): Promise<string> {
  const reason = r.reason.trim();
  if (reason.length < 3) throw new Error("Give the reason for this request.");
  const { familyId, amount } = check(s, r);
  const p = r.paymentId ? s.payments.find((x) => x.id === r.paymentId) : null;
  return tx(db, async () => {
    if (p && (await db.query(`select 1 from finance_requests where payment_id = $1 and status = 'pending'`, [p.id])).rowCount)
      throw new Error("There is already a request waiting for approval on this payment.");
    const id = (await db.query(
      `insert into finance_requests (org_id, kind, family_id, learner_id, payment_id, invoice_line_id, fee_item_id, amount_cents, reason, evidence, requested_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [s.org.id, r.kind, familyId, r.learnerId ?? (p?.learnerId ?? null), p?.id ?? null, r.lineId ?? null, r.feeItemId ?? null, amount, reason, r.evidence?.trim() || null, actor],
    )).rows[0].id as string;
    await event(db, s.org.id, id, actor, "requested", reason);
    return id;
  });
}

export async function cancelFinance(db: Db, org: string, actor: string, id: string) {
  return tx(db, async () => {
    const r = (await db.query(`select * from finance_requests where id = $1 and org_id = $2 for update`, [id, org])).rows[0];
    if (!r || r.status !== "pending") throw new Error("Only a request that is still waiting can be withdrawn.");
    if (r.requested_by !== actor) throw new Error("Only the person who made the request can withdraw it.");
    await db.query(`update finance_requests set status = 'cancelled' where id = $1`, [id]);
    await event(db, org, id, actor, "cancelled");
  });
}

/**
 * Approve (and post) or reject a request. The approver can't be the requester. Balances are
 * checked again at approval, because they may have changed since the request was made.
 */
export async function decideFinance(db: Db, s: School, actor: string, id: string, decision: "approve" | "reject", note?: string | null): Promise<void> {
  const org = s.org.id;
  return tx(db, async () => {
    const r = (await db.query(`select * from finance_requests where id = $1 and org_id = $2 for update`, [id, org])).rows[0];
    if (!r) throw new Error("That request no longer exists.");
    if (r.status !== "pending") throw new Error("This request has already been decided.");
    if (r.requested_by === actor) throw new Error("Someone other than the person who asked must approve or reject this request.");
    if (decision === "reject") {
      if (!note || note.trim().length < 3) throw new Error("Say why the request is rejected.");
      await db.query(`update finance_requests set status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3 where id = $1`, [id, actor, note.trim()]);
      await event(db, org, id, actor, "rejected", note.trim());
      return;
    }
    const input: FinanceInput = { kind: r.kind, amount: Number(r.amount_cents), reason: r.reason, learnerId: r.learner_id, familyId: r.family_id, paymentId: r.payment_id, lineId: r.invoice_line_id, feeItemId: r.fee_item_id };
    try {
      check(s, input);
    } catch (e) {
      throw new Error(`This can’t be approved as it stands: ${(e as Error).message}`);
    }
    const posted = await post(db, s, actor, id, input);
    await db.query(`update finance_requests set status = 'approved', decided_by = $2, decided_at = now(), decision_note = $3, posted = $4 where id = $1`, [id, actor, note?.trim() || null, JSON.stringify(posted)]);
    await event(db, org, id, actor, "approved", note?.trim() || null);
  });
}

/** Record that the school has paid an approved refund through its own bank or M-Pesa. */
export async function markRefundPaid(db: Db, org: string, actor: string, id: string, ref: string) {
  if (ref.trim().length < 3) throw new Error("Enter the bank or M-Pesa reference for the refund.");
  return tx(db, async () => {
    const r = (await db.query(`select * from finance_requests where id = $1 and org_id = $2 for update`, [id, org])).rows[0];
    if (!r || r.kind !== "refund" || r.status !== "approved") throw new Error("Only an approved refund can be marked as paid.");
    await db.query(`update finance_requests set status = 'paid', paid_ref = $2, paid_by = $3, paid_at = now() where id = $1`, [id, ref.trim(), actor]);
    await event(db, org, id, actor, "paid", ref.trim());
  });
}

/* ---------- Posting ---------- */

async function ledger(db: Db, s: School, e: { learnerId: string; termKey: string; kind: string; description: string; amount: number; ref?: string | null; sourceId?: string | null }, actor: string, request: string) {
  const term = s.terms.find((t) => t.key === e.termKey)!;
  const id = randomUUID();
  await db.query(
    `insert into ledger_entries (id, org_id, learner_id, term_id, kind, description, amount_cents, ref, source_id, created_by, request_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, s.org.id, e.learnerId, term.id, e.kind, e.description, e.amount, e.ref ?? null, e.sourceId ?? null, actor, request],
  );
  return id;
}

async function post(db: Db, s: School, actor: string, request: string, r: FinanceInput): Promise<unknown> {
  const org = s.org.id;
  const ref = `ADJ-${request.slice(0, 8).toUpperCase()}`;
  switch (r.kind) {
    case "waiver": {
      // Settle the learner's open fee lines in allocation order until the amount is used.
      let left = r.amount;
      const parts: { line: string; amount: number }[] = [];
      for (const l of learnerOutstanding(s, r.learnerId!, r.lineId).sort((a, b) => a.termKey.localeCompare(b.termKey) || a.priority - b.priority)) {
        if (left <= 0) break;
        const take = Math.min(left, l.outstanding);
        await ledger(db, s, { learnerId: l.learnerId, termKey: l.termKey, kind: "waiver", description: `Waiver: ${l.feeItemName} (${r.reason})`, amount: -take, ref, sourceId: l.lineId }, actor, request);
        parts.push({ line: l.lineId, amount: take });
        left -= take;
      }
      return { ref, parts };
    }
    case "charge": {
      const term = s.terms.find((t) => t.status === "open")!;
      const inv = s.invoices.find((i) => i.learnerId === r.learnerId && i.termId === term.id)!;
      const item = s.feeItems.find((f) => f.id === r.feeItemId)!;
      const line = (await db.query(`insert into invoice_lines (org_id, invoice_id, fee_item_id, kind, description, amount_cents) values ($1,$2,$3,'charge',$4,$5) returning id`, [org, inv.id, item.id, `${item.name}: ${r.reason}`, r.amount])).rows[0].id;
      await ledger(db, s, { learnerId: r.learnerId!, termKey: term.key, kind: "charge", description: `${item.name}: ${r.reason}`, amount: r.amount, ref }, actor, request);
      return { ref, invoiceLine: line };
    }
    case "credit_apply": {
      const alloc = allocatePayment({ amount: r.amount, rule: s.org.allocationRule, children: childBalances(s, r.familyId!) });
      const term = s.terms.find((t) => t.status === "open") ?? s.terms[s.terms.length - 1];
      for (const line of alloc.lines) {
        const open = s.lines.get(line.lineId)!;
        await ledger(db, s, { learnerId: line.learnerId, termKey: term.key, kind: "credit_applied", description: `Credit applied: ${open.feeItemName}`, amount: -line.amount, ref, sourceId: line.lineId }, actor, request);
      }
      await db.query(`update families set credit_cents = credit_cents - $2 where id = $1 and org_id = $3`, [r.familyId, r.amount, org]);
      return { ref, lines: alloc.lines };
    }
    case "refund": {
      await db.query(`update families set credit_cents = credit_cents - $2 where id = $1 and org_id = $3`, [r.familyId, r.amount, org]);
      return { ref };
    }
    case "reversal":
    case "reallocate": {
      const p = s.payments.find((x) => x.id === r.paymentId)!;
      const allocs = (await db.query(
        `select a.*, i.term_id from allocations a join invoice_lines il on il.id = a.invoice_line_id join invoices i on i.id = il.invoice_id
         where a.payment_id = $1 and a.reversal_of is null and not exists (select 1 from allocations x where x.reversal_of = a.id)`,
        [p.id],
      )).rows;
      const termKey = (termId: string) => s.terms.find((t) => t.id === termId)!.key;
      const why = r.kind === "reversal" ? "Payment reversed" : "Payment moved for review";
      for (const a of allocs) {
        await db.query(`insert into allocations (org_id, payment_id, learner_id, invoice_line_id, amount_cents, rule, reversal_of, created_by, request_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [org, p.id, a.learner_id, a.invoice_line_id, -Number(a.amount_cents), a.rule, a.id, actor, request]);
        await ledger(db, s, { learnerId: a.learner_id, termKey: termKey(a.term_id), kind: "reversal", description: `${why}: ${r.reason}`, amount: Number(a.amount_cents), ref: p.receiptNo, sourceId: a.invoice_line_id }, actor, request);
      }
      if (p.credit) await db.query(`update families set credit_cents = credit_cents - $2 where id = $1 and org_id = $3`, [p.familyId, p.credit, org]);
      if (r.kind === "reversal") {
        await db.query(`update payments set match_status = 'reversed' where id = $1`, [p.id]);
      } else {
        await db.query(`update payments set match_status = 'unmatched', matched_family_id = null, matched_learner_id = null, match_kind = '—', rule_used = null where id = $1`, [p.id]);
        await db.query(
          `insert into review_queue (org_id, payment_id, suggestions) values ($1,$2,'[]') on conflict (payment_id) do update set resolution = null, resolved_family_id = null, resolved_by = null, resolved_at = null`,
          [org, p.id],
        );
        // Forget what this payment taught us about the payer's phone, so it doesn't happen again.
        if (p.phoneHash) await db.query(`delete from payer_links where org_id = $1 and phone_hash = $2 and family_id = $3 and source = 'learned'`, [org, p.phoneHash, p.familyId]);
      }
      return { ref: p.receiptNo, reversed: allocs.map((a) => ({ allocation: a.id, amount: Number(a.amount_cents) })), credit: p.credit, familyId: p.familyId };
    }
  }
}

/* ---------- Reading ---------- */

export type FinanceRequest = {
  id: string; kind: FinanceKind; status: FinanceStatus; amount: number; reason: string; evidence: string | null;
  familyId: string | null; learnerId: string | null; paymentId: string | null; lineId: string | null; feeItemId: string | null;
  requestedBy: string; requestedAt: string; decidedBy: string | null; decidedAt: string | null; decisionNote: string | null;
  paidRef: string | null; paidAt: string | null; posted: any;
};
const reqRow = (r: Record<string, any>): FinanceRequest => ({
  id: r.id, kind: r.kind, status: r.status, amount: Number(r.amount_cents), reason: r.reason, evidence: r.evidence,
  familyId: r.family_id, learnerId: r.learner_id, paymentId: r.payment_id, lineId: r.invoice_line_id, feeItemId: r.fee_item_id,
  requestedBy: r.requested_by, requestedAt: iso(r.requested_at)!, decidedBy: r.decided_by, decidedAt: iso(r.decided_at), decisionNote: r.decision_note,
  paidRef: r.paid_ref, paidAt: iso(r.paid_at), posted: r.posted,
});

export async function listFinanceRequests(db: Db, org: string, opts: { status?: FinanceStatus[]; familyId?: string; paymentId?: string } = {}): Promise<FinanceRequest[]> {
  const { rows } = await db.query(
    `select * from finance_requests where org_id = $1 and ($2::text[] is null or status = any($2)) and ($3::uuid is null or family_id = $3) and ($4::uuid is null or payment_id = $4)
     order by (status = 'pending') desc, requested_at desc limit 300`,
    [org, opts.status ?? null, opts.familyId ?? null, opts.paymentId ?? null],
  );
  return rows.map(reqRow);
}

export async function financeHistory(db: Db, org: string, id: string) {
  const { rows } = await db.query(`select * from finance_events where org_id = $1 and request_id = $2 order by at, id`, [org, id]);
  return rows.map((r) => ({ action: r.action as string, note: r.note as string | null, actor: r.actor as string | null, at: iso(r.at)! }));
}

export async function financeCounts(db: Db, org: string) {
  const r = (await db.query(
    `select (select count(*) from finance_requests where org_id = $1 and status = 'pending')::int as pending,
            (select count(*) from finance_requests where org_id = $1 and kind = 'refund' and status = 'approved')::int as refunds_to_pay,
            (select count(*) from payment_claims where org_id = $1 and status = 'open')::int as claims`,
    [org],
  )).rows[0];
  return { pending: r.pending as number, refundsToPay: r.refunds_to_pay as number, claims: r.claims as number };
}

/** Refunds for a family, so parents can see where their credit went. */
export async function familyRefunds(db: Db, org: string, familyId: string) {
  const { rows } = await db.query(`select amount_cents, status, decided_at, paid_at from finance_requests where org_id = $1 and family_id = $2 and kind = 'refund' and status in ('approved','paid') order by decided_at desc`, [org, familyId]);
  return rows.map((r) => ({ amount: Number(r.amount_cents), status: r.status as "approved" | "paid", approvedAt: iso(r.decided_at)!, paidAt: iso(r.paid_at) }));
}

/* ---------- Parent payment claims ---------- */

export const normaliseRef = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export type ClaimStatus = "open" | "matched" | "closed";
export type FamilyClaim = { id: string; ref: string; amount: number; paidOn: string | null; status: ClaimStatus; staffNote: string | null; receiptNo: string | null; createdAt: string };

/**
 * A parent says they paid. If the payment is already on their account, say so straight away;
 * otherwise it is "under review". The parent is never told whether the code exists or whose it is.
 */
export async function createClaim(db: Db, s: School, familyId: string, c: { ref: string; amount: number; paidOn: string | null; note: string | null }): Promise<{ status: ClaimStatus; receiptNo: string | null }> {
  const ref = normaliseRef(c.ref);
  if (!/^[A-Z0-9]{6,20}$/.test(ref)) throw new Error("ref");
  if (!Number.isInteger(c.amount) || c.amount <= 0) throw new Error("amount");
  const open = (await db.query(`select count(*)::int as n from payment_claims where org_id = $1 and family_id = $2 and status = 'open'`, [s.org.id, familyId])).rows[0].n;
  if (open >= 5) throw new Error("too_many");
  const p = s.payments.find((x) => x.providerRef.toUpperCase() === ref);
  const mine = p && p.familyId === familyId && matched(p);
  const status: ClaimStatus = mine ? "matched" : "open";
  await db.query(
    `insert into payment_claims (org_id, family_id, provider_ref, amount_cents, paid_on, note, status, payment_id) values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (org_id, family_id, provider_ref) do nothing`,
    [s.org.id, familyId, ref, c.amount, c.paidOn, c.note?.slice(0, 500) || null, status, mine ? p!.id : null],
  );
  return { status, receiptNo: mine ? p!.receiptNo : null };
}

export async function familyClaims(db: Db, s: School, familyId: string): Promise<FamilyClaim[]> {
  const { rows } = await db.query(`select * from payment_claims where org_id = $1 and family_id = $2 order by created_at desc limit 20`, [s.org.id, familyId]);
  return rows.map((r) => {
    const p = r.payment_id ? s.payments.find((x) => x.id === r.payment_id) : null;
    return { id: r.id, ref: r.provider_ref, amount: Number(r.amount_cents), paidOn: r.paid_on ? iso(r.paid_on)!.slice(0, 10) : null, status: r.status, staffNote: r.staff_note, receiptNo: r.status === "matched" && p?.familyId === familyId ? p.receiptNo : null, createdAt: iso(r.created_at)! };
  });
}

/** Mark open claims as matched once their payment has been assigned to the claiming family. */
export async function refreshClaims(db: Db, s: School) {
  const { rows } = await db.query(`select id, family_id, provider_ref from payment_claims where org_id = $1 and status = 'open'`, [s.org.id]);
  for (const c of rows) {
    const p = s.payments.find((x) => x.providerRef.toUpperCase() === c.provider_ref);
    if (p && p.familyId === c.family_id && matched(p)) await db.query(`update payment_claims set status = 'matched', payment_id = $2, resolved_at = now() where id = $1`, [c.id, p.id]);
  }
}

export type StaffClaim = FamilyClaim & { familyId: string; note: string | null; paymentId: string | null; finding: "in_review" | "other_family" | "reversed" | "not_found" | "this_family" };
export async function listClaims(db: Db, s: School, status: ClaimStatus[] = ["open"]): Promise<StaffClaim[]> {
  const { rows } = await db.query(`select * from payment_claims where org_id = $1 and status = any($2) order by created_at desc limit 200`, [s.org.id, status]);
  return rows.map((r) => {
    const p = s.payments.find((x) => x.providerRef.toUpperCase() === r.provider_ref);
    const finding = !p ? "not_found" : p.matchStatus === "reversed" ? "reversed" : p.familyId === r.family_id && matched(p) ? "this_family" : matched(p) ? "other_family" : "in_review";
    return { id: r.id, familyId: r.family_id, ref: r.provider_ref, amount: Number(r.amount_cents), paidOn: r.paid_on ? iso(r.paid_on)!.slice(0, 10) : null, status: r.status, staffNote: r.staff_note, note: r.note, receiptNo: p?.receiptNo ?? null, createdAt: iso(r.created_at)!, paymentId: p?.id ?? null, finding };
  });
}

/** Close a claim with a note the parent will read (e.g. "No payment with this code reached the school's Paybill."). */
export async function closeClaim(db: Db, org: string, actor: string, id: string, note: string) {
  if (note.trim().length < 3) throw new Error("Write a short note for the family.");
  const r = await db.query(`update payment_claims set status = 'closed', staff_note = $3, resolved_by = $4, resolved_at = now() where id = $1 and org_id = $2 and status = 'open'`, [id, org, note.trim().slice(0, 500), actor]);
  if (!r.rowCount) throw new Error("That claim is no longer open.");
}
