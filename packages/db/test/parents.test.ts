import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import { autoLinkByEmail, cancelParentLink, decideParentLink, importLearners, listParentLinks, parentCanSeeFamily, parentLinks, requestParentLink, revokeParentLink, saveClasses, saveDetails, schoolsForParents, setParentSettings } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const HEAD = "00000000-0000-4000-a000-0000000000d2";
const P1 = "00000000-0000-4000-a000-0000000000e1"; // email on the school's record
const P2 = "00000000-0000-4000-a000-0000000000e2"; // unknown to the school
const P3 = "00000000-0000-4000-a000-0000000000e3"; // a prober

d("Parent accounts", () => {
  let c: pg.Client;
  let org: string;
  const fam = async (adm: string) => (await c.query(`select family_id from learners where org_id = $1 and admission_number = $2`, [org, adm])).rows[0].family_id as string;

  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    await c.query(`insert into auth.users (id, email) values ($1, 'grace@example.com'), ($2, 'peter@example.com'), ($3, 'probe@example.com') on conflict do nothing`, [P1, P2, P3]);
    org = (await c.query(`insert into organisations (name) values ('Parent Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, HEAD, { name: "Parent Test School", county: "Kisumu", phone: "0700000006", familyPrefix: "PTS", campuses: [{ name: "Main", code: "PTS", paybill: "600600" }] });
    await saveClasses(c, org, HEAD, { grades: ["G1", "G2"], streams: [], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Parent,Phone,Parent email", "71,Amani,Achieng,Grade 1,Grace Achieng,0711600001,Grace@Example.com", "72,Baraka,Achieng,Grade 2,Grace Achieng,0711600001,", "73,Chebet,Kiprop,Grade 1,Peter Kiprop,0711600003,"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, HEAD, groupFamilies(good, "PTS"), campus);
    await c.query(`update organisations set live_at = now() where id = $1`, [org]);
  });
  afterAll(async () => c?.end());

  it("stores the parent email from the class list and lists live schools", async () => {
    const g = (await c.query(`select email from guardians where org_id = $1 and email is not null`, [org])).rows;
    expect(g.map((r) => r.email)).toEqual(["grace@example.com"]);
    expect((await schoolsForParents(c)).some((s) => s.id === org)).toBe(true);
  });

  it("links a parent whose verified email is on record, to that family only", async () => {
    expect(await autoLinkByEmail(c, P1, "GRACE@example.com ")).toBe(1);
    expect(await autoLinkByEmail(c, P1, "grace@example.com")).toBe(0); // idempotent
    const links = await parentLinks(c, P1);
    expect(links).toHaveLength(1);
    expect(links[0].children.map((k) => k.name).sort()).toEqual(["Amani Achieng", "Baraka Achieng"]);
    expect(await parentCanSeeFamily(c, P1, await fam("71"))).toBe(true);
    expect(await parentCanSeeFamily(c, P1, await fam("73"))).toBe(false);
  });

  it("gives an unknown parent nothing until staff approve, and never reveals a wrong guess", async () => {
    const wrong = await requestParentLink(c, P2, "peter@example.com", { orgId: org, admission: "73", firstName: "Wrong", relationship: "Father" });
    expect(wrong.status).toBe("pending");
    const right = await requestParentLink(c, P2, "peter@example.com", { orgId: org, admission: " 73 ", firstName: "chebet", relationship: "Father", phone: "0711600003" });
    expect(right.status).toBe("pending");
    expect(await parentCanSeeFamily(c, P2, await fam("73"))).toBe(false);
    const mine = await parentLinks(c, P2);
    expect(mine.every((l) => l.children.length === 0 && l.familyId === null)).toBe(true);

    const queue = await listParentLinks(c, org, ["pending"]);
    const r = queue.find((q) => q.id === right.linkId)!;
    expect(r.learner?.admission).toBe("73");
    expect(r.familyLearners.map((k) => k.name)).toEqual(["Chebet Kiprop"]);
    const w = queue.find((q) => q.id === wrong.linkId)!;
    expect(w.learner).toBeNull(); // the guess didn't match: staff see what was typed
    expect(w.given.firstName).toBe("Wrong");

    await expect(decideParentLink(c, org, HEAD, wrong.linkId, { decision: "approve" })).rejects.toThrow(/admission number/);
    await expect(decideParentLink(c, org, HEAD, wrong.linkId, { decision: "reject" })).rejects.toThrow(/Say why/);
    await decideParentLink(c, org, HEAD, wrong.linkId, { decision: "reject", note: "Name doesn't match our records" });
    await decideParentLink(c, org, HEAD, right.linkId, { decision: "approve", note: "Father confirmed at the office" });
    expect(await parentCanSeeFamily(c, P2, await fam("73"))).toBe(true);
    await expect(decideParentLink(c, org, HEAD, right.linkId, { decision: "reject", note: "again" })).rejects.toThrow(/already been decided/);
    const rej = (await parentLinks(c, P2)).find((l) => l.id === wrong.linkId)!;
    expect(rej.note).toBe("Name doesn't match our records");
  });

  it("revocation sticks: the email on record no longer re-links automatically", async () => {
    const link = (await parentLinks(c, P1))[0];
    await expect(revokeParentLink(c, org, HEAD, link.id, "")).rejects.toThrow(/reason/);
    await revokeParentLink(c, org, HEAD, link.id, "Court order on file");
    expect(await parentCanSeeFamily(c, P1, await fam("71"))).toBe(false);
    expect(await autoLinkByEmail(c, P1, "grace@example.com")).toBe(0);
    const again = await requestParentLink(c, P1, "grace@example.com", { orgId: org, admission: "71", firstName: "Amani", relationship: "Mother" });
    expect(again.status).toBe("pending"); // goes to staff instead of auto-linking
    await expect(c.query(`update parent_links set status = 'approved' where id = $1`, [link.id])).rejects.toThrow(/closed/);
    await expect(c.query(`update parent_link_events set note = 'x' where link_id = $1`, [link.id])).rejects.toThrow();
    await cancelParentLink(c, P1, again.linkId);
    await expect(cancelParentLink(c, P2, again.linkId)).rejects.toThrow();
  });

  it("respects the school switching auto-linking off", async () => {
    await c.query(`insert into auth.users (id, email) values ('00000000-0000-4000-a000-0000000000e4', 'grace2@example.com') on conflict do nothing`);
    await c.query(`update guardians set email = 'grace2@example.com' where org_id = $1 and email = 'grace@example.com'`, [org]);
    await setParentSettings(c, org, { autoLink: false, familyLinks: true });
    expect(await autoLinkByEmail(c, "00000000-0000-4000-a000-0000000000e4", "grace2@example.com")).toBe(0);
    const r = await requestParentLink(c, "00000000-0000-4000-a000-0000000000e4", "grace2@example.com", { orgId: org, admission: "71", firstName: "Amani", relationship: "Mother" });
    expect(r.status).toBe("pending");
    await setParentSettings(c, org, { autoLink: true, familyLinks: true });
  });

  it("slows down guessing", async () => {
    for (let i = 0; i < 10; i++) await requestParentLink(c, P3, "probe@example.com", { orgId: org, admission: String(100 + i), firstName: "Xx", relationship: "Uncle" }).catch(() => undefined);
    await expect(requestParentLink(c, P3, "probe@example.com", { orgId: org, admission: "73", firstName: "Chebet", relationship: "Uncle" })).rejects.toThrow(/too_many/);
    expect(await parentCanSeeFamily(c, P3, await fam("73"))).toBe(false);
  });
});
