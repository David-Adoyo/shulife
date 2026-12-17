import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import { type School } from "@shulife/demo";
import { acknowledgeNotice, createEvent, createNotice, familyEnquiries, familyEvents, familyNotices, listNotices, importLearners, loadSchool, markNoticeRead, saveClasses, saveDetails, noticeDetail, openEnquiry, parentReply, publishNotice, resolveFamilies, respondToEvent, setNoticeStatus, staffReply, type NoticeInput } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const DIRECTOR = "00000000-0000-4000-a000-0000000000d1";
const TEACHER = "00000000-0000-4000-a000-0000000000c1";

const notice = (over: Partial<NoticeInput>): NoticeInput => ({
  title: "Sports day", bodyEn: "Sports day is on Friday.", bodySw: "Siku ya michezo ni Ijumaa.", audience: { kind: "whole_school" },
  priority: "routine", category: "event", requiresAck: false, responsePrompt: null, scheduledFor: null, expiresAt: null, ...over,
});

d("Communication centre", () => {
  let c: pg.Client;
  let s: School;
  let grade4: string[]; // families with a Grade 4 child
  let outsider: string; // a family with no Grade 4 child
  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    // A small real school, set up the way a director would (fresh ids, so it can share the test database).
    const org = (await c.query(`insert into organisations (name) values ('Comms Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, DIRECTOR, { name: "Comms Test School", county: "Nairobi", phone: "0700000000", familyPrefix: "CTS", campuses: [{ name: "Main", code: "CTS", paybill: "600100" }] });
    await saveClasses(c, org, DIRECTOR, { grades: ["G3", "G4", "G5"], streams: ["East", "West"], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    const csv = ["Adm,First Name,Surname,Class,Stream,Parent,Phone",
      "1,Amani,Otieno,Grade 4,East,Jane Otieno,0711000001", "2,Baraka,Otieno,Grade 3,West,Jane Otieno,0711000001",
      "3,Chebet,Kiprop,Grade 4,West,Paul Kiprop,0711000002", "4,Dalia,Shah,Grade 5,East,Meera Shah,0711000003",
      "5,Eli,Mwangi,Grade 3,East,Ann Mwangi,0711000004"].join("\n");
    const rows = parseCsv(csv);
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, DIRECTOR, groupFamilies(good, "CTS"), campus);
    s = await loadSchool(c, org, { today: new Date().toISOString() });
    grade4 = [...resolveFamilies(s, { kind: "grade", ids: ["G4"] }).keys()];
    outsider = s.families.find((f) => !grade4.includes(f.id))!.id;
  });
  afterAll(async () => c?.end());

  it("sends a grade notice only to that grade's families, and records reads and acknowledgements", async () => {
    const { id, families } = await createNotice(c, s, DIRECTOR, notice({ title: "Grade 4 trip", audience: { kind: "grade", ids: ["G4"] }, requiresAck: true, responsePrompt: "Will your child attend?" }), "publish");
    expect(families).toBe(grade4.length);
    expect(families).toBeGreaterThan(0);
    const fam = grade4[0];
    const mine = await familyNotices(c, s.org.id, fam);
    expect(mine.map((n) => n.id)).toContain(id);
    expect((await familyNotices(c, s.org.id, outsider)).map((n) => n.id)).not.toContain(id);

    // Opening ≠ acknowledging; and an outsider can't acknowledge a notice that wasn't sent to them.
    await markNoticeRead(c, s.org.id, fam, id);
    let n = (await familyNotices(c, s.org.id, fam)).find((x) => x.id === id)!;
    expect(n.readAt).not.toBeNull();
    expect(n.acknowledgedAt).toBeNull();
    await acknowledgeNotice(c, s.org.id, fam, id, "Yes");
    n = (await familyNotices(c, s.org.id, fam)).find((x) => x.id === id)!;
    expect(n.acknowledgedAt).not.toBeNull();
    expect(n.response).toBe("Yes");
    await expect(acknowledgeNotice(c, s.org.id, outsider, id, null)).rejects.toThrow();

    const row = (await listNotices(c, s.org.id)).find((x) => x.id === id)!;
    expect([row.recipients, row.read, row.acknowledged, row.responded]).toEqual([grade4.length, 1, 1, 1]);
  });

  it("keeps drafts, future-scheduled and withdrawn notices away from parents", async () => {
    const fam = grade4[0];
    const draft = await createNotice(c, s, DIRECTOR, notice({ title: "Draft" }), "draft");
    const later = await createNotice(c, s, DIRECTOR, notice({ title: "Later", scheduledFor: new Date(Date.now() + 86_400_000).toISOString() }), "publish");
    const gone = await createNotice(c, s, DIRECTOR, notice({ title: "Withdrawn" }), "publish");
    await setNoticeStatus(c, s.org.id, DIRECTOR, gone.id, "withdrawn", "sent in error");
    const ids = (await familyNotices(c, s.org.id, fam)).map((n) => n.id);
    expect(ids).not.toContain(draft.id);
    expect(ids).not.toContain(later.id);
    expect(ids).not.toContain(gone.id);
  });

  it("needs someone else to approve a class teacher's notice, limited to their classes", async () => {
    const stream = s.streams.find((st) => st.gradeCode === "G4")!;
    const { id } = await createNotice(c, s, TEACHER, notice({ title: "Class notice", audience: { kind: "whole_school" } }), "submit", [stream.id]);
    await expect(publishNotice(c, s, TEACHER, id)).rejects.toThrow(/Someone else/);
    const { families } = await publishNotice(c, s, DIRECTOR, id);
    const inClass = new Set(s.learners.filter((l) => l.streamId === stream.id && l.status === "active").map((l) => l.familyId));
    expect(families).toBe(inClass.size);
    const detail = await noticeDetail(c, s.org.id, id);
    expect(detail!.recipients.every((r) => inClass.has(r.familyId))).toBe(true);
  });

  it("puts events on the right families' calendars and takes RSVPs", async () => {
    const { id } = await createEvent(c, s, DIRECTOR, { title: "Parents' meeting", description: null, kind: "meeting", date: "2027-02-20", startTime: "09:00", endTime: "11:00", location: "Main hall", audience: { kind: "grade", ids: ["G4"] }, rsvp: true, deadline: null });
    const fam = grade4[0];
    const ev = (await familyEvents(c, s.org.id, fam)).find((e) => e.id === id)!;
    expect(ev.startsAt).toBe("2027-02-20T06:00:00.000Z"); // 09:00 Nairobi
    await respondToEvent(c, s.org.id, fam, id, "yes");
    expect((await familyEvents(c, s.org.id, fam)).find((e) => e.id === id)!.response).toBe("yes");
    expect((await familyEvents(c, s.org.id, outsider)).map((e) => e.id)).not.toContain(id);
    await expect(respondToEvent(c, s.org.id, outsider, id, "yes")).rejects.toThrow();
  });

  it("routes an enquiry to staff and back, and keeps it private to the family", async () => {
    const fam = grade4[0];
    const id = await openEnquiry(c, s.org.id, fam, "Parent", "fees", "Statement question", "Why is lunch on my statement?");
    await staffReply(c, s.org.id, DIRECTOR, "Bursar", id, "Your child takes lunch; you can opt out next term.", false);
    const t = (await familyEnquiries(c, s.org.id, fam)).find((x) => x.id === id)!;
    expect(t.status).toBe("answered");
    expect(t.messages.map((m) => m.direction)).toEqual(["in", "out"]);
    expect((await familyEnquiries(c, s.org.id, outsider)).map((x) => x.id)).not.toContain(id);
    await expect(parentReply(c, s.org.id, outsider, id, "Me", "Hello")).rejects.toThrow();
  });
});
