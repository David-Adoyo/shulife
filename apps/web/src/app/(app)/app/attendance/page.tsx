import { redirect } from "next/navigation";
import { gradeName } from "@shulife/core";
import { getModules, getRegister } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { getPool, school, UUID_RE, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { saveRegisterAction } from "../academics/actions";

export const metadata = { title: "Attendance" };

const STATUSES = [
  ["present", "Present"],
  ["absent", "Absent"],
  ["late", "Late"],
  ["excused", "Excused"],
] as const;

export default async function Attendance({ searchParams }: { searchParams: Promise<{ stream?: string; date?: string; error?: string; saved?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.attendance(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  const modules = await withDb((c) => getModules(c, s.org.id));
  if (!modules?.attendance) redirect("/app/academics/?tab=setup");
  const q = await searchParams;
  const teacher = session.role === "class_teacher";
  const streams = s.streams.filter((x) => !teacher || session.streamIds.includes(x.id)).sort((a, b) => s.grades.indexOf(a.gradeCode) - s.grades.indexOf(b.gradeCode) || a.name.localeCompare(b.name));
  const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10); // Nairobi date
  const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) && q.date <= today ? q.date : today;
  const stream = streams.find((x) => x.id === q.stream) ?? streams[0];
  const learners = stream ? s.learners.filter((l) => l.status === "active" && l.streamId === stream.id).sort((a, b) => a.firstName.localeCompare(b.firstName)) : [];
  const reg = stream && UUID_RE.test(stream.id) ? await withDb((c) => getRegister(c, s.org.id, stream.id, date)) : null;
  const taken = Boolean(reg && reg.size);
  const counts = STATUSES.map(([k, l]) => [l, learners.filter((x) => (reg?.get(x.id)?.status ?? null) === k).length] as const);

  return (
    <>
      <PageTitle title="Attendance" sub="Daily class register. Parents see their own child’s attendance." />
      {q.error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{q.error}</p>}
      {q.saved && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">Register saved.</p>}
      {!stream ? (
        <Card><p className="text-sm text-ink-600">{teacher ? "You haven’t been assigned a class yet." : "No classes set up yet."}</p></Card>
      ) : (
        <>
          <form className="mb-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold text-navy-900">
              Class
              <select name="stream" defaultValue={stream.id} className="mt-1 block h-10 rounded-lg border border-cream-200 bg-white px-3">
                {streams.map((x) => <option key={x.id} value={x.id}>{gradeName(x.gradeCode)} {x.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-navy-900">
              Date
              <input type="date" name="date" defaultValue={date} max={today} className="mt-1 block h-10 rounded-lg border border-cream-200 px-3" />
            </label>
            <button className="h-10 rounded-full px-5 text-sm font-semibold text-navy-900 ring-1 ring-navy-900">Open register</button>
          </form>
          <Card title={`${gradeName(stream.gradeCode)} ${stream.name} · ${date}${taken ? " · taken" : " · not taken yet"}`}>
            {taken && <p className="mb-3 text-sm text-ink-600">{counts.map(([l, n]) => `${n} ${l.toLowerCase()}`).join(" · ")}</p>}
            <form action={saveRegisterAction}>
              <input type="hidden" name="stream" value={stream.id} />
              <input type="hidden" name="date" value={date} />
              <ul className="divide-y divide-cream-200">
                {learners.map((l) => {
                  const cur = reg?.get(l.id);
                  return (
                    <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="font-semibold text-navy-900">{l.firstName} {l.lastName}</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {STATUSES.map(([k, label]) => (
                          <label key={k} className="cursor-pointer">
                            <input type="radio" name={`s:${l.id}`} value={k} defaultChecked={(cur?.status ?? "present") === k} className="peer sr-only" />
                            <span className="inline-block rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-cream-200 peer-checked:bg-navy-900 peer-checked:text-cream-50 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-500">{label}</span>
                          </label>
                        ))}
                        <input name={`n:${l.id}`} defaultValue={cur?.note ?? ""} placeholder="Note" aria-label={`Note for ${l.firstName}`} maxLength={200} className="h-8 w-28 rounded-md border border-cream-200 px-2 text-xs" />
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">{taken ? "Update register" : "Save register"}</button>
                <p className="text-xs text-ink-600">Everyone starts as present. Notes are seen by staff and by the learner’s own parents.</p>
              </div>
            </form>
          </Card>
        </>
      )}
    </>
  );
}
