import type pg from "pg";
import type { School } from "@shulife/demo";

/**
 * Academics (masterplan v3 §8). Marks are entered as a draft, submitted, approved by
 * someone other than the submitter, then published. Only published results are ever
 * returned to parents. Every status change and every change to an existing mark is
 * written to academic_changes (append-only).
 */
type Db = pg.PoolClient | pg.Client;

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
const log = (db: Db, org: string, assessment: string, actor: string, action: string, extra: { learner?: string; subject?: string; before?: unknown; after?: unknown; reason?: string } = {}) =>
  db.query(`insert into academic_changes (org_id, assessment_id, learner_id, subject_id, action, before, after, reason, actor) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [
    org, assessment, extra.learner ?? null, extra.subject ?? null, action,
    extra.before === undefined ? null : JSON.stringify(extra.before), extra.after === undefined ? null : JSON.stringify(extra.after), extra.reason ?? null, actor,
  ]);
const iso = (d: Date | string | null) => (d ? (d instanceof Date ? d.toISOString() : new Date(d).toISOString()) : null);

/* ---------- Modules ---------- */

export async function getModules(db: Db, org: string): Promise<{ attendance: boolean }> {
  const m = (await db.query(`select modules from organisations where id = $1`, [org])).rows[0]?.modules ?? {};
  return { attendance: Boolean(m.attendance) };
}
export async function setModule(db: Db, org: string, module: "attendance", on: boolean) {
  await db.query(`update organisations set modules = modules || jsonb_build_object($2::text, $3::boolean) where id = $1`, [org, module, on]);
}

/* ---------- Subjects and grading ---------- */

export type Subject = { id: string; code: string; name: string; gradeCodes: string[] };
export async function listSubjects(db: Db, org: string): Promise<Subject[]> {
  return (await db.query(`select * from subjects where org_id = $1 and archived_at is null order by sort_order, name`, [org])).rows.map((r) => ({ id: r.id, code: r.code, name: r.name, gradeCodes: r.grade_codes ?? [] }));
}
export async function saveSubject(db: Db, org: string, actor: string, s: { code: string; name: string; gradeCodes: string[] }) {
  await db.query(
    `insert into subjects (org_id, code, name, grade_codes, sort_order, created_by) values ($1,$2,$3,$4,(select coalesce(max(sort_order), 0) + 1 from subjects where org_id = $1),$5)
     on conflict (org_id, code) do update set name = excluded.name, grade_codes = excluded.grade_codes, archived_at = null`,
    [org, s.code, s.name, s.gradeCodes, actor],
  );
}
export async function archiveSubject(db: Db, org: string, id: string) {
  await db.query(`update subjects set archived_at = now() where id = $1 and org_id = $2`, [id, org]);
}

export type Band = { label: string; description: string | null; minPct: number };
/** A neutral default (competency levels) until the school sets its own. */
export const DEFAULT_BANDS: Band[] = [
  { label: "EE", description: "Exceeding expectations", minPct: 75 },
  { label: "ME", description: "Meeting expectations", minPct: 50 },
  { label: "AE", description: "Approaching expectations", minPct: 25 },
  { label: "BE", description: "Below expectations", minPct: 0 },
];
export async function listBands(db: Db, org: string): Promise<{ bands: Band[]; custom: boolean }> {
  const r = (await db.query(`select label, description, min_pct from grading_bands where org_id = $1 order by min_pct desc`, [org])).rows;
  return r.length ? { bands: r.map((x) => ({ label: x.label, description: x.description, minPct: Number(x.min_pct) })), custom: true } : { bands: DEFAULT_BANDS, custom: false };
}
export async function saveBands(db: Db, org: string, bands: Band[]) {
  if (!bands.length || !bands.some((b) => b.minPct === 0)) throw new Error("The lowest band must start at 0%.");
  if (new Set(bands.map((b) => b.label)).size !== bands.length) throw new Error("Each band needs a different label.");
  return tx(db, async () => {
    await db.query(`delete from grading_bands where org_id = $1`, [org]);
    for (const b of bands) await db.query(`insert into grading_bands (org_id, label, description, min_pct) values ($1,$2,$3,$4)`, [org, b.label, b.description, b.minPct]);
  });
}
/** The band for a mark: the highest band whose minimum the percentage reaches. */
export function bandFor(marks: number, max: number, bands: Band[]): Band | null {
  const pct = (marks / max) * 100;
  return [...bands].sort((a, b) => b.minPct - a.minPct).find((b) => pct >= b.minPct) ?? null;
}

/* ---------- Assessments ---------- */

export type Assessment = {
  id: string; termId: string; name: string; kind: string; gradeCode: string; streamIds: string[]; subjectIds: string[]; maxMarks: number; status: string;
  createdBy: string | null; submittedBy: string | null; submittedAt: string | null; approvedAt: string | null; publishedAt: string | null; withdrawnReason: string | null; createdAt: string;
};
const row = (r: Record<string, any>): Assessment => ({
  id: r.id, termId: r.term_id, name: r.name, kind: r.kind, gradeCode: r.grade_code, streamIds: r.stream_ids ?? [], subjectIds: r.subject_ids ?? [], maxMarks: Number(r.max_marks), status: r.status,
  createdBy: r.created_by, submittedBy: r.submitted_by, submittedAt: iso(r.submitted_at), approvedAt: iso(r.approved_at), publishedAt: iso(r.published_at), withdrawnReason: r.withdrawn_reason, createdAt: iso(r.created_at)!,
});

export async function createAssessment(db: Db, org: string, actor: string, a: { termId: string; name: string; kind: string; gradeCode: string; streamIds: string[]; subjectIds: string[]; maxMarks: number }) {
  if (!a.subjectIds.length) throw new Error("Choose at least one subject.");
  const r = await db.query(
    `insert into assessments (org_id, term_id, name, kind, grade_code, stream_ids, subject_ids, max_marks, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [org, a.termId, a.name, a.kind, a.gradeCode, a.streamIds, a.subjectIds, a.maxMarks, actor],
  );
  await log(db, org, r.rows[0].id, actor, "assessment.created", { after: a });
  return r.rows[0].id as string;
}
export async function listAssessments(db: Db, org: string): Promise<(Assessment & { entered: number })[]> {
  const r = await db.query(
    `select a.*, (select count(*) from assessment_results x where x.assessment_id = a.id and (x.marks is not null or x.absent))::int entered
     from assessments a where a.org_id = $1 order by a.created_at desc limit 300`,
    [org],
  );
  return r.rows.map((x) => ({ ...row(x), entered: x.entered }));
}
export async function getAssessment(db: Db, org: string, id: string): Promise<Assessment | null> {
  const r = (await db.query(`select * from assessments where id = $1 and org_id = $2`, [id, org])).rows[0];
  return r ? row(r) : null;
}

/** The learners an assessment covers (active, in its grade and streams), optionally limited to a teacher's classes. */
export function assessmentLearners(s: School, a: Pick<Assessment, "gradeCode" | "streamIds">, limitToStreams?: string[]) {
  return s.learners
    .filter((l) => l.status === "active" && l.gradeCode === a.gradeCode && (!a.streamIds.length || a.streamIds.includes(l.streamId)) && (!limitToStreams || limitToStreams.includes(l.streamId)))
    .sort((x, y) => x.lastName.localeCompare(y.lastName) || x.firstName.localeCompare(y.firstName));
}

export type MarkInput = { learnerId: string; subjectId: string; marks: number | null; absent: boolean; comment: string | null };
export type ResultRow = { learnerId: string; subjectId: string; marks: number | null; absent: boolean; comment: string | null };

export async function getResults(db: Db, org: string, assessmentId: string): Promise<ResultRow[]> {
  return (await db.query(`select learner_id, subject_id, marks, absent, comment from assessment_results where org_id = $1 and assessment_id = $2`, [org, assessmentId])).rows.map((r) => ({
    learnerId: r.learner_id, subjectId: r.subject_id, marks: r.marks === null ? null : Number(r.marks), absent: r.absent, comment: r.comment,
  }));
}

/**
 * Save marks for a draft assessment. `allowed` is the set of learners the person may mark
 * (their classes); anything else, an unknown subject or a mark above the maximum is refused.
 * Changes to marks that already existed are logged with the old and new values.
 */
export async function saveMarks(db: Db, org: string, actor: string, assessmentId: string, entries: MarkInput[], allowed: Set<string>) {
  return tx(db, async () => {
    const a = (await db.query(`select * from assessments where id = $1 and org_id = $2 for update`, [assessmentId, org])).rows[0];
    if (!a) throw new Error("Assessment not found");
    if (a.status !== "draft") throw new Error("Marks can only be changed while the assessment is a draft. Reopen it to make corrections.");
    const max = Number(a.max_marks);
    const subjects = new Set<string>(a.subject_ids);
    const existing = new Map((await db.query(`select learner_id, subject_id, marks, absent, comment from assessment_results where assessment_id = $1`, [assessmentId])).rows.map((r) => [`${r.learner_id}|${r.subject_id}`, r]));
    let saved = 0;
    for (const e of entries) {
      if (!allowed.has(e.learnerId)) throw new Error("You can only enter marks for learners in your classes.");
      if (!subjects.has(e.subjectId)) throw new Error("That subject isn’t part of this assessment.");
      if (e.marks !== null && (!(e.marks >= 0) || e.marks > max)) throw new Error(`Marks must be between 0 and ${max}.`);
      const prev = existing.get(`${e.learnerId}|${e.subjectId}`);
      const same = prev && (prev.marks === null ? null : Number(prev.marks)) === e.marks && prev.absent === e.absent && (prev.comment ?? null) === (e.comment ?? null);
      if (same || (!prev && e.marks === null && !e.absent && !e.comment)) continue;
      await db.query(
        `insert into assessment_results (org_id, assessment_id, learner_id, subject_id, marks, absent, comment, updated_by) values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (assessment_id, learner_id, subject_id) do update set marks = excluded.marks, absent = excluded.absent, comment = excluded.comment, updated_by = excluded.updated_by, updated_at = now()`,
        [org, assessmentId, e.learnerId, e.subjectId, e.absent ? null : e.marks, e.absent, e.comment, actor],
      );
      if (prev) await log(db, org, assessmentId, actor, "mark.changed", { learner: e.learnerId, subject: e.subjectId, before: { marks: prev.marks === null ? null : Number(prev.marks), absent: prev.absent, comment: prev.comment }, after: { marks: e.marks, absent: e.absent, comment: e.comment } });
      saved++;
    }
    return { saved };
  });
}

export type Transition = "submit" | "approve" | "publish" | "withdraw" | "reopen";
const FROM: Record<Transition, string[]> = { submit: ["draft"], approve: ["submitted"], publish: ["approved"], withdraw: ["published"], reopen: ["submitted", "approved", "withdrawn"] };
const TO: Record<Transition, string> = { submit: "submitted", approve: "approved", publish: "published", withdraw: "withdrawn", reopen: "draft" };

/**
 * Move an assessment through its workflow. The approver can't be the person who submitted
 * it. Withdrawing and reopening need a reason. The caller checks the role is allowed.
 */
export async function transitionAssessment(db: Db, org: string, actor: string, id: string, t: Transition, reason?: string) {
  return tx(db, async () => {
    const a = (await db.query(`select * from assessments where id = $1 and org_id = $2 for update`, [id, org])).rows[0];
    if (!a) throw new Error("Assessment not found");
    if (!FROM[t].includes(a.status)) throw new Error(`This assessment is ${a.status}; it can’t be ${t === "reopen" ? "reopened" : `${t}d`} now.`);
    if (t === "approve" && a.submitted_by === actor) throw new Error("Someone other than the person who submitted the marks must approve them.");
    if ((t === "withdraw" || t === "reopen") && !(reason && reason.trim().length >= 3)) throw new Error("Give a reason.");
    if (t === "submit") {
      const n = Number((await db.query(`select count(*) from assessment_results where assessment_id = $1 and (marks is not null or absent)`, [id])).rows[0].count);
      if (!n) throw new Error("Enter some marks before submitting.");
    }
    const sets: Record<Transition, string> = {
      submit: "submitted_by = $3, submitted_at = now()",
      approve: "approved_by = $3, approved_at = now()",
      publish: "published_by = $3, published_at = now()",
      withdraw: "withdrawn_by = $3, withdrawn_at = now(), withdrawn_reason = $4",
      reopen: "approved_by = null, approved_at = null, submitted_by = null, submitted_at = null",
    };
    const params: unknown[] = [id, org, actor];
    if (t === "withdraw") params.push(reason);
    await db.query(`update assessments set status = '${TO[t]}', ${sets[t]} where id = $1 and org_id = $2 and $3::uuid is not null`, params);
    await log(db, org, id, actor, `status.${TO[t]}`, { before: a.status, after: TO[t], reason });
  });
}

export async function assessmentHistory(db: Db, org: string, id: string) {
  return (await db.query(`select action, learner_id, subject_id, before, after, reason, actor, at from academic_changes where org_id = $1 and assessment_id = $2 order by at desc limit 200`, [org, id])).rows.map((r) => ({
    action: r.action as string, learnerId: r.learner_id as string | null, subjectId: r.subject_id as string | null, before: r.before, after: r.after, reason: r.reason as string | null, actor: r.actor as string | null, at: iso(r.at)!,
  }));
}

/* ---------- Parent view: published results only ---------- */

export type PublishedResult = {
  assessmentId: string; name: string; kind: string; termId: string; publishedAt: string; maxMarks: number;
  learnerId: string; subjects: { subjectId: string; name: string; marks: number | null; absent: boolean; band: Band | null; comment: string | null }[];
};

/**
 * Results for the given learners from assessments that are published now. Draft,
 * submitted, approved and withdrawn assessments are never returned.
 */
export async function publishedResultsFor(db: Db, org: string, learnerIds: string[]): Promise<PublishedResult[]> {
  if (!learnerIds.length) return [];
  const r = await db.query(
    `select a.id, a.name, a.kind, a.term_id, a.published_at, a.max_marks, x.learner_id, x.subject_id, x.marks, x.absent, x.comment, s.name subject_name, s.sort_order
     from assessments a join assessment_results x on x.assessment_id = a.id join subjects s on s.id = x.subject_id
     where a.org_id = $1 and x.org_id = $1 and a.status = 'published' and x.learner_id = any($2::uuid[])
     order by a.published_at desc, s.sort_order, s.name`,
    [org, learnerIds],
  );
  const { bands } = await listBands(db, org);
  const out = new Map<string, PublishedResult>();
  for (const x of r.rows) {
    const key = `${x.id}|${x.learner_id}`;
    if (!out.has(key)) out.set(key, { assessmentId: x.id, name: x.name, kind: x.kind, termId: x.term_id, publishedAt: iso(x.published_at)!, maxMarks: Number(x.max_marks), learnerId: x.learner_id, subjects: [] });
    const marks = x.marks === null ? null : Number(x.marks);
    out.get(key)!.subjects.push({ subjectId: x.subject_id, name: x.subject_name, marks, absent: x.absent, band: marks === null ? null : bandFor(marks, Number(x.max_marks), bands), comment: x.comment });
  }
  return [...out.values()];
}

/* ---------- Attendance ---------- */

export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export async function getRegister(db: Db, org: string, streamId: string, date: string) {
  return new Map<string, { status: AttendanceStatus; note: string | null }>(
    (await db.query(`select learner_id, status, note from attendance_records where org_id = $1 and stream_id = $2 and on_date = $3`, [org, streamId, date])).rows.map((r) => [r.learner_id, { status: r.status, note: r.note }]),
  );
}

export async function saveRegister(db: Db, org: string, actor: string, streamId: string, date: string, entries: { learnerId: string; status: AttendanceStatus; note: string | null }[], allowed: Set<string>) {
  if (date > new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10)) throw new Error("You can’t mark a register for a future date.");
  return tx(db, async () => {
    for (const e of entries) {
      if (!allowed.has(e.learnerId)) throw new Error("That learner isn’t in this class.");
      await db.query(
        `insert into attendance_records (org_id, learner_id, stream_id, on_date, status, note, recorded_by) values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (learner_id, on_date) do update set status = excluded.status, note = excluded.note, stream_id = excluded.stream_id, recorded_by = excluded.recorded_by, recorded_at = now()`,
        [org, e.learnerId, streamId, date, e.status, e.note, actor],
      );
    }
    await db.query(`insert into audit_log (org_id, actor, action, entity, entity_id, detail) values ($1,$2,'attendance.saved','streams',$3,$4)`, [org, actor, streamId, JSON.stringify({ date, learners: entries.length, absent: entries.filter((e) => e.status === "absent").length })]);
  });
}

/** Attendance between two dates for each learner: counts and the days they weren't present. */
export async function attendanceSummary(db: Db, org: string, learnerIds: string[], from: string, to: string) {
  const out = new Map<string, { present: number; absent: number; late: number; excused: number; days: { date: string; status: AttendanceStatus; note: string | null }[] }>();
  for (const id of learnerIds) out.set(id, { present: 0, absent: 0, late: 0, excused: 0, days: [] });
  if (!learnerIds.length) return out;
  const r = await db.query(`select learner_id, on_date, status, note from attendance_records where org_id = $1 and learner_id = any($2::uuid[]) and on_date between $3 and $4 order by on_date desc`, [org, learnerIds, from, to]);
  for (const x of r.rows) {
    const s = out.get(x.learner_id)!;
    s[x.status as AttendanceStatus]++;
    if (x.status !== "present") s.days.push({ date: x.on_date instanceof Date ? `${x.on_date.getFullYear()}-${String(x.on_date.getMonth() + 1).padStart(2, "0")}-${String(x.on_date.getDate()).padStart(2, "0")}` : String(x.on_date).slice(0, 10), status: x.status, note: x.note });
  }
  return out;
}
