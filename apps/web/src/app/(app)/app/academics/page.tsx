import { redirect } from "next/navigation";
import { formatDate, gradeName } from "@shulife/core";
import { getModules, listAssessments, listBands, listSubjects } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { archiveSubjectAction, createAssessmentAction, saveBandsAction, saveSubjectAction, setAttendanceModuleAction } from "./actions";
import { ASSESSMENT_STATUS, KIND_LABEL } from "./labels";

export const metadata = { title: "Academics" };

const input = "mt-1 block w-full rounded-lg border border-cream-200 bg-white px-3 py-2.5 text-[0.95rem]";
const label = "block text-sm font-semibold text-navy-900";

export default async function Academics({ searchParams }: { searchParams: Promise<{ tab?: string; error?: string; saved?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.academics(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  const { tab, error, saved } = await searchParams;
  const manage = can.manageAcademics(session.role);
  const teacher = session.role === "class_teacher";
  const [subjects, assessments, bands, modules] = (await withDb((c) => Promise.all([listSubjects(c, s.org.id), listAssessments(c, s.org.id), listBands(c, s.org.id), getModules(c, s.org.id)])))!;
  const term = s.terms.find((t) => t.status === "open");
  const myStreams = teacher ? s.streams.filter((x) => session.streamIds.includes(x.id)) : s.streams;
  const grades = teacher ? [...new Set(myStreams.map((x) => x.gradeCode))] : s.grades;
  const visible = assessments.filter((a) => !teacher || a.streamIds.some((x) => session.streamIds.includes(x)) || (!a.streamIds.length && grades.includes(a.gradeCode)));
  const setup = tab === "setup" && manage;

  return (
    <>
      <PageTitle title="Academics" sub="Marks are private until the director or head teacher approves and publishes them" />
      {manage && (
        <nav className="mb-4 flex gap-2 text-sm font-semibold">
          <a href="/app/academics/" className={`rounded-full px-3 py-1.5 ${!setup ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>Assessments</a>
          <a href="/app/academics/?tab=setup" className={`rounded-full px-3 py-1.5 ${setup ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>Subjects and grading</a>
        </nav>
      )}
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}
      {saved && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">Saved.</p>}

      {setup ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Card title="Subjects">
            {subjects.length === 0 && <p className="mb-3 text-sm text-ink-600">Add the subjects your school assesses.</p>}
            <ul className="mb-4 divide-y divide-cream-200 text-sm">
              {subjects.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <b className="font-mono text-navy-900">{x.code}</b> {x.name}
                    <span className="block text-xs text-ink-600">{x.gradeCodes.length ? x.gradeCodes.map(gradeName).join(", ") : "All grades"}</span>
                  </span>
                  <form action={archiveSubjectAction}>
                    <input type="hidden" name="id" value={x.id} />
                    <button className="text-xs font-semibold text-due underline">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={saveSubjectAction} className="space-y-3 border-t border-cream-200 pt-4">
              <div className="grid grid-cols-[7rem_1fr] gap-3">
                <label className={label}>Code<input name="code" required maxLength={8} className={`${input} uppercase`} placeholder="MAT" /></label>
                <label className={label}>Name<input name="name" required maxLength={80} className={input} placeholder="Mathematics" /></label>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold text-navy-900">Taught in <span className="font-normal text-ink-600">(none ticked = all grades)</span></legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {s.grades.map((g) => (
                    <label key={g} className="flex items-center gap-1.5 rounded-md border border-cream-200 px-2 py-1 text-sm">
                      <input type="checkbox" name="grades" value={g} /> {gradeName(g)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <button className="h-10 rounded-full bg-navy-900 px-5 text-sm font-semibold text-cream-50">Add subject</button>
            </form>
          </Card>
          <div className="space-y-5">
            <Card title="Grading bands">
              <p className="mb-3 text-sm text-ink-600">A learner gets the highest band whose minimum their mark reaches, as a share of the paper’s maximum. {bands.custom ? "" : "These are suggested defaults; save to make them yours."}</p>
              <form action={saveBandsAction} className="space-y-2">
                {[0, 1, 2, 3, 4, 5].map((i) => {
                  const b = bands.bands[i];
                  return (
                    <div key={i} className="grid grid-cols-[5rem_1fr_6rem] gap-2">
                      <input name={`label_${i}`} defaultValue={b?.label ?? ""} placeholder="Label" aria-label={`Band ${i + 1} label`} className="h-10 rounded-lg border border-cream-200 px-2 text-sm" />
                      <input name={`desc_${i}`} defaultValue={b?.description ?? ""} placeholder="Meaning (optional)" aria-label={`Band ${i + 1} meaning`} className="h-10 rounded-lg border border-cream-200 px-2 text-sm" />
                      <label className="flex items-center gap-1 text-sm">
                        <input name={`min_${i}`} type="number" min={0} max={100} defaultValue={b?.minPct ?? ""} aria-label={`Band ${i + 1} minimum %`} className="h-10 w-16 rounded-lg border border-cream-200 px-2 text-sm" />%
                      </label>
                    </div>
                  );
                })}
                <button className="mt-2 h-10 rounded-full bg-navy-900 px-5 text-sm font-semibold text-cream-50">Save bands</button>
              </form>
            </Card>
            <Card title="Attendance register">
              <p className="text-sm text-ink-600">{modules.attendance ? "On. Class teachers take a daily register and parents see their child’s attendance." : "Off. Turn it on if your teachers will take a daily register in Shulife. Parents then see their child’s attendance."}</p>
              <form action={setAttendanceModuleAction} className="mt-3">
                <input type="hidden" name="on" value={modules.attendance ? "0" : "1"} />
                <button className="h-10 rounded-full px-5 text-sm font-semibold text-navy-900 ring-1 ring-navy-900">{modules.attendance ? "Turn off" : "Turn on"}</button>
              </form>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.2fr]">
          <Card title="New assessment">
            {!subjects.length ? (
              <p className="text-sm text-ink-600">{manage ? <>Add subjects first, under <a className="font-semibold underline" href="/app/academics/?tab=setup">Subjects and grading</a>.</> : "The director or head teacher needs to add subjects first."}</p>
            ) : !term ? (
              <p className="text-sm text-ink-600">There’s no open term.</p>
            ) : (
              <form action={createAssessmentAction} className="space-y-4">
                <label className={label}>Name<input name="name" required maxLength={120} className={input} placeholder="e.g. Mid-term exam" /></label>
                <div className="grid gap-4 sm:grid-cols-3">
                  <label className={label}>
                    Type
                    <select name="kind" className={input} defaultValue="exam">
                      {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  <label className={label}>
                    Grade
                    <select name="grade" required className={input}>
                      {grades.map((g) => <option key={g} value={g}>{gradeName(g)}</option>)}
                    </select>
                  </label>
                  <label className={label}>Out of<input name="max" type="number" min={1} max={1000} defaultValue={100} className={input} /></label>
                </div>
                <fieldset>
                  <legend className="text-sm font-semibold text-navy-900">Classes <span className="font-normal text-ink-600">(none ticked = every class in the grade{teacher ? " that you teach" : ""})</span></legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {myStreams.map((x) => (
                      <label key={x.id} className="flex items-center gap-1.5 rounded-md border border-cream-200 px-2 py-1 text-sm">
                        <input type="checkbox" name="streams" value={x.id} /> {gradeName(x.gradeCode)} {x.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-sm font-semibold text-navy-900">Subjects</legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {subjects.map((x) => (
                      <label key={x.id} className="flex items-center gap-1.5 rounded-md border border-cream-200 px-2 py-1 text-sm">
                        <input type="checkbox" name="subjects" value={x.id} defaultChecked /> {x.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">Create and enter marks</button>
              </form>
            )}
          </Card>
          <Card title={term ? `${term.name}` : "Assessments"}>
            {visible.length === 0 ? (
              <p className="text-sm text-ink-600">No assessments yet.</p>
            ) : (
              <ul className="divide-y divide-cream-200">
                {visible.map((a) => {
                  const st = ASSESSMENT_STATUS[a.status];
                  return (
                    <li key={a.id}>
                      <a href={`/app/academics/${a.id}/`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-cream-50">
                        <span>
                          <span className="block font-semibold text-navy-900">{a.name}</span>
                          <span className="text-xs text-ink-600">{gradeName(a.gradeCode)}{a.streamIds.length ? ` · ${a.streamIds.map((x) => s.streams.find((y) => y.id === x)?.name).join(", ")}` : ""} · {KIND_LABEL[a.kind]} · {a.entered} marks · {formatDate(new Date(a.createdAt))}</span>
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
