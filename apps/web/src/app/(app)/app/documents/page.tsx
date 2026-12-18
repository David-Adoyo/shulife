import { redirect } from "next/navigation";
import { formatDate, gradeName } from "@shulife/core";
import { DOC_KINDS, listDocumentJobs } from "@shulife/db";
import { Card, Empty, PageTitle } from "@/components/app/ui";
import { Icon } from "@/components/icons";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { uploadAction } from "./actions";
import { JOB_STATUS } from "./labels";

export const metadata = { title: "Documents" };

const input = "mt-1 block w-full rounded-lg border border-cream-200 bg-white px-3 py-2.5 text-[0.95rem]";
const label = "block text-sm font-semibold text-navy-900";

export default async function Documents({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.documents(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  const { error } = await searchParams;
  const teacher = session.role === "class_teacher";
  const jobs = (await withDb((c) => listDocumentJobs(c, s.org.id))) ?? [];
  const myStreams = teacher ? s.streams.filter((x) => session.streamIds.includes(x.id)) : s.streams;
  const grades = teacher ? [...new Set(myStreams.map((x) => x.gradeCode))] : s.grades;
  const visible = jobs.filter((j) => !teacher || j.streamIds.some((x) => session.streamIds.includes(x)));
  const streamName = (id: string) => s.streams.find((x) => x.id === id)?.name ?? "";

  return (
    <>
      <PageTitle title="Documents" sub="Upload a results sheet or class list. Each family receives only their own child’s row, after review and approval." />
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.3fr]">
        <Card title="Upload a document">
          <form action={uploadAction} className="space-y-4">
            <label className={label}>
              File
              <input name="file" type="file" required accept=".xlsx,.docx,.pdf,.csv,.txt" className={`${input} file:mr-3 file:rounded-full file:border-0 file:bg-navy-900 file:px-4 file:py-1.5 file:text-sm file:font-semibold file:text-cream-50`} />
              <span className="mt-1 block text-xs font-normal text-ink-600">Excel (.xlsx), Word (.docx), PDF with selectable text, or CSV. Up to 4 MB. Older .xls and .doc files need to be saved in the newer format first.</span>
            </label>
            <label className={label}>Title parents will see<input name="title" required maxLength={120} className={input} placeholder="e.g. Term 1 mid-term results" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>
                Type
                <select name="kind" className={input} defaultValue="results">
                  {Object.entries(DOC_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className={label}>
                Grade
                <select name="grade" required className={input}>
                  {grades.map((g) => <option key={g} value={g}>{gradeName(g)}</option>)}
                </select>
              </label>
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
            <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">Upload and check</button>
            <div className="rounded-lg bg-cream-100 p-3 text-xs leading-relaxed text-ink-600">
              <p className="font-semibold text-navy-900">How matching works</p>
              <p className="mt-1">Shulife reads the table on its own servers; nothing is sent to an outside service. Each row is matched by <b>admission number</b>. Rows matched only by name, rows we can’t place, and anything outside the classes you chose are held for you to check. Nothing reaches a family until the batch is approved by the director or head teacher, and the original file is never shown to parents.</p>
            </div>
          </form>
        </Card>
        <Card title="Uploads">
          {!visible.length ? (
            <Empty title="No documents yet" body="Uploaded results sheets and class lists appear here with their review status." icon={Icon.Book} />
          ) : (
            <ul className="divide-y divide-cream-200">
              {visible.map((j) => {
                const st = JOB_STATUS[j.status];
                return (
                  <li key={j.id}>
                    <a href={`/app/documents/${j.id}/`} className="block py-3 hover:bg-cream-100/60">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-navy-900">{j.title}</p>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                      </div>
                      <p className="mt-0.5 text-sm text-ink-600">
                        {gradeName(j.gradeCode)}{j.streamIds.length ? ` ${j.streamIds.map(streamName).join(", ")}` : ""} · {DOC_KINDS[j.kind]} · {j.fileName} · {formatDate(new Date(j.createdAt))}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-600">
                        {j.status === "distributed" ? `${j.records} families sent · ${j.viewed} opened` : `${j.ready} of ${j.rows} rows ready${j.pending ? ` · ${j.pending} need a decision` : ""}${j.excluded ? ` · ${j.excluded} left out` : ""}`}
                      </p>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
