import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { buildStatement, groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import { familyBalance, termPosition } from "@shulife/demo";
import { importLearners, invoiceTerm, loadSchool, saveClasses, saveDetails, saveFees } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const ACTOR = "00000000-0000-4000-a000-0000000000d2";

d("Real school setup and statements", () => {
  let c: pg.Client;
  let org: string;
  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    org = (await c.query(`insert into organisations (name) values ('Statement Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, ACTOR, { name: "Statement Test School", county: "Kiambu", phone: "0700000001", familyPrefix: "STS", campuses: [{ name: "Main", code: "STS", paybill: "600200" }] });
    await saveClasses(c, org, ACTOR, { grades: ["G1", "G2"], streams: [], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    await saveFees(c, org, ACTOR, { items: [{ code: "tuition", name: "Tuition", kind: "mandatory", perGrade: { G1: { day: 2_000_000, boarder: 2_000_000 }, G2: { day: 2_500_000, boarder: 2_500_000 } } }], routes: [], allocationRule: "oldest_balance", clearancePct: 70 });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Parent,Phone,Balance", "11,Owe,Otieno,Grade 1,Jane Otieno,0711100001,4500", "12,Cred,Wanjiru,Grade 2,Ruth Wanjiru,0711100002,-2000"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, ACTOR, groupFamilies(good, "STS"), campus);
    await invoiceTerm(c, await loadSchool(c, org, { today: new Date().toISOString() }), ACTOR);
  });
  afterAll(async () => c?.end());

  it("shows an opening balance on the statement and the statement agrees with the ledger", async () => {
    const s = await loadSchool(c, org, { today: new Date().toISOString() });
    const owe = s.learners.find((l) => l.admissionNumber === "11")!;
    const st = buildStatement(s.ledger, owe.id);
    expect(st.sections.flatMap((x) => x.lines).some((l) => l.description === "Balance brought forward" && l.amount === 450_000)).toBe(true);
    expect(st.balance).toBe(2_000_000 + 450_000);
    expect(termPosition(s, owe.id).balance).toBe(st.balance);
  });

  it("applies an opening credit to the new term's invoice, once", async () => {
    let s = await loadSchool(c, org, { today: new Date().toISOString() });
    const cred = s.learners.find((l) => l.admissionNumber === "12")!;
    const fam = s.families.find((f) => f.id === cred.familyId)!;
    expect(fam.credit).toBe(0);
    expect(familyBalance(s, fam.id)).toBe(2_500_000 - 200_000);
    const st = buildStatement(s.ledger, cred.id);
    expect(st.sections.flatMap((x) => x.lines).some((l) => l.description === "Credit applied: Tuition" && l.amount === -200_000)).toBe(true);
    expect(st.balance).toBe(2_300_000);
    expect(termPosition(s, cred.id).balance).toBe(st.balance);
    // Running the invoicing again neither re-invoices nor applies the credit twice.
    await invoiceTerm(c, s, ACTOR);
    s = await loadSchool(c, org, { today: new Date().toISOString() });
    expect(familyBalance(s, fam.id)).toBe(2_300_000);
    expect(buildStatement(s.ledger, cred.id).balance).toBe(2_300_000);
  });
});
