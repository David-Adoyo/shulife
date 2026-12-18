import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { buildStatement, groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import { familyBalance, ingest, resolveReview, reviewQueue, termPosition, type Payment, type School } from "@shulife/demo";
import { cancelFinance, closeClaim, createClaim, decideFinance, familyClaims, importLearners, invoiceTerm, listClaims, listFinanceRequests, loadSchool, markRefundPaid, persistIngest, persistResolution, refreshClaims, requestFinance, saveClasses, saveDetails, saveFees } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const BURSAR = "00000000-0000-4000-a000-0000000000c1";
const HEAD = "00000000-0000-4000-a000-0000000000c2";

d("Finance controls", () => {
  let c: pg.Client;
  let org: string;
  const load = () => loadSchool(c, org, { today: new Date().toISOString() });
  const adm = (s: School, a: string) => s.learners.find((l) => l.admissionNumber === a)!;
  const fam = (s: School, a: string) => s.families.find((f) => f.id === adm(s, a).familyId)!;
  /** The displayed balance must always equal the sum of the ledger (§10.8). */
  const reconciles = (s: School, a: string) => {
    const l = adm(s, a);
    expect(termPosition(s, l.id).balance).toBe(buildStatement(s.ledger, l.id).balance);
  };
  let n = 0;
  async function pay(billRef: string, amount: number) {
    const s = await load();
    const term = s.terms.find((t) => t.status === "open")!;
    const p: Payment = { id: crypto.randomUUID(), providerRef: `QK${String(++n).padStart(8, "0")}`, campusId: s.campuses[0].id, amount, billRef, phoneLast3: "123", phoneHash: `hash-${n}`, payerName: "PAYER", paidAt: new Date().toISOString(), channel: "c2b", matchStatus: "unmatched", matchKind: "—", confidence: null, familyId: null, learnerId: null, rule: null, split: [], credit: 0, receiptNo: null, verifyCode: null, termId: term.id, suggestions: [] };
    const before = s.ledger.length;
    ingest(s, p);
    await persistIngest(c, s, p, s.ledger.slice(before));
    return p;
  }

  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    org = (await c.query(`insert into organisations (name) values ('Finance Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, HEAD, { name: "Finance Test School", county: "Nyeri", phone: "0700000005", familyPrefix: "FTS", campuses: [{ name: "Main", code: "FTS", paybill: "600500" }] });
    await saveClasses(c, org, HEAD, { grades: ["G1", "G2"], streams: [], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    await saveFees(c, org, HEAD, { items: [
      { code: "tuition", name: "Tuition", kind: "mandatory", perGrade: { G1: { day: 2_000_000, boarder: 2_000_000 }, G2: { day: 2_500_000, boarder: 2_500_000 } } },
      { code: "activity", name: "Activity", kind: "mandatory", perGrade: { G1: { day: 100_000, boarder: 100_000 }, G2: { day: 100_000, boarder: 100_000 } } },
    ], routes: [], allocationRule: "oldest_balance", clearancePct: 70 });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Parent,Phone,Balance", "51,Owe,Otieno,Grade 1,Jane Otieno,0711500001,4500", "52,Cred,Wanjiru,Grade 2,Ruth Wanjiru,0711500002,-2000", "53,Other,Kamau,Grade 1,Paul Kamau,0711500003,0"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, HEAD, groupFamilies(good, "FTS"), campus);
    await invoiceTerm(c, await load(), HEAD);
  });
  afterAll(async () => c?.end());

  it("posts a waiver only after someone else approves it, and the balance still reconciles", async () => {
    let s = await load();
    const owe = adm(s, "51");
    const start = termPosition(s, owe.id).balance;
    await expect(requestFinance(c, s, BURSAR, { kind: "waiver", amount: 99_000_000, reason: "Bursary", learnerId: owe.id })).rejects.toThrow(/can’t be more than what is owed/);
    const id = await requestFinance(c, s, BURSAR, { kind: "waiver", amount: 500_000, reason: "Bursary awarded by the board", learnerId: owe.id });
    expect(termPosition(await load(), owe.id).balance).toBe(start); // nothing posted yet
    await expect(decideFinance(c, s, BURSAR, id, "approve")).rejects.toThrow(/Someone other/);
    await expect(c.query(`update finance_requests set decided_by = requested_by, status = 'approved' where id = $1`, [id])).rejects.toThrow();
    await decideFinance(c, s, HEAD, id, "approve", "Board minute 12");
    s = await load();
    expect(termPosition(s, owe.id).balance).toBe(start - 500_000);
    reconciles(s, "51");
    expect(s.ledger.filter((e) => e.learnerId === owe.id && e.kind === "waiver").reduce((a, e) => a + e.amount, 0)).toBe(-500_000);
    await expect(decideFinance(c, s, HEAD, id, "approve")).rejects.toThrow(/already been decided/);
    await expect(c.query(`update finance_events set note = 'x' where request_id = $1`, [id])).rejects.toThrow();
  });

  it("adds an extra charge to the current invoice", async () => {
    let s = await load();
    const owe = adm(s, "51");
    const start = termPosition(s, owe.id).balance;
    const activity = s.feeItems.find((f) => f.code === "activity")!;
    const id = await requestFinance(c, s, BURSAR, { kind: "charge", amount: 75_000, reason: "Lost library book", learnerId: owe.id, feeItemId: activity.id });
    await decideFinance(c, s, HEAD, id, "approve");
    s = await load();
    expect(termPosition(s, owe.id).balance).toBe(start + 75_000);
    expect([...s.lines.values()].filter((l) => l.learnerId === owe.id && l.feeItemId === activity.id)).toHaveLength(1);
    reconciles(s, "51");
  });

  it("checks credit again at approval, refunds only through the school, and applies credit only when approved", async () => {
    let s = await load();
    // Opening credit is applied at invoicing; give the family a fresh credit (as an overpayment would).
    expect(fam(s, "52").credit).toBe(0);
    await c.query(`update families set credit_cents = 200000 where id = $1`, [fam(s, "52").id]);
    s = await load();
    const f = fam(s, "52");
    expect(f.credit).toBe(200_000);
    const refund = await requestFinance(c, s, BURSAR, { kind: "refund", amount: 150_000, reason: "Family leaving after term 1", familyId: f.id });
    const apply = await requestFinance(c, s, BURSAR, { kind: "credit_apply", amount: 100_000, reason: "Use credit on term 1 fees", familyId: f.id });
    await decideFinance(c, s, HEAD, refund, "approve");
    s = await load();
    expect(fam(s, "52").credit).toBe(50_000);
    await expect(decideFinance(c, s, HEAD, apply, "approve")).rejects.toThrow(/can’t be approved as it stands/);
    await expect(decideFinance(c, s, HEAD, apply, "reject")).rejects.toThrow(/Say why/);
    await decideFinance(c, s, HEAD, apply, "reject", "Credit was refunded instead");
    await markRefundPaid(c, org, BURSAR, refund, "Bank transfer FT2701");
    expect((await listFinanceRequests(c, org, { familyId: f.id })).find((r) => r.id === refund)).toMatchObject({ status: "paid", paidRef: "Bank transfer FT2701" });
    const start = familyBalance(s, f.id), owed = termPosition(s, adm(s, "52").id).balance;
    const apply2 = await requestFinance(c, s, BURSAR, { kind: "credit_apply", amount: 50_000, reason: "Use the rest", familyId: f.id });
    await decideFinance(c, s, HEAD, apply2, "approve");
    s = await load();
    expect(fam(s, "52").credit).toBe(0);
    // Using credit lowers what the child owes; the family's net position is unchanged.
    expect(termPosition(s, adm(s, "52").id).balance).toBe(owed - 50_000);
    expect(familyBalance(s, f.id)).toBe(start);
    reconciles(s, "52");
    const cancelMe = await requestFinance(c, s, BURSAR, { kind: "waiver", amount: 1_000, reason: "Mistake", learnerId: adm(s, "52").id });
    await expect(cancelFinance(c, org, HEAD, cancelMe)).rejects.toThrow(/Only the person/);
    await cancelFinance(c, org, BURSAR, cancelMe);
  });

  it("moves a wrongly matched payment back for review, keeping its receipt number, and reverses a bounced one", async () => {
    let s = await load();
    const owe = adm(s, "51"), other = adm(s, "53");
    const oweStart = termPosition(s, owe.id).balance, otherStart = termPosition(s, other.id).balance;
    const p = await pay(fam(s, "51").code, 300_000);
    s = await load();
    const paid = s.payments.find((x) => x.id === p.id)!;
    expect(paid.familyId).toBe(owe.familyId);
    expect(termPosition(s, owe.id).balance).toBe(oweStart - 300_000);

    const id = await requestFinance(c, s, BURSAR, { kind: "reallocate", amount: 0, reason: "Paid by the Kamau family; wrong account number used", paymentId: p.id });
    await expect(requestFinance(c, s, BURSAR, { kind: "reversal", amount: 0, reason: "Duplicate", paymentId: p.id })).rejects.toThrow(/already a request/);
    await decideFinance(c, s, HEAD, id, "approve");
    s = await load();
    expect(termPosition(s, owe.id).balance).toBe(oweStart);
    reconciles(s, "51");
    expect(reviewQueue(s).some((x) => x.id === p.id)).toBe(true);

    // The bursar assigns it to the right family through the normal review queue.
    const before = s.ledger.length;
    const moved = resolveReview(s, p.id, { familyId: other.familyId });
    await persistResolution(c, s, moved, s.ledger.slice(before));
    s = await load();
    const again = s.payments.find((x) => x.id === p.id)!;
    expect(again.receiptNo).toBe(paid.receiptNo);
    expect(again.familyId).toBe(other.familyId);
    expect(termPosition(s, other.id).balance).toBe(otherStart - 300_000);
    reconciles(s, "53");

    // A bounced payment is reversed and the receipt shows as reversed.
    const b = await pay(fam(s, "53").code, 50_000);
    s = await load();
    const mid = termPosition(s, other.id).balance;
    const rev = await requestFinance(c, s, BURSAR, { kind: "reversal", amount: 0, reason: "Cheque bounced", paymentId: b.id });
    await decideFinance(c, s, HEAD, rev, "approve");
    s = await load();
    expect(s.payments.find((x) => x.id === b.id)!.matchStatus).toBe("reversed");
    expect(termPosition(s, other.id).balance).toBe(mid + 50_000);
    reconciles(s, "53");
    await expect(requestFinance(c, s, BURSAR, { kind: "reversal", amount: 0, reason: "Again", paymentId: b.id })).rejects.toThrow(/already been reversed/);
  });

  it("tells a parent only about their own payment when they say they've paid", async () => {
    let s = await load();
    const mine = await pay(fam(s, "52").code, 10_000);
    const theirs = await pay(fam(s, "51").code, 20_000);
    s = await load();
    const f = fam(s, "52");
    expect(await createClaim(c, s, f.id, { ref: mine.providerRef.toLowerCase(), amount: 10_000, paidOn: null, note: null })).toMatchObject({ status: "matched" });
    // Someone else's code: the parent just sees "under review", never whose it is.
    expect(await createClaim(c, s, f.id, { ref: theirs.providerRef, amount: 20_000, paidOn: null, note: "Paid on Monday" })).toEqual({ status: "open", receiptNo: null });
    expect(await createClaim(c, s, f.id, { ref: "QKNOTREAL1", amount: 5_000, paidOn: null, note: null })).toEqual({ status: "open", receiptNo: null });
    const claims = await familyClaims(c, s, f.id);
    expect(JSON.stringify(claims)).not.toContain(theirs.receiptNo!);
    const staff = await listClaims(c, s);
    expect(staff.find((x) => x.ref === theirs.providerRef)!.finding).toBe("other_family");
    expect(staff.find((x) => x.ref === "QKNOTREAL1")!.finding).toBe("not_found");
    await closeClaim(c, org, BURSAR, staff.find((x) => x.ref === "QKNOTREAL1")!.id, "No payment with this code reached the school’s Paybill.");
    expect((await familyClaims(c, s, f.id)).find((x) => x.ref === "QKNOTREAL1")).toMatchObject({ status: "closed", staffNote: expect.stringMatching(/No payment/) });

    // A claim on a payment that later arrives in the review queue is matched once it's assigned.
    const late = await pay("UNKNOWN", 7_000);
    await createClaim(c, await load(), f.id, { ref: late.providerRef, amount: 7_000, paidOn: null, note: null });
    s = await load();
    const before = s.ledger.length;
    const done = resolveReview(s, late.id, { familyId: f.id });
    await persistResolution(c, s, done, s.ledger.slice(before));
    await refreshClaims(c, await load());
    expect((await familyClaims(c, await load(), f.id)).find((x) => x.ref === late.providerRef)).toMatchObject({ status: "matched", receiptNo: done.receiptNo });
    await expect(createClaim(c, s, f.id, { ref: "x", amount: 1, paidOn: null, note: null })).rejects.toThrow("ref");
  });
});
