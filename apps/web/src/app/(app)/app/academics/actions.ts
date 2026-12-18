"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { KENYA_GRADES, parseCsv } from "@shulife/core";
import { archiveSubject, assessmentLearners, createAssessment, getAssessment, listSubjects, saveBands, saveMarks, saveRegister, saveSubject, setModule, transitionAssessment, type AttendanceStatus, type MarkInput, type Transition } from "@shulife/db";
import { school, withDb } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";

/**
 * Staff actions for academics and attendance. Roles are checked here on the server:
 * class teachers work only with their own classes and can't approve or publish.
 */
const text = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const fail = (path: string, message: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);

async function ctx() {
  const session = await getSession();
  const s = await school(session.orgId);
  return { session, s, org: s.org.id, actor: actorId(session), teacher: session.role === "class_teacher" };
}

/* ---------- Set-up: subjects, grading, modules (director / head) ---------- */

export async function saveSubjectAction(f: FormData) {
  const { session, org, actor } = await ctx();
  if (!can.manageAcademics(session.role)) fail("/app/academics/", "Only the director or head teacher can change subjects.");
  const code = text(f, "code", 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const name = text(f, "name", 80);
  if (code.length < 2 || name.length < 2) fail("/app/academics/?tab=setup", "Give the subject a short code (e.g. MAT) and a name.");
  const grades = f.getAll("grades").map(String).filter((g) => (KENYA_GRADES as readonly string[]).includes(g));
  await withDb((c) => saveSubject(c, org, actor, { code, name, gradeCodes: grades }));
  revalidatePath("/app/academics/");
  redirect("/app/academics/?tab=setup");
}

export async function archiveSubjectAction(f: FormData) {
  const { session, org } = await ctx();
  if (!can.manageAcademics(session.role)) fail("/app/academics/", "Not allowed.");
  await withDb((c) => archiveSubject(c, org, text(f, "id", 64)));
  redirect("/app/academics/?tab=setup");
}

export async function saveBandsAction(f: FormData) {
  const { session, org } = await ctx();
  if (!can.manageAcademics(session.role)) fail("/app/academics/", "Not allowed.");
  const bands = [0, 1, 2, 3, 4, 5]
    .map((i) => ({ label: text(f, `label_${i}`, 12), description: text(f, `desc_${i}`, 60) || null, minPct: Number(text(f, `min_${i}`)) }))
    .filter((b) => b.label && Number.isFinite(b.minPct) && b.minPct >= 0 && b.minPct <= 100);
  try {
    await withDb((c) => saveBands(c, org, bands));
  } catch (e) {
    fail("/app/academics/?tab=setup", (e as Error).message);
  }
  redirect("/app/academics/?tab=setup&saved=bands");
}

export async function setAttendanceModuleAction(f: FormData) {
  const { session, org } = await ctx();
  if (!can.manageAcademics(session.role)) fail("/app/academics/", "Not allowed.");
  await withDb((c) => setModule(c, org, "attendance", f.get("on") === "1"));
  revalidatePath("/", "layout");
  redirect("/app/academics/?tab=setup");
}

/* ---------- Assessments ---------- */

export async function createAssessmentAction(f: FormData) {
  const { session, s, org, actor, teacher } = await ctx();
  if (!can.academics(session.role)) fail("/app/", "Not allowed.");
  const name = text(f, "name", 120);
  const grade = text(f, "grade");
  const max = Number(text(f, "max")) || 100;
  const term = s.terms.find((t) => t.status === "open");
  let streams = f.getAll("streams").map(String);
  const subjects = f.getAll("subjects").map(String);
  if (!term) fail("/app/academics/", "Set the current term first.");
  if (name.length < 3) fail("/app/academics/", "Name the assessment, e.g. “Mid-term exam”.");
  if (!s.grades.includes(grade)) fail("/app/academics/", "Choose the grade.");
  if (!subjects.length) fail("/app/academics/", "Choose at least one subject.");
  if (!(max > 0 && max <= 1000)) fail("/app/academics/", "The maximum mark must be between 1 and 1000.");
  const gradeStreams = s.streams.filter((x) => x.gradeCode === grade).map((x) => x.id);
  streams = streams.filter((x) => gradeStreams.includes(x));
  if (teacher) {
    // A class teacher's assessment covers only their own classes in that grade.
    streams = (streams.length ? streams : gradeStreams).filter((x) => session.streamIds.includes(x));
    if (!streams.length) fail("/app/academics/", "You can only create assessments for your own classes.");
  }
  const valid = new Set((await withDb((c) => listSubjects(c, org)))!.map((x) => x.id));
  const kind = ["exam", "cat", "assignment", "project", "report"].includes(text(f, "kind")) ? text(f, "kind") : "exam";
  const id = await withDb((c) => createAssessment(c, org, actor, { termId: term!.id, name, kind, gradeCode: grade, streamIds: streams, subjectIds: subjects.filter((x) => valid.has(x)), maxMarks: max }));
  revalidatePath("/app/academics/");
  redirect(`/app/academics/${id}/`);
}

/** Learners this person may mark in this assessment. */
async function markable(id: string) {
  const c0 = await ctx();
  const a = await withDb((c) => getAssessment(c, c0.org, id));
  if (!a) fail("/app/academics/", "Assessment not found.");
  if (!can.academics(c0.session.role)) fail("/app/", "Not allowed.");
  const learners = assessmentLearners(c0.s, a!, c0.teacher ? c0.session.streamIds : undefined);
  return { ...c0, a: a!, learners };
}

export async function saveMarksAction(f: FormData) {
  const id = text(f, "id", 64);
  const { org, actor, a, learners } = await markable(id);
  const back = `/app/academics/${id}/`;
  const entries: MarkInput[] = [];
  for (const l of learners) {
    const comment = text(f, `c:${l.id}`, 300) || null;
    a.subjectIds.forEach((sub, i) => {
      const raw = text(f, `m:${l.id}:${sub}`, 10);
      if (!f.has(`m:${l.id}:${sub}`)) return;
      const absent = /^(a|abs|absent)$/i.test(raw);
      const marks = absent || raw === "" ? null : Number(raw);
      if (marks !== null && !Number.isFinite(marks)) fail(back, `“${raw}” isn’t a mark. Use a number, or A for absent.`);
      entries.push({ learnerId: l.id, subjectId: sub, marks, absent, comment: i === 0 ? comment : null });
    });
  }
  try {
    await withDb((c) => saveMarks(c, org, actor, id, entries, new Set(learners.map((l) => l.id))));
  } catch (e) {
    fail(back, (e as Error).message);
  }
  revalidatePath(back);
  redirect(`${back}?saved=1`);
}

/**
 * Paste marks from Excel: a header row with "Adm" (or admission number) and one column per
 * subject (its code or name), optionally "Comment". Rows are matched by admission number
 * only; rows that don't match a learner in this assessment are listed back, never guessed.
 */
export async function pasteMarksAction(f: FormData) {
  const id = text(f, "id", 64);
  const { org, actor, a, learners, s } = await markable(id);
  const back = `/app/academics/${id}/`;
  const rows = parseCsv(String(f.get("paste") ?? ""));
  if (rows.length < 2) fail(back, "Paste the header row and at least one learner.");
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const admCol = head.findIndex((h) => /^(adm|adm no|adm\.? no\.?|admission( number| no)?|reg no)$/.test(h));
  if (admCol < 0) fail(back, "The first row needs an “Adm” column.");
  const subjects = (await withDb((c) => listSubjects(c, org)))!.filter((x) => a.subjectIds.includes(x.id));
  const cols = subjects.map((sub) => ({ sub, col: head.findIndex((h) => h === sub.code.toLowerCase() || h === sub.name.toLowerCase()) })).filter((x) => x.col >= 0);
  if (!cols.length) fail(back, `No subject columns found. Use the codes ${subjects.map((x) => x.code).join(", ")}.`);
  const commentCol = head.findIndex((h) => h === "comment" || h === "teacher's comment" || h === "remarks");
  const byAdm = new Map(learners.map((l) => [l.admissionNumber.replace(/\D/g, "") || l.admissionNumber, l]));
  const entries: MarkInput[] = [];
  const unmatched: string[] = [];
  for (const r of rows.slice(1)) {
    const adm = (r[admCol] ?? "").trim();
    const l = byAdm.get(adm.replace(/\D/g, "") || adm);
    if (!l) {
      if (adm) unmatched.push(adm);
      continue;
    }
    cols.forEach(({ sub, col }, i) => {
      const raw = (r[col] ?? "").trim();
      if (raw === "") return;
      const absent = /^(a|abs|absent)$/i.test(raw);
      const marks = absent ? null : Number(raw);
      if (marks !== null && !Number.isFinite(marks)) fail(back, `Adm ${adm}: “${raw}” isn’t a mark.`);
      entries.push({ learnerId: l.id, subjectId: sub.id, marks, absent, comment: i === 0 && commentCol >= 0 ? (r[commentCol] ?? "").trim() || null : null });
    });
  }
  void s;
  let saved = 0;
  try {
    saved = (await withDb((c) => saveMarks(c, org, actor, id, entries, new Set(learners.map((l) => l.id)))))!.saved;
  } catch (e) {
    fail(back, (e as Error).message);
  }
  revalidatePath(back);
  redirect(`${back}?pasted=${saved}${unmatched.length ? `&unmatched=${encodeURIComponent(unmatched.slice(0, 30).join(","))}` : ""}`);
}

export async function transitionAction(f: FormData) {
  const id = text(f, "id", 64);
  const t = text(f, "t") as Transition;
  const { session, org, actor } = await ctx();
  const back = `/app/academics/${id}/`;
  const allowed = t === "submit" ? can.academics(session.role) : can.manageAcademics(session.role);
  if (!["submit", "approve", "publish", "withdraw", "reopen"].includes(t) || !allowed) fail(back, "You can’t do that.");
  try {
    await withDb((c) => transitionAssessment(c, org, actor, id, t, text(f, "reason", 300) || undefined));
  } catch (e) {
    fail(back, (e as Error).message);
  }
  revalidatePath("/app/academics/");
  redirect(back);
}

/* ---------- Attendance ---------- */

export async function saveRegisterAction(f: FormData) {
  const { session, s, org, actor, teacher } = await ctx();
  const stream = text(f, "stream", 64);
  const date = text(f, "date", 10);
  const back = `/app/attendance/?stream=${stream}&date=${date}`;
  if (!can.attendance(session.role)) fail("/app/", "Not allowed.");
  if (teacher && !session.streamIds.includes(stream)) fail("/app/attendance/", "You can only take the register for your own classes.");
  const learners = s.learners.filter((l) => l.status === "active" && l.streamId === stream);
  const entries = learners.map((l) => {
    const st = text(f, `s:${l.id}`);
    return { learnerId: l.id, status: (["present", "absent", "late", "excused"].includes(st) ? st : "present") as AttendanceStatus, note: text(f, `n:${l.id}`, 200) || null };
  });
  try {
    await withDb((c) => saveRegister(c, org, actor, stream, date, entries, new Set(learners.map((l) => l.id))));
  } catch (e) {
    fail(back, (e as Error).message);
  }
  redirect(`${back}&saved=1`);
}
