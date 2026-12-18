import { createHash } from "node:crypto";
import type pg from "pg";
import type { School } from "@shulife/demo";
import { detectColumns, gradeName, matchRows, readRows, type ColumnRole, type MatchStatus, type RegisterLearner } from "@shulife/core";
import { extractTable } from "./extract";

/**
 * Document Intelligence (masterplan v3 §9).
 *
 *   upload → review (staff resolve every exception) → submit → approve (not the uploader)
 *   → each learner gets a private record → revoke if something was wrong
 *
 * Families only ever receive their own learner's record. The original file and the other
 * rows stay with the school. Every decision is written to document_events (append-only).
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
const log = (db: Db, org: string, job: string, actor: string, action: string, extra: { row?: string; before?: unknown; after?: unknown; reason?: string } = {}) =>
  db.query(`insert into document_events (org_id, job_id, row_id, action, before, after, reason, actor) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [
    org, job, extra.row ?? null, action,
    extra.before === undefined ? null : JSON.stringify(extra.before), extra.after === undefined ? null : JSON.stringify(extra.after), extra.reason ?? null, actor,
  ]);
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);

export const DOC_KINDS = { results: "Results", report: "Report or remarks", other: "Other record" } as const;
export type DocKind = keyof typeof DOC_KINDS;
export type ColumnRoleName = ColumnRole;
export const COLUMN_ROLES: Record<ColumnRole, string> = { admission: "Admission number", name: "Full name", firstName: "First name", lastName: "Surname", class: "Class (sent to parents)", index: "Row number (ignored)", field: "Value (sent to parents)" };
export type JobStatus = "review" | "awaiting_approval" | "distributed" | "revoked" | "discarded";
const ROLES: ColumnRole[] = ["admission", "name", "firstName", "lastName", "class", "index", "field"];

export function registerFor(s: School): RegisterLearner[] {
  const stream = new Map(s.streams.map((x) => [x.id, x]));
  return s.learners
    .filter((l) => l.status === "active")
    .map((l) => ({ id: l.id, admission: l.admissionNumber, firstName: l.firstName, lastName: l.lastName, gradeCode: l.gradeCode, streamId: l.streamId, label: `${gradeName(l.gradeCode)} ${stream.get(l.streamId)?.name ?? ""}`.trim() }));
}

type RowInsert = ReturnType<typeof readRows>[number] & { match: ReturnType<typeof matchRows>[number] };
async function insertRows(db: Db, org: string, job: string, rows: RowInsert[]) {
  for (const r of rows) {
    const auto = r.match.status === "exact";
    const excluded = r.match.status === "excluded";
    await db.query(
      `insert into document_rows (org_id, job_id, row_no, cells, admission, name, match_status, method, confidence, candidates, note, learner_id, suggested_learner_id, resolution, exclude_reason)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14)`,
      [org, job, r.rowNo, r.cells, r.admission, r.name, r.match.status, r.match.method, r.match.confidence, JSON.stringify(r.match.candidates), r.match.note,
        r.match.learnerId, auto ? "auto" : excluded ? "excluded" : "pending", excluded ? r.match.note : null],
    );
  }
}
function analyse(table: string[][], s: School, scope: { gradeCode: string; streamIds: string[] }, cols?: { headerRow: number; headers: string[]; roles: ColumnRole[] }) {
  const c = cols ?? detectColumns(table);
  const rows = readRows(table, c);
  const matches = matchRows(rows, registerFor(s), scope);
  return { cols: c, rows: rows.map((r, i) => ({ ...r, match: matches[i] })) };
}

/* ---------- Upload ---------- */

export type UploadInput = { title: string; kind: DocKind; termId: string | null; gradeCode: string; streamIds: string[]; fileName: string; bytes: Uint8Array };
export type UploadResult = { ok: true; id: string } | { ok: false; error: string };

export async function uploadDocument(db: Db, s: School, actor: string, u: UploadInput): Promise<UploadResult> {
  const org = s.org.id;
  if (!s.grades.includes(u.gradeCode)) return { ok: false, error: "Choose the grade this document is for." };
  if (u.streamIds.some((id) => !s.streams.some((x) => x.id === id && x.gradeCode === u.gradeCode))) return { ok: false, error: "Those classes aren’t in the selected grade." };
  const ex = await extractTable(u.fileName, u.bytes);
  if (!ex.ok) return { ok: false, error: ex.error };
  const sha = createHash("sha256").update(u.bytes).digest("hex");
  const same = (await db.query(`select title from document_jobs where org_id = $1 and sha256 = $2 and status in ('review','awaiting_approval','distributed')`, [org, sha])).rows[0];
  if (same) return { ok: false, error: `This exact file was already uploaded as “${same.title}”.` };
  const { cols, rows } = analyse(ex.table, s, u);
  if (!cols.roles.some((r) => r === "admission" || r === "name" || r === "lastName"))
    return { ok: false, error: "We couldn’t find an admission number or name column. Make sure the sheet has a header row such as “Adm No” and “Name”." };
  if (!rows.length) return { ok: false, error: "The document has a header row but no learner rows under it." };
  const ext = u.fileName.split(".").pop()?.toLowerCase() ?? "";
  return tx(db, async () => {
    const id = (await db.query(
      `insert into document_jobs (org_id, term_id, title, kind, grade_code, stream_ids, file_name, file_type, file_size, sha256, method, confidence, warnings, extracted, header_row, headers, roles, uploaded_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
      [org, u.termId, u.title, u.kind, u.gradeCode, u.streamIds, u.fileName.slice(0, 200), ext, u.bytes.length, sha, ex.method, ex.confidence, JSON.stringify(ex.warnings), JSON.stringify(ex.table), cols.headerRow, cols.headers, cols.roles, actor],
    )).rows[0].id as string;
    await db.query(`insert into document_sources (job_id, org_id, bytes) values ($1,$2,$3)`, [id, org, Buffer.from(u.bytes)]);
    await insertRows(db, org, id, rows);
    await log(db, org, id, actor, "uploaded", { after: { file: u.fileName, rows: rows.length, method: ex.method } });
    return { ok: true as const, id };
  });
}

/* ---------- Reading ---------- */

export type DocJob = {
  id: string; title: string; kind: DocKind; termId: string | null; gradeCode: string; streamIds: string[];
  fileName: string; fileType: string; fileSize: number; method: string; confidence: number; warnings: string[];
  headerRow: number; headers: string[]; roles: ColumnRole[]; status: JobStatus;
  uploadedBy: string; submittedBy: string | null; approvedBy: string | null; approvedAt: string | null;
  revokedAt: string | null; revokedReason: string | null; discardedReason: string | null; createdAt: string;
};
const jobRow = (r: Record<string, any>): DocJob => ({
  id: r.id, title: r.title, kind: r.kind, termId: r.term_id, gradeCode: r.grade_code, streamIds: r.stream_ids ?? [],
  fileName: r.file_name, fileType: r.file_type, fileSize: r.file_size, method: r.method, confidence: Number(r.confidence), warnings: r.warnings ?? [],
  headerRow: r.header_row, headers: r.headers, roles: r.roles, status: r.status,
  uploadedBy: r.uploaded_by, submittedBy: r.submitted_by, approvedBy: r.approved_by, approvedAt: iso(r.approved_at),
  revokedAt: iso(r.revoked_at), revokedReason: r.revoked_reason, discardedReason: r.discarded_reason, createdAt: iso(r.created_at)!,
});

export type JobSummary = DocJob & { rows: number; ready: number; pending: number; excluded: number; records: number; viewed: number };
export async function listDocumentJobs(db: Db, org: string): Promise<JobSummary[]> {
  const { rows } = await db.query(
    `select j.*,
       (select count(*) from document_rows r where r.job_id = j.id)::int as n_rows,
       (select count(*) from document_rows r where r.job_id = j.id and r.resolution in ('auto','confirmed','assigned'))::int as n_ready,
       (select count(*) from document_rows r where r.job_id = j.id and r.resolution = 'pending')::int as n_pending,
       (select count(*) from document_rows r where r.job_id = j.id and r.resolution = 'excluded')::int as n_excluded,
       (select count(*) from document_records d where d.job_id = j.id and d.revoked_at is null)::int as n_records,
       (select count(*) from document_records d where d.job_id = j.id and d.revoked_at is null and d.first_viewed_at is not null)::int as n_viewed
     from document_jobs j where j.org_id = $1 order by j.created_at desc limit 200`,
    [org],
  );
  return rows.map((r) => ({ ...jobRow(r), rows: r.n_rows, ready: r.n_ready, pending: r.n_pending, excluded: r.n_excluded, records: r.n_records, viewed: r.n_viewed }));
}

export async function getDocumentJob(db: Db, org: string, id: string): Promise<DocJob | null> {
  const r = (await db.query(`select * from document_jobs where id = $1 and org_id = $2`, [id, org])).rows[0];
  return r ? jobRow(r) : null;
}

export type DocRowView = {
  id: string; rowNo: number; cells: string[]; corrected: Record<string, string>; admission: string | null; name: string | null;
  matchStatus: MatchStatus; method: string; confidence: number; candidates: { learnerId: string; score: number; why: string }[]; note: string | null;
  learnerId: string | null; resolution: "pending" | "auto" | "confirmed" | "assigned" | "excluded"; excludeReason: string | null;
  record: { id: string; viewed: boolean; revokedAt: string | null } | null;
};
export async function documentRows(db: Db, org: string, job: string): Promise<DocRowView[]> {
  const { rows } = await db.query(
    `select r.*, d.id as record_id, d.first_viewed_at, d.revoked_at as record_revoked_at
     from document_rows r left join document_records d on d.row_id = r.id
     where r.job_id = $1 and r.org_id = $2 order by r.row_no`,
    [job, org],
  );
  return rows.map((r) => ({
    id: r.id, rowNo: r.row_no, cells: r.cells, corrected: r.corrected ?? {}, admission: r.admission, name: r.name,
    matchStatus: r.match_status, method: r.method, confidence: Number(r.confidence), candidates: r.candidates ?? [], note: r.note,
    learnerId: r.learner_id, resolution: r.resolution, excludeReason: r.exclude_reason,
    record: r.record_id ? { id: r.record_id, viewed: Boolean(r.first_viewed_at), revokedAt: iso(r.record_revoked_at) } : null,
  }));
}

export async function documentEvents(db: Db, org: string, job: string) {
  const { rows } = await db.query(`select e.*, r.row_no from document_events e left join document_rows r on r.id = e.row_id where e.job_id = $1 and e.org_id = $2 order by e.at desc, e.id desc limit 300`, [job, org]);
  return rows.map((r) => ({ action: r.action as string, rowNo: r.row_no as number | null, before: r.before, after: r.after, reason: r.reason as string | null, actor: r.actor as string | null, at: iso(r.at)! }));
}

/* ---------- Review ---------- */

async function editableJob(db: Db, org: string, job: string): Promise<DocJob> {
  const j = (await db.query(`select * from document_jobs where id = $1 and org_id = $2 for update`, [job, org])).rows[0];
  if (!j) throw new Error("That document no longer exists.");
  if (j.status !== "review") throw new Error(j.status === "awaiting_approval" ? "This batch is waiting for approval. Send it back to review to change it." : "This batch can no longer be changed.");
  return jobRow(j);
}
async function rowOf(db: Db, org: string, job: string, rowId: string) {
  const r = (await db.query(`select * from document_rows where id = $1 and job_id = $2 and org_id = $3 for update`, [rowId, job, org])).rows[0];
  if (!r) throw new Error("That row isn’t part of this document.");
  return r;
}
function inScope(s: School, j: Pick<DocJob, "gradeCode" | "streamIds">, learnerId: string) {
  const l = s.learners.find((x) => x.id === learnerId && x.status === "active");
  return Boolean(l && l.gradeCode === j.gradeCode && (!j.streamIds.length || j.streamIds.includes(l.streamId)));
}

/** Change which column is which. Re-reads and re-matches every row, so earlier decisions are cleared. */
export async function remapColumns(db: Db, s: School, actor: string, job: string, roles: ColumnRole[], headerRow?: number) {
  const org = s.org.id;
  return tx(db, async () => {
    const j = await editableJob(db, org, job);
    if (roles.length !== j.headers.length || roles.some((r) => !ROLES.includes(r))) throw new Error("Choose a role for every column.");
    if (!roles.some((r) => r === "admission" || r === "name" || r === "lastName")) throw new Error("Mark at least one column as the admission number or the name.");
    if (roles.filter((r) => r === "admission").length > 1) throw new Error("Only one column can be the admission number.");
    const table: string[][] = (await db.query(`select extracted from document_jobs where id = $1`, [job])).rows[0].extracted;
    const hr = headerRow ?? j.headerRow;
    if (hr < 0 || hr >= table.length) throw new Error("That header row is outside the document.");
    const headers = Array.from({ length: j.headers.length }, (_, i) => (table[hr]?.[i] ?? "").replace(/\s+/g, " ").trim() || `Column ${i + 1}`);
    const { rows } = analyse(table, s, j, { headerRow: hr, headers, roles });
    await db.query(`delete from document_rows where job_id = $1`, [job]);
    await insertRows(db, org, job, rows);
    await db.query(`update document_jobs set roles = $2, header_row = $3, headers = $4 where id = $1`, [job, roles, hr, headers]);
    await log(db, org, job, actor, "columns.mapped", { before: { roles: j.roles, headerRow: j.headerRow }, after: { roles, headerRow: hr } });
  });
}

export type RowDecision = { action: "confirm" } | { action: "assign"; learnerId: string } | { action: "exclude"; reason: string } | { action: "reopen" };

export async function resolveRow(db: Db, s: School, actor: string, job: string, rowId: string, d: RowDecision) {
  const org = s.org.id;
  return tx(db, async () => {
    const j = await editableJob(db, org, job);
    const r = await rowOf(db, org, job, rowId);
    const before = { resolution: r.resolution, learnerId: r.learner_id };
    let learner: string | null = r.learner_id;
    let resolution: string;
    let reason: string | null = null;
    if (d.action === "confirm") {
      if (!r.learner_id) throw new Error("There is no suggested learner to confirm. Choose the learner instead.");
      resolution = "confirmed";
    } else if (d.action === "assign") {
      if (!inScope(s, j, d.learnerId)) throw new Error("That learner isn’t in the grade and classes this document was uploaded for.");
      learner = d.learnerId;
      resolution = "assigned";
    } else if (d.action === "exclude") {
      reason = d.reason.trim();
      if (reason.length < 3) throw new Error("Say why this row is being left out.");
      resolution = "excluded";
    } else {
      resolution = r.match_status === "exact" ? "auto" : r.match_status === "excluded" ? "excluded" : "pending";
      learner = r.suggested_learner_id;
      reason = resolution === "excluded" ? r.note : null;
    }
    if (resolution !== "excluded" && learner) {
      const clash = (await db.query(`select row_no from document_rows where job_id = $1 and learner_id = $2 and id <> $3 and resolution in ('auto','confirmed','assigned')`, [job, learner, rowId])).rows[0];
      if (clash) throw new Error(`That learner is already on row ${clash.row_no}. Leave one of the two rows out first.`);
    }
    await db.query(`update document_rows set resolution = $2, learner_id = $3, exclude_reason = $4, resolved_by = $5, resolved_at = now() where id = $1`, [rowId, resolution, learner, reason, actor]);
    await log(db, org, job, actor, `row.${d.action === "reopen" ? "reopened" : d.action === "confirm" ? "confirmed" : d.action === "assign" ? "assigned" : "excluded"}`, { row: rowId, before, after: { resolution, learnerId: learner }, reason: reason ?? undefined });
  });
}

/** Correct a value the extraction got wrong. The original stays in the row; the correction is logged. */
export async function correctCell(db: Db, org: string, actor: string, job: string, rowId: string, col: number, value: string) {
  return tx(db, async () => {
    const j = await editableJob(db, org, job);
    if (!Number.isInteger(col) || col < 0 || col >= j.headers.length) throw new Error("Unknown column.");
    if (["admission", "name", "firstName", "lastName"].includes(j.roles[col])) throw new Error("Identity columns can’t be edited here. Choose the right learner for the row instead.");
    const r = await rowOf(db, org, job, rowId);
    const v = value.trim().slice(0, 200);
    const prev = r.corrected?.[String(col)] ?? r.cells[col] ?? "";
    if (v === prev) return;
    const next = { ...(r.corrected ?? {}) };
    if (v === (r.cells[col] ?? "")) delete next[String(col)];
    else next[String(col)] = v;
    await db.query(`update document_rows set corrected = $2 where id = $1`, [rowId, JSON.stringify(next)]);
    await log(db, org, job, actor, "cell.corrected", { row: rowId, before: { column: j.headers[col], value: prev }, after: { column: j.headers[col], value: v } });
  });
}

/* ---------- Approval and distribution ---------- */

export async function submitDocumentJob(db: Db, org: string, actor: string, job: string) {
  return tx(db, async () => {
    await editableJob(db, org, job);
    const c = (await db.query(
      `select count(*) filter (where resolution = 'pending')::int as pending, count(*) filter (where resolution in ('auto','confirmed','assigned'))::int as ready from document_rows where job_id = $1`, [job],
    )).rows[0];
    if (c.pending) throw new Error(`${c.pending} row${c.pending === 1 ? " still needs" : "s still need"} a decision before this can go for approval.`);
    if (!c.ready) throw new Error("No rows are matched to a learner, so there is nothing to send.");
    await db.query(`update document_jobs set status = 'awaiting_approval', submitted_by = $2, submitted_at = now() where id = $1`, [job, actor]);
    await log(db, org, job, actor, "submitted", { after: { rows: c.ready } });
  });
}

export async function returnDocumentJob(db: Db, org: string, actor: string, job: string, reason: string) {
  return tx(db, async () => {
    const j = (await db.query(`select status from document_jobs where id = $1 and org_id = $2 for update`, [job, org])).rows[0];
    if (j?.status !== "awaiting_approval") throw new Error("Only a batch waiting for approval can be sent back.");
    if (reason.trim().length < 3) throw new Error("Say what needs to change.");
    await db.query(`update document_jobs set status = 'review', submitted_by = null, submitted_at = null where id = $1`, [job]);
    await log(db, org, job, actor, "returned", { reason: reason.trim() });
  });
}

/**
 * Approve and distribute. The approver can't be the person who uploaded or submitted the batch.
 * Each matched row becomes one record for one learner, holding only that row's values.
 */
export async function approveDocumentJob(db: Db, org: string, actor: string, job: string) {
  return tx(db, async () => {
    const jr = (await db.query(`select * from document_jobs where id = $1 and org_id = $2 for update`, [job, org])).rows[0];
    if (!jr) throw new Error("That document no longer exists.");
    const j = jobRow(jr);
    if (j.status !== "awaiting_approval") throw new Error("Only a batch waiting for approval can be approved.");
    if (actor === j.uploadedBy || actor === j.submittedBy) throw new Error("Someone other than the person who uploaded or submitted this batch must approve it.");
    const rows = (await db.query(`select * from document_rows where job_id = $1 and resolution in ('auto','confirmed','assigned') and learner_id is not null order by row_no`, [job])).rows;
    const keep = j.roles.map((r, i) => (r === "field" || r === "class" ? i : -1)).filter((i) => i >= 0);
    for (const r of rows) {
      const fields = keep
        .map((i) => ({ label: j.headers[i], value: String(r.corrected?.[String(i)] ?? r.cells[i] ?? "").trim() }))
        .filter((f) => f.value !== "");
      await db.query(`insert into document_records (org_id, job_id, learner_id, row_id, fields) values ($1,$2,$3,$4,$5)`, [org, job, r.learner_id, r.id, JSON.stringify(fields)]);
    }
    await db.query(`update document_jobs set status = 'distributed', approved_by = $2, approved_at = now() where id = $1`, [job, actor]);
    await log(db, org, job, actor, "approved", { after: { records: rows.length } });
    return rows.length;
  });
}

/** Withdraw every record in a distributed batch. Families stop seeing them at once. */
export async function revokeDocumentJob(db: Db, org: string, actor: string, job: string, reason: string) {
  if (reason.trim().length < 3) throw new Error("Say why these records are being withdrawn.");
  return tx(db, async () => {
    const j = (await db.query(`select status from document_jobs where id = $1 and org_id = $2 for update`, [job, org])).rows[0];
    if (j?.status !== "distributed") throw new Error("Only a distributed batch can be withdrawn.");
    await db.query(`update document_records set revoked_at = now(), revoked_by = $2, revoked_reason = $3 where job_id = $1 and revoked_at is null`, [job, actor, reason.trim()]);
    await db.query(`update document_jobs set status = 'revoked', revoked_by = $2, revoked_at = now(), revoked_reason = $3 where id = $1`, [job, actor, reason.trim()]);
    await log(db, org, job, actor, "revoked", { reason: reason.trim() });
  });
}

/** Withdraw one learner's record (e.g. it went to the wrong child). */
export async function revokeDocumentRecord(db: Db, org: string, actor: string, job: string, recordId: string, reason: string) {
  if (reason.trim().length < 3) throw new Error("Say why this record is being withdrawn.");
  return tx(db, async () => {
    const r = (await db.query(`update document_records set revoked_at = now(), revoked_by = $3, revoked_reason = $4 where id = $1 and job_id = $2 and org_id = $5 and revoked_at is null returning row_id`, [recordId, job, actor, reason.trim(), org])).rows[0];
    if (!r) throw new Error("That record was already withdrawn.");
    await log(db, org, job, actor, "record.revoked", { row: r.row_id, reason: reason.trim() });
  });
}

/** Throw away a batch that was never distributed. */
export async function discardDocumentJob(db: Db, org: string, actor: string, job: string, reason: string) {
  if (reason.trim().length < 3) throw new Error("Say why this upload is being discarded.");
  return tx(db, async () => {
    const j = (await db.query(`select status from document_jobs where id = $1 and org_id = $2 for update`, [job, org])).rows[0];
    if (!j || !["review", "awaiting_approval"].includes(j.status)) throw new Error("Only a batch that hasn’t been distributed can be discarded.");
    await db.query(`update document_jobs set status = 'discarded', discarded_by = $2, discarded_at = now(), discarded_reason = $3 where id = $1`, [job, actor, reason.trim()]);
    await db.query(`delete from document_sources where job_id = $1`, [job]);
    await log(db, org, job, actor, "discarded", { reason: reason.trim() });
  });
}

/* ---------- Families ---------- */

export type FamilyDocument = { id: string; learnerId: string; title: string; kind: DocKind; termId: string | null; publishedAt: string; fields: { label: string; value: string }[] };

/** Records for these learners only: distributed and not withdrawn. Never the source file or anyone else's row. */
export async function familyDocuments(db: Db, org: string, learnerIds: string[]): Promise<FamilyDocument[]> {
  if (!learnerIds.length) return [];
  const { rows } = await db.query(
    `select d.id, d.learner_id, d.fields, d.published_at, j.title, j.kind, j.term_id
     from document_records d join document_jobs j on j.id = d.job_id
     where d.org_id = $1 and d.learner_id = any($2::uuid[]) and d.revoked_at is null and j.status = 'distributed'
     order by d.published_at desc limit 100`,
    [org, learnerIds],
  );
  return rows.map((r) => ({ id: r.id, learnerId: r.learner_id, title: r.title, kind: r.kind, termId: r.term_id, publishedAt: iso(r.published_at)!, fields: r.fields }));
}

export async function markDocumentsViewed(db: Db, org: string, recordIds: string[]) {
  if (!recordIds.length) return;
  await db.query(`update document_records set first_viewed_at = now() where org_id = $1 and id = any($2::uuid[]) and first_viewed_at is null`, [org, recordIds]);
}

