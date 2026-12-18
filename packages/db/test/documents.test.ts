import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import type { School } from "@shulife/demo";
import { approveDocumentJob, correctCell, discardDocumentJob, documentEvents, documentRows, familyDocuments, importLearners, loadSchool, remapColumns, resolveRow, revokeDocumentJob, revokeDocumentRecord, saveClasses, saveDetails, submitDocumentJob, uploadDocument } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const TEACHER = "00000000-0000-4000-a000-0000000000b1";
const HEAD = "00000000-0000-4000-a000-0000000000b2";
const csv = (lines: string[]) => new TextEncoder().encode(lines.join("\n"));

d("Document Intelligence", () => {
  let c: pg.Client;
  let s: School;
  let org: string;
  const kid = (adm: string) => s.learners.find((l) => l.admissionNumber === adm)!;
  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    org = (await c.query(`insert into organisations (name) values ('Docs Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, HEAD, { name: "Docs Test School", county: "Kisumu", phone: "0700000003", familyPrefix: "DTS", campuses: [{ name: "Main", code: "DTS", paybill: "600400" }] });
    await saveClasses(c, org, HEAD, { grades: ["G4", "G5"], streams: ["East", "West"], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Stream,Parent,Phone",
      "31,Amani,Otieno,Grade 4,East,Jane,0711300001", "32,Bao,Kariuki,Grade 4,East,Lucy,0711300002", "33,Cira,Shah,Grade 4,West,Meera,0711300003",
      "34,Dalia,Mwangi,Grade 5,East,Ann,0711300004"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, HEAD, groupFamilies(good, "DTS"), campus);
    s = await loadSchool(c, org, { today: new Date().toISOString() });
  });
  afterAll(async () => c?.end());

  it("holds exceptions for review, needs a second person to approve, and gives each family only their own row", async () => {
    const file = csv([
      "Mid-term results",
      "Adm No,Name,MAT,ENG",
      "31,Amani Otieno,82,71",        // exact
      ",Bao Kariuki,64,58",           // name only → probable
      "34,Dalia Mwangi,90,88",        // grade 5 learner → conflict (outside scope)
      "99,Someone Else,40,40",        // unknown → unmatched
      "Class mean,,69,64",            // summary → excluded automatically
    ]);
    const up = await uploadDocument(c, s, TEACHER, { title: "Mid-term results", kind: "results", termId: s.terms[0].id, gradeCode: "G4", streamIds: [], fileName: "midterm.csv", bytes: file });
    expect(up.ok).toBe(true);
    const job = (up as { id: string }).id;
    let rows = await documentRows(c, org, job);
    expect(rows.map((r) => [r.matchStatus, r.resolution])).toEqual([["exact", "auto"], ["probable", "pending"], ["conflict", "pending"], ["unmatched", "pending"], ["excluded", "excluded"]]);

    // The same file can't be uploaded twice while the first is active.
    expect((await uploadDocument(c, s, TEACHER, { title: "Again", kind: "results", termId: null, gradeCode: "G4", streamIds: [], fileName: "midterm.csv", bytes: file })).ok).toBe(false);

    await expect(submitDocumentJob(c, org, TEACHER, job)).rejects.toThrow(/still need/);
    // A Grade 5 learner can't be assigned to a Grade 4 document.
    await expect(resolveRow(c, s, TEACHER, job, rows[2].id, { action: "assign", learnerId: kid("34").id })).rejects.toThrow(/isn’t in the grade/);
    // The same learner can't be on two rows.
    await expect(resolveRow(c, s, TEACHER, job, rows[3].id, { action: "assign", learnerId: kid("31").id })).rejects.toThrow(/already on row/);

    await resolveRow(c, s, TEACHER, job, rows[1].id, { action: "confirm" });
    await resolveRow(c, s, TEACHER, job, rows[2].id, { action: "exclude", reason: "Grade 5 learner on the wrong sheet" });
    await resolveRow(c, s, TEACHER, job, rows[3].id, { action: "assign", learnerId: kid("33").id });
    await correctCell(c, org, TEACHER, job, rows[0].id, 2, "83");
    await expect(correctCell(c, org, TEACHER, job, rows[0].id, 0, "32")).rejects.toThrow(/Identity columns/);

    await submitDocumentJob(c, org, TEACHER, job);
    await expect(correctCell(c, org, TEACHER, job, rows[0].id, 2, "84")).rejects.toThrow(/waiting for approval/);
    // Nothing is visible before approval.
    expect(await familyDocuments(c, org, [kid("31").id])).toEqual([]);
    // The uploader can't approve their own batch.
    await expect(approveDocumentJob(c, org, TEACHER, job)).rejects.toThrow(/Someone other/);
    expect(await approveDocumentJob(c, org, HEAD, job)).toBe(3);

    const amani = await familyDocuments(c, org, [kid("31").id]);
    expect(amani).toHaveLength(1);
    expect(amani[0].fields).toEqual([{ label: "MAT", value: "83" }, { label: "ENG", value: "71" }]);
    // No other learner's values or the identity columns are in the record.
    expect(JSON.stringify(amani[0].fields)).not.toMatch(/Amani|Bao|Cira|Dalia|"31"|"64"|"58"/);
    expect(await familyDocuments(c, org, [kid("34").id])).toEqual([]); // excluded row: nothing sent
    const cira = await familyDocuments(c, org, [kid("33").id]);
    expect(cira[0].fields).toEqual([{ label: "MAT", value: "40" }, { label: "ENG", value: "40" }]);

    // Withdraw one record, then the whole batch.
    rows = await documentRows(c, org, job);
    await revokeDocumentRecord(c, org, HEAD, job, rows[3].record!.id, "Sent to the wrong learner");
    expect(await familyDocuments(c, org, [kid("33").id])).toEqual([]);
    expect(await familyDocuments(c, org, [kid("31").id])).toHaveLength(1);
    await revokeDocumentJob(c, org, HEAD, job, "Marks were entered wrongly");
    expect(await familyDocuments(c, org, [kid("31").id, kid("32").id])).toEqual([]);

    const ev = (await documentEvents(c, org, job)).map((e) => e.action);
    for (const a of ["uploaded", "row.confirmed", "row.excluded", "row.assigned", "cell.corrected", "submitted", "approved", "record.revoked", "revoked"]) expect(ev).toContain(a);
    await expect(c.query(`update document_events set action = 'x' where job_id = $1`, [job])).rejects.toThrow();
  });

  it("lets staff re-map columns and discards a batch along with its source file", async () => {
    const up = await uploadDocument(c, s, TEACHER, { title: "Class list", kind: "other", termId: null, gradeCode: "G4", streamIds: [s.streams.find((x) => x.gradeCode === "G4" && x.name === "East")!.id], fileName: "list.csv",
      bytes: csv(["Learner,Number,Remarks", "Amani Otieno,31,Good", "Cira Shah,33,Fine"]) });
    expect(up.ok).toBe(true);
    const job = (up as { id: string }).id;
    // "Number" isn't recognised, so rows match on name; Cira is in West, outside the selected class.
    let rows = await documentRows(c, org, job);
    expect(rows.map((r) => r.matchStatus)).toEqual(["probable", "unmatched"]);
    await remapColumns(c, s, TEACHER, job, ["name", "admission", "field"]);
    rows = await documentRows(c, org, job);
    expect(rows.map((r) => r.matchStatus)).toEqual(["exact", "conflict"]);
    await discardDocumentJob(c, org, TEACHER, job, "Wrong class list");
    expect((await c.query(`select count(*)::int as n from document_sources where job_id = $1`, [job])).rows[0].n).toBe(0);
    await expect(resolveRow(c, s, TEACHER, job, rows[1].id, { action: "exclude", reason: "x x x" })).rejects.toThrow(/no longer be changed/);
  });

  it("refuses files it can't read and sheets without an identity column", async () => {
    const bad = await uploadDocument(c, s, TEACHER, { title: "Old", kind: "results", termId: null, gradeCode: "G4", streamIds: [], fileName: "old.xls", bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]) });
    expect(bad.ok).toBe(false);
    const noId = await uploadDocument(c, s, TEACHER, { title: "Marks", kind: "results", termId: null, gradeCode: "G4", streamIds: [], fileName: "m.csv", bytes: csv(["MAT,ENG", "80,70"]) });
    expect(noId).toMatchObject({ ok: false, error: expect.stringMatching(/admission number or name/) });
  });
});
