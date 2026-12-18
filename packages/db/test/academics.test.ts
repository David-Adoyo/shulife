import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { groupFamilies, mapColumns, parseCsv, validateImport } from "@shulife/core";
import type { School } from "@shulife/demo";
import { assessmentHistory, assessmentLearners, attendanceSummary, bandFor, createAssessment, DEFAULT_BANDS, getResults, importLearners, loadSchool, publishedResultsFor, saveClasses, saveDetails, saveMarks, saveRegister, saveSubject, listSubjects, transitionAssessment } from "../src";

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
const TEACHER = "00000000-0000-4000-a000-0000000000a1";
const HEAD = "00000000-0000-4000-a000-0000000000a2";

d("Academics", () => {
  let c: pg.Client;
  let s: School;
  let org: string;
  let maths: string;
  let eng: string;
  beforeAll(async () => {
    c = new pg.Client({ connectionString: url });
    await c.connect();
    org = (await c.query(`insert into organisations (name) values ('Academics Test School') returning id`)).rows[0].id;
    await saveDetails(c, org, HEAD, { name: "Academics Test School", county: "Nakuru", phone: "0700000002", familyPrefix: "ATS", campuses: [{ name: "Main", code: "ATS", paybill: "600300" }] });
    await saveClasses(c, org, HEAD, { grades: ["G4", "G5"], streams: ["East", "West"], term: { year: 2027, number: 1, opens: "2027-01-04", closes: "2027-04-02", due: "2027-01-15" } });
    const rows = parseCsv(["Adm,First Name,Surname,Class,Stream,Parent,Phone", "21,Amani,Otieno,Grade 4,East,Jane,0711200001", "22,Bao,Kariuki,Grade 4,West,Lucy,0711200002", "23,Cira,Shah,Grade 5,East,Meera,0711200003"].join("\n"));
    const { rows: good } = validateImport(rows.slice(1), mapColumns(rows[0]));
    const campus = (await c.query(`select id from campuses where org_id = $1`, [org])).rows[0].id;
    await importLearners(c, org, HEAD, groupFamilies(good, "ATS"), campus);
    await saveSubject(c, org, HEAD, { code: "MAT", name: "Mathematics", gradeCodes: [] });
    await saveSubject(c, org, HEAD, { code: "ENG", name: "English", gradeCodes: [] });
    s = await loadSchool(c, org, { today: new Date().toISOString() });
    const subs = await listSubjects(c, org);
    maths = subs.find((x) => x.code === "MAT")!.id;
    eng = subs.find((x) => x.code === "ENG")!.id;
  });
  afterAll(async () => c?.end());

  it("only shows parents results once published, and hides them again when withdrawn", async () => {
    const term = s.terms[0].id;
    const id = await createAssessment(c, org, TEACHER, { termId: term, name: "Mid-term exam", kind: "exam", gradeCode: "G4", streamIds: [], subjectIds: [maths, eng], maxMarks: 100 });
    const learners = assessmentLearners(s, { gradeCode: "G4", streamIds: [] });
    expect(learners.map((l) => l.admissionNumber).sort()).toEqual(["21", "22"]);
    const amani = learners.find((l) => l.admissionNumber === "21")!;
    const allowed = new Set(learners.map((l) => l.id));
    await saveMarks(c, org, TEACHER, id, [{ learnerId: amani.id, subjectId: maths, marks: 82, absent: false, comment: "Strong work" }, { learnerId: amani.id, subjectId: eng, marks: 47, absent: false, comment: null }], allowed);

    const visible = async () => (await publishedResultsFor(c, org, [amani.id])).filter((r) => r.assessmentId === id);
    expect(await visible()).toHaveLength(0); // draft
    await transitionAssessment(c, org, TEACHER, id, "submit");
    expect(await visible()).toHaveLength(0); // submitted
    await expect(transitionAssessment(c, org, TEACHER, id, "approve")).rejects.toThrow(/Someone other/);
    await transitionAssessment(c, org, HEAD, id, "approve");
    expect(await visible()).toHaveLength(0); // approved, not yet published
    await expect(saveMarks(c, org, TEACHER, id, [{ learnerId: amani.id, subjectId: maths, marks: 90, absent: false, comment: null }], allowed)).rejects.toThrow(/draft/);
    await transitionAssessment(c, org, HEAD, id, "publish");
    const pub = await visible();
    expect(pub).toHaveLength(1);
    expect(pub[0].subjects.find((x) => x.subjectId === maths)).toMatchObject({ marks: 82, comment: "Strong work", band: { label: "EE" } });
    expect(pub[0].subjects.find((x) => x.subjectId === eng)!.band!.label).toBe("AE");

    await expect(transitionAssessment(c, org, HEAD, id, "withdraw")).rejects.toThrow(/reason/);
    await transitionAssessment(c, org, HEAD, id, "withdraw", "English marks entered against the wrong paper");
    expect(await visible()).toHaveLength(0);

    // Correct, resubmit, approve, publish: the correction is logged with old and new values.
    await transitionAssessment(c, org, HEAD, id, "reopen", "Correcting English");
    await saveMarks(c, org, TEACHER, id, [{ learnerId: amani.id, subjectId: eng, marks: 64, absent: false, comment: null }], allowed);
    await transitionAssessment(c, org, TEACHER, id, "submit");
    await transitionAssessment(c, org, HEAD, id, "approve");
    await transitionAssessment(c, org, HEAD, id, "publish");
    expect((await visible())[0].subjects.find((x) => x.subjectId === eng)!.marks).toBe(64);
    const changed = (await assessmentHistory(c, org, id)).find((h) => h.action === "mark.changed")!;
    expect([changed.before.marks, changed.after.marks]).toEqual([47, 64]);
    await expect(c.query(`delete from academic_changes where org_id = $1`, [org])).rejects.toThrow(/append-only/);
  });

  it("keeps a teacher to their own classes and the maximum mark", async () => {
    const id = await createAssessment(c, org, TEACHER, { termId: s.terms[0].id, name: "CAT 1", kind: "cat", gradeCode: "G4", streamIds: [], subjectIds: [maths], maxMarks: 30 });
    const east = s.streams.find((x) => x.gradeCode === "G4" && x.name === "East")!.id;
    const mine = assessmentLearners(s, { gradeCode: "G4", streamIds: [] }, [east]);
    const other = s.learners.find((l) => l.admissionNumber === "22")!; // West
    expect(mine.map((l) => l.id)).not.toContain(other.id);
    await expect(saveMarks(c, org, TEACHER, id, [{ learnerId: other.id, subjectId: maths, marks: 20, absent: false, comment: null }], new Set(mine.map((l) => l.id)))).rejects.toThrow(/your classes/);
    await expect(saveMarks(c, org, TEACHER, id, [{ learnerId: mine[0].id, subjectId: maths, marks: 31, absent: false, comment: null }], new Set(mine.map((l) => l.id)))).rejects.toThrow(/between 0 and 30/);
    await saveMarks(c, org, TEACHER, id, [{ learnerId: mine[0].id, subjectId: maths, marks: null, absent: true, comment: "Sick" }], new Set(mine.map((l) => l.id)));
    expect((await getResults(c, org, id))[0]).toMatchObject({ absent: true, marks: null });
  });

  it("grades by share of the maximum", () => {
    expect(bandFor(23, 30, DEFAULT_BANDS)!.label).toBe("EE");
    expect(bandFor(0, 30, DEFAULT_BANDS)!.label).toBe("BE");
  });

  it("records attendance per day, refuses future dates and summarises it for parents", async () => {
    const east = s.streams.find((x) => x.gradeCode === "G4" && x.name === "East")!.id;
    const kids = s.learners.filter((l) => l.streamId === east);
    const allowed = new Set(kids.map((l) => l.id));
    await saveRegister(c, org, TEACHER, east, "2026-12-07", kids.map((l) => ({ learnerId: l.id, status: "absent", note: "Unwell" })), allowed);
    await saveRegister(c, org, TEACHER, east, "2026-12-08", kids.map((l) => ({ learnerId: l.id, status: "present", note: null })), allowed);
    await saveRegister(c, org, TEACHER, east, "2026-12-07", kids.map((l) => ({ learnerId: l.id, status: "late", note: null })), allowed); // correction replaces
    const sum = (await attendanceSummary(c, org, [kids[0].id], "2026-12-01", "2026-12-31")).get(kids[0].id)!;
    expect([sum.present, sum.absent, sum.late]).toEqual([1, 0, 1]);
    await expect(saveRegister(c, org, TEACHER, east, "2099-01-01", [], allowed)).rejects.toThrow(/future/);
    const west = s.learners.find((l) => l.admissionNumber === "22")!;
    await expect(saveRegister(c, org, TEACHER, east, "2026-12-09", [{ learnerId: west.id, status: "present", note: null }], allowed)).rejects.toThrow(/isn’t in this class/);
  });
});
