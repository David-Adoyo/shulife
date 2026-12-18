import { notFound, redirect } from "next/navigation";
import { formatDate, formatTime, gradeName } from "@shulife/core";
import { assessmentHistory, assessmentLearners, bandFor, getAssessment, getResults, listBands, listSubjects } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { getPool, school, UUID_RE, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { pasteMarksAction, saveMarksAction, transitionAction } from "../actions";
import { ASSESSMENT_STATUS, KIND_LABEL } from "../labels";

export const metadata = { title: "Assessment" };

export default async function AssessmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; pasted?: string; unmatched?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.academics(session.role)) redirect("/app/");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const q = await searchParams;
  const s = await school(session.orgId);
  const teacher = session.role === "class_teacher";
  const data = await withDb(async (c) => {
    const a = await getAssessment(c, s.org.id, id);
    if (!a) return null;
    return { a, results: await getResults(c, s.org.id, id), subjects: (await listSubjects(c, s.org.id)).filter((x) => a.subjectIds.includes(x.id)), bands: (await listBands(c, s.org.id)).bands, history: can.manageAcademics(session.role) ? await assessmentHistory(c, s.org.id, id) : [] };
  });
  if (!data) notFound();
  const { a, results, subjects, bands, history } = data;
  const learners = assessmentLearners(s, a, teacher ? session.streamIds : undefined);
  if (teacher && !learners.length) redirect("/app/academics/");
  const res = new Map(results.map((r) => [`${r.learnerId}|${r.subjectId}`, r]));
  const editable = a.status === "draft";
  const st = ASSESSMENT_STATUS[a.status];
  const manage = can.manageAcademics(session.role);
  const entered = learners.reduce((n, l) => n + subjects.filter((x) => { const r = res.get(`${l.id}|${x.id}`); return r && (r.marks !== null || r.absent); }).length, 0);
  const expected = learners.length * subjects.length;
  const streamName = (sid: string) => s.streams.find((x) => x.id === sid)?.name ?? "";

  return (
    <>
      <a href="/app/academics/" className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">All assessments</a>
      <PageTitle title={a.name} sub={`${gradeName(a.gradeCode)}${a.streamIds.length ? ` · ${a.streamIds.map(streamName).join(", ")}` : ""} · ${KIND_LABEL[a.kind]} · out of ${a.maxMarks}`} action={<span className={`rounded-full px-3 py-1 text-sm font-semibold ${st.cls}`}>{st.label}</span>} />
      {q.error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{q.error}</p>}
      {q.saved && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">Marks saved.</p>}
      {q.pasted && (
        <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">
          {q.pasted} marks saved from the pasted rows.
          {q.unmatched && <> These admission numbers aren’t learners in this assessment and were skipped: <b>{q.unmatched}</b>.</>}
        </p>
      )}

      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-ink-600">{st.help}</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">{entered} of {expected} marks entered{a.withdrawnReason && a.status === "withdrawn" ? ` · withdrawn: ${a.withdrawnReason}` : ""}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {a.status === "draft" && <Step id={a.id} t="submit" label="Submit for approval" primary />}
            {a.status === "submitted" && manage && <Step id={a.id} t="approve" label="Approve" primary />}
            {a.status === "approved" && manage && <Step id={a.id} t="publish" label="Publish to parents" primary />}
            {a.status === "published" && manage && <Step id={a.id} t="withdraw" label="Withdraw" reason />}
            {["submitted", "approved", "withdrawn"].includes(a.status) && manage && <Step id={a.id} t="reopen" label="Reopen for corrections" reason />}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[1fr_22rem]">
        <Card title="Marks" className="!p-0 overflow-hidden">
          <form action={saveMarksAction}>
            <input type="hidden" name="id" value={a.id} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-cream-100 text-left text-xs text-ink-600">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Learner</th>
                    {subjects.map((x) => <th key={x.id} className="px-2 py-2 font-semibold" title={x.name}>{x.code}</th>)}
                    <th className="px-2 py-2 font-semibold">Comment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {learners.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-1.5">
                        <span className="block font-semibold text-navy-900">{l.firstName} {l.lastName}</span>
                        <span className="text-xs text-ink-600">ADM {l.admissionNumber} · {streamName(l.streamId)}</span>
                      </td>
                      {subjects.map((x) => {
                        const r = res.get(`${l.id}|${x.id}`);
                        const value = r ? (r.absent ? "A" : r.marks ?? "") : "";
                        const band = r && r.marks !== null ? bandFor(r.marks, a.maxMarks, bands) : null;
                        return (
                          <td key={x.id} className="px-2 py-1.5">
                            {editable ? (
                              <input name={`m:${l.id}:${x.id}`} defaultValue={String(value)} inputMode="decimal" aria-label={`${x.name}, ${l.firstName} ${l.lastName}`} className="h-9 w-16 rounded-md border border-cream-200 px-2 text-right tabular-nums" />
                            ) : (
                              <span className="tabular-nums">{value === "" ? "–" : value}{band && <span className="ml-1 text-xs text-ink-600">{band.label}</span>}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5">
                        {editable ? (
                          <input name={`c:${l.id}`} defaultValue={res.get(`${l.id}|${subjects[0]?.id}`)?.comment ?? ""} maxLength={300} aria-label={`Comment, ${l.firstName}`} className="h-9 w-full min-w-40 rounded-md border border-cream-200 px-2" />
                        ) : (
                          <span className="text-ink-600">{res.get(`${l.id}|${subjects[0]?.id}`)?.comment ?? ""}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {editable && (
              <div className="flex flex-wrap items-center gap-3 border-t border-cream-200 p-4">
                <button className="h-10 rounded-full bg-navy-900 px-5 text-sm font-semibold text-cream-50">Save marks</button>
                <p className="text-xs text-ink-600">Type A for absent. Leave blank if not yet marked.</p>
              </div>
            )}
          </form>
        </Card>

        <div className="space-y-5">
          {editable && (
            <Card title="Paste from Excel">
              <form action={pasteMarksAction} className="space-y-3">
                <input type="hidden" name="id" value={a.id} />
                <p className="text-sm text-ink-600">
                  Copy the columns from your spreadsheet, with the header row: <b>Adm</b>, then {subjects.map((x) => x.code).join(", ")} (codes or full names), and optionally <b>Comment</b>. Rows are matched by admission number only; anything that doesn’t match is listed back, not guessed.
                </p>
                <textarea name="paste" rows={6} placeholder={`Adm\t${subjects.map((x) => x.code).join("\t")}\n2041\t${subjects.map(() => "72").join("\t")}`} className="w-full rounded-lg border border-cream-200 p-2 font-mono text-xs" />
                <button className="h-10 rounded-full px-5 text-sm font-semibold text-navy-900 ring-1 ring-navy-900">Add pasted marks</button>
              </form>
            </Card>
          )}
          {history.length > 0 && (
            <Card title="History">
              <ul className="space-y-2 text-xs text-ink-600">
                {history.slice(0, 40).map((h, i) => {
                  const l = h.learnerId ? s.learners.find((x) => x.id === h.learnerId) : null;
                  const sub = h.subjectId ? subjects.find((x) => x.id === h.subjectId) : null;
                  return (
                    <li key={i}>
                      <b className="text-navy-900">{h.action === "mark.changed" ? `Mark changed${l ? `: ${l.firstName} ${l.lastName}` : ""}${sub ? `, ${sub.code}` : ""} (${h.before?.absent ? "A" : h.before?.marks ?? "–"} → ${h.after?.absent ? "A" : h.after?.marks ?? "–"})` : h.action.replace("status.", "").replace("assessment.", "")}</b>
                      {h.reason ? ` · ${h.reason}` : ""} · {formatDate(new Date(h.at))} {formatTime(new Date(h.at))}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Step({ id, t, label, primary, reason }: { id: string; t: string; label: string; primary?: boolean; reason?: boolean }) {
  return (
    <form action={transitionAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="t" value={t} />
      {reason && <input name="reason" required minLength={3} placeholder="Reason" aria-label={`Reason to ${label.toLowerCase()}`} className="h-10 w-48 rounded-lg border border-cream-200 px-3 text-sm" />}
      <button className={`h-10 rounded-full px-5 text-sm font-semibold ${primary ? "bg-navy-900 text-cream-50" : "text-navy-900 ring-1 ring-cream-200"}`}>{label}</button>
    </form>
  );
}
