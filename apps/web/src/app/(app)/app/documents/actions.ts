"use server";

import type { PoolClient } from "pg";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  approveDocumentJob, correctCell, discardDocumentJob, getDocumentJob, remapColumns, resolveRow, returnDocumentJob, revokeDocumentJob, revokeDocumentRecord, submitDocumentJob, uploadDocument,
  MAX_UPLOAD_BYTES, type ColumnRoleName, type DocKind, type RowDecision,
} from "@shulife/db";
import { school, UUID_RE, withDb } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";

/**
 * Staff actions for Document Intelligence. Every action re-checks the role and, for class
 * teachers, that the batch is for one of their own classes.
 */
const text = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const fail = (path: string, message: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
const page = (id: string) => `/app/documents/${id}/`;

async function ctx() {
  const session = await getSession();
  if (!can.documents(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  return { session, s, org: s.org.id, actor: actorId(session), teacher: session.role === "class_teacher" };
}
/** Load the batch and make sure this person may work on it. */
async function jobFor(f: FormData) {
  const c = await ctx();
  const id = text(f, "job", 64);
  if (!UUID_RE.test(id)) redirect("/app/documents/");
  const job = await withDb((db) => getDocumentJob(db, c.org, id));
  if (!job) redirect("/app/documents/");
  if (c.teacher && !job.streamIds.some((x) => c.session.streamIds.includes(x))) redirect("/app/documents/");
  return { ...c, job };
}
async function run(path: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    fail(path, (e as Error).message);
  }
  revalidatePath("/app/documents/", "layout");
}

export async function uploadAction(f: FormData) {
  const { session, s, actor, teacher } = await ctx();
  const file = f.get("file");
  const title = text(f, "title", 120);
  const kind = (["results", "report", "other"].includes(text(f, "kind")) ? text(f, "kind") : "results") as DocKind;
  const grade = text(f, "grade");
  let streams = f.getAll("streams").map(String).filter((x) => UUID_RE.test(x));
  if (teacher) {
    const mine = s.streams.filter((x) => session.streamIds.includes(x.id) && x.gradeCode === grade).map((x) => x.id);
    streams = streams.length ? streams.filter((x) => mine.includes(x)) : mine;
    if (!streams.length) fail("/app/documents/", "You can only upload documents for your own class.");
  }
  if (title.length < 3) fail("/app/documents/", "Give the document a title parents will understand, e.g. “Mid-term results”.");
  if (!(file instanceof File) || file.size === 0) fail("/app/documents/", "Choose a file to upload.");
  const upload = file as File;
  if (upload.size > MAX_UPLOAD_BYTES) fail("/app/documents/", "The file is larger than 4 MB. Save it without pictures, or split it by class.");
  const term = s.terms.find((t) => t.status === "open");
  const bytes = new Uint8Array(await upload.arrayBuffer());
  const res = await withDb((db) => uploadDocument(db, s, actor, { title, kind, termId: term?.id ?? null, gradeCode: grade, streamIds: streams, fileName: upload.name, bytes }));
  if (!res || !res.ok) fail("/app/documents/", res && !res.ok ? res.error : "The upload failed. Try again.");
  revalidatePath("/app/documents/");
  redirect(page((res as { id: string }).id));
}

const ROLE_NAMES: ColumnRoleName[] = ["admission", "name", "firstName", "lastName", "class", "index", "field"];
export async function remapAction(f: FormData) {
  const { s, actor, job } = await jobFor(f);
  const roles = job.headers.map((_, i) => text(f, `role_${i}`) as ColumnRoleName);
  if (roles.some((r) => !ROLE_NAMES.includes(r))) fail(page(job.id), "Choose a role for every column.");
  const hr = Number(text(f, "headerRow")) - 1;
  await run(page(job.id), () => withDb((db) => remapColumns(db, s, actor, job.id, roles, Number.isInteger(hr) ? hr : undefined)));
  redirect(`${page(job.id)}?saved=columns`);
}

export async function rowAction(f: FormData) {
  const { s, actor, job } = await jobFor(f);
  const row = text(f, "row", 64);
  const a = text(f, "do");
  const d: RowDecision | null =
    a === "confirm" ? { action: "confirm" } :
    a === "assign" ? { action: "assign", learnerId: text(f, "learner", 64) } :
    a === "exclude" ? { action: "exclude", reason: text(f, "reason", 300) } :
    a === "reopen" ? { action: "reopen" } : null;
  if (!d || !UUID_RE.test(row) || (d.action === "assign" && !UUID_RE.test(d.learnerId))) fail(page(job.id), a === "assign" ? "Choose the learner." : "Unknown action.");
  await run(`${page(job.id)}#r${text(f, "rowNo", 8)}`, () => withDb((db) => resolveRow(db, s, actor, job.id, row, d!)));
  redirect(`${page(job.id)}?f=${encodeURIComponent(text(f, "filter", 20) || "review")}#r${text(f, "rowNo", 8)}`);
}

export async function correctAction(f: FormData) {
  const { org, actor, job } = await jobFor(f);
  const row = text(f, "row", 64);
  if (!UUID_RE.test(row)) fail(page(job.id), "Unknown row.");
  const changes = job.headers.map((_, i) => (f.has(`c_${i}`) ? [i, text(f, `c_${i}`, 200)] as const : null)).filter(Boolean) as (readonly [number, string])[];
  await run(page(job.id), async () => {
    for (const [i, v] of changes) await withDb((db) => correctCell(db, org, actor, job.id, row, i, v));
  });
  redirect(`${page(job.id)}?f=${encodeURIComponent(text(f, "filter", 20) || "all")}#r${text(f, "rowNo", 8)}`);
}

export async function stepAction(f: FormData) {
  const { session, org, actor, job } = await jobFor(f);
  const t = text(f, "t");
  const reason = text(f, "reason", 300);
  const approver = can.approveDocuments(session.role);
  if (["approve", "return", "revoke", "revoke_record"].includes(t) && !approver) fail(page(job.id), "Only the director or head teacher can do that.");
  const steps: Record<string, (db: PoolClient) => Promise<unknown>> = {
    submit: (db) => submitDocumentJob(db, org, actor, job.id),
    approve: (db) => approveDocumentJob(db, org, actor, job.id),
    return: (db) => returnDocumentJob(db, org, actor, job.id, reason),
    revoke: (db) => revokeDocumentJob(db, org, actor, job.id, reason),
    revoke_record: (db) => revokeDocumentRecord(db, org, actor, job.id, text(f, "record", 64), reason),
    discard: (db) => discardDocumentJob(db, org, actor, job.id, reason),
  };
  const step = steps[t];
  if (!step) fail(page(job.id), "Unknown action.");
  await run(page(job.id), () => withDb(step));
  const done = t;
  redirect(`${page(job.id)}?done=${done}`);
}
