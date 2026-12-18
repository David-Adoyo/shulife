import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { buildStatement, groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import { familyBalance, termPosition } from "@shulife/demo";
import { currentTerm, importLearners, invoiceTerm, loadSchool, saveClasses, saveDetails, saveFees, startNextTerm, suggestNext, uplift } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const ACTOR = "00000000-0000-4000-a000-0000000000e1";

d("Closing a term and starting the next", () => {
  let c: pg.Client;
  let org: string;
  const load = () => loadSchool(c, org, { today: new Date().toISOString() });
  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    org = (await c.query(`insert into organisations (name) values ('Rollover Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, ACTOR, { name: "Rollover Test School", county: "Nakuru", phone: "0700000009", familyPrefix: "RTS", campuses: [{ name: "Main", code: "RTS", paybill: "600900" }] });
    await saveClasses(c, org, ACTOR, { grades: ["G1", "G2"], streams: ["East"], term: { year: 2027, number: 3, opens: "2027-08-30", closes: "2027-10-29", due: "2027-09-10" } });
    await saveFees(c, org, ACTOR, { items: [{ code: "tuition", name: "Tuition", kind: "mandatory", perGrade: { G1: { day: 2_000_000, boarder: 2_000_000 }, G2: { day: 2_500_000, boarder: 2_500_000 } } }], routes: [], allocationRule: "oldest_balance", clearancePct: 70 });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Stream,Parent,Phone,Balance", "71,Young,Otieno,Grade 1,East,Jane Otieno,0711900001,", "72,Top,Wanjiru,Grade 2,East,Ruth Wanjiru,0711900002,"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, ACTOR, groupFamilies(good, "RTS"), campus);
    await invoiceTerm(c, await load(), ACTOR);
  });
  afterAll(async () => c?.end());

  it("suggests the following term and rejects impossible ones", async () => {
    const cur = (await currentTerm(c, org))!;
    expect(cur.name).toBe("Term 3 2027");
    expect(suggestNext(cur)).toEqual({ year: 2028, number: 1 });
    const base = { opens: "2028-01-05", closes: "2028-04-02", due: "2028-01-15", promote: false, upliftPct: 0 };
    await expect(startNextTerm(c, org, ACTOR, { ...base, year: 2027, number: 2 })).rejects.toThrow(/must come after/);
    await expect(startNextTerm(c, org, ACTOR, { ...base, year: 2028, number: 1, closes: "2028-01-01" })).rejects.toThrow(/close after/);
    expect((await currentTerm(c, org))!.name).toBe("Term 3 2027"); // nothing changed
  });

  it("moves everyone up a grade at a new year, graduates the top grade, keeps arrears and copies fees with the increase", async () => {
    const before = await load();
    const young = before.learners.find((l) => l.admissionNumber === "71")!;
    const owedBefore = termPosition(before, young.id).balance;
    expect(owedBefore).toBe(2_000_000);

    const r = await startNextTerm(c, org, ACTOR, { year: 2028, number: 1, opens: "2028-01-05", closes: "2028-04-02", due: "2028-01-15", promote: true, upliftPct: 5 });
    expect(r).toMatchObject({ name: "Term 1 2028", enrolled: 1, promoted: 1, graduated: 1 });
    expect((await c.query(`select status from terms where org_id = $1 and name = 'Term 3 2027'`, [org])).rows[0].status).toBe("closed");
    expect((await c.query(`select status from learners where admission_number = '72' and org_id = $1`, [org])).rows[0].status).toBe("graduated");

    let s = await load();
    const y = s.learners.find((l) => l.admissionNumber === "71")!;
    expect(y.gradeCode).toBe("G2");
    // Unpaid fees from last term are still owed.
    expect(familyBalance(s, y.familyId)).toBe(2_000_000);
    // The copied fee structure carries the 5% increase (G2 tuition 25,000 → 26,250).
    const t2 = s.terms.find((t) => t.status === "open")!;
    expect(uplift(2_500_000, 5)).toBe(2_625_000);
    expect(s.structures[t2.id].find((row) => row.gradeCode === "G2")!.day).toBe(2_625_000);

    await invoiceTerm(c, s, ACTOR);
    s = await load();
    expect(familyBalance(s, y.familyId)).toBe(2_000_000 + 2_625_000);
    expect(buildStatement(s.ledger, y.id).balance).toBe(termPosition(s, y.id).balance);
    // The graduate is not invoiced again.
    const top = s.learners.find((l) => l.admissionNumber === "72");
    expect(s.invoices.filter((i) => i.learnerId === top?.id && i.termId === t2.id)).toHaveLength(0);
  });

  it("refuses to move learners up in the middle of a year", async () => {
    await expect(startNextTerm(c, org, ACTOR, { year: 2028, number: 2, opens: "2028-05-01", closes: "2028-08-01", due: "2028-05-10", promote: true, upliftPct: 0 })).rejects.toThrow(/new school year/);
  });
});
