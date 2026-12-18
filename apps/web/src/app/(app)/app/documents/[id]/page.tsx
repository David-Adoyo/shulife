import { notFound, redirect } from "next/navigation";
import { formatDate, formatTime, gradeName } from "@shulife/core";
import { COLUMN_ROLES, DOC_KINDS, documentEvents, documentRows, getDocumentJob, type DocRowView } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { getPool, school, UUID_RE, withDb } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";
import { correctAction, remapAction, rowAction, stepAction } from "../actions";
import { EVENT_LABEL, JOB_STATUS, MATCH_LABEL, RESOLUTION_LABEL } from "../labels";

export const metadata = { title: "Document review" };

const DONE: Record<string, string> = {
  submitted: "Sent for approval.", approve: "Approved. Each family can now see their own child’s record.", return: "Sent back to review.",
  revoke: "Withdrawn. Families no longer see these records.", revoke_record: "That record was withdrawn.", discard: "Discarded, and the uploaded file was deleted.", submit: "Sent for approval.",
};
const FILTERS = [["review", "Needs a decision"], ["ready", "Ready"], ["excluded", "Left out"], ["all", "All rows"]] as const;
const btn = "h-9 rounded-full px-4 text-sm font-semibold";

export default async function DocumentReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; done?: string; f?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.documents(session.role)) redirect("/app/");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const q = await searchParams;
  const s = await school(session.orgId);
  const approver = can.approveDocuments(session.role);
  const data = await withDb(async (c) => {
    const job = await getDocumentJob(c, s.org.id, id);
    if (!job) return null;
    return { job, rows: await documentRows(c, s.org.id, id), events: approver ? await documentEvents(c, s.org.id, id) : [] };
  });
  if (!data) notFound();
  const { job, rows, events } = data;
  if (session.role === "class_teacher" && !job.streamIds.some((x) => session.streamIds.includes(x))) redirect("/app/documents/");

  const me = actorId(session);
  const st = JOB_STATUS[job.status];
  const editable = job.status === "review";
  const learners = new Map(s.learners.map((l) => [l.id, l]));
  const streams = new Map(s.streams.map((x) => [x.id, x]));
  const who = (lid: string | null) => {
    const l = lid ? learners.get(lid) : null;
    return l ? `${l.firstName} ${l.lastName} · Adm ${l.admissionNumber} · ${gradeName(l.gradeCode)} ${streams.get(l.streamId)?.name ?? ""}` : null;
  };
  const scope = s.learners
    .filter((l) => l.status === "active" && l.gradeCode === job.gradeCode && (!job.streamIds.length || job.streamIds.includes(l.streamId)))
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
  const valueCols = job.roles.map((r, i) => (r === "field" || r === "class" ? i : -1)).filter((i) => i >= 0);
  const count = (fn: (r: DocRowView) => boolean) => rows.filter(fn).length;
  const ready = (r: DocRowView) => ["auto", "confirmed", "assigned"].includes(r.resolution);
  const filter = FILTERS.some(([k]) => k === q.f) ? q.f! : count((r) => r.resolution === "pending") ? "review" : "all";
  const shown = rows.filter((r) => filter === "all" || (filter === "review" ? r.resolution === "pending" : filter === "ready" ? ready(r) : r.resolution === "excluded"));
  const pending = count((r) => r.resolution === "pending");
  const selfMade = me === job.uploadedBy || me === job.submittedBy;
  const value = (r: DocRowView, i: number) => r.corrected[String(i)] ?? r.cells[i] ?? "";

  return (
    <>
      <a href="/app/documents/" className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">All documents</a>
      <PageTitle
        title={job.title}
        sub={`${gradeName(job.gradeCode)}${job.streamIds.length ? ` ${job.streamIds.map((x) => streams.get(x)?.name ?? "").join(", ")}` : ""} · ${DOC_KINDS[job.kind]} · ${job.fileName}`}
        action={<span className={`rounded-full px-3 py-1 text-sm font-semibold ${st.cls}`}>{st.label}</span>}
      />
      {q.error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{q.error}</p>}
      {q.saved && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">Columns updated and every row checked again.</p>}
      {q.done && DONE[q.done] && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">{DONE[q.done]}</p>}

      <Card className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-sm text-ink-600">{st.help}</p>
            <p className="mt-2 text-sm font-semibold text-navy-900">
              {rows.length} rows · {count(ready)} ready · {pending} need a decision · {count((r) => r.resolution === "excluded")} left out
              {job.status === "distributed" && ` · ${count((r) => Boolean(r.record && !r.record.revokedAt && r.record.viewed))} opened by families`}
            </p>
            {job.revokedReason && <p className="mt-1 text-sm text-due">Withdrawn: {job.revokedReason}</p>}
            {job.discardedReason && <p className="mt-1 text-sm text-ink-600">Discarded: {job.discardedReason}</p>}
          </div>
          <div className="flex flex-col items-end gap-2">
            {editable && <Step job={job.id} t="submit" label="Send for approval" primary disabled={pending > 0} />}
            {job.status === "awaiting_approval" && approver && !selfMade && <Step job={job.id} t="approve" label="Approve and send to families" primary />}
            {job.status === "awaiting_approval" && approver && selfMade && <p className="max-w-xs text-right text-xs text-ink-600">You uploaded or sent this batch, so another director or head teacher must approve it.</p>}
            {job.status === "awaiting_approval" && approver && <Step job={job.id} t="return" label="Send back" reason />}
            {job.status === "distributed" && approver && <Step job={job.id} t="revoke" label="Withdraw from families" reason danger />}
            {(editable || job.status === "awaiting_approval") && <Step job={job.id} t="discard" label="Discard upload" reason danger />}
          </div>
        </div>
        {editable && pending > 0 && <p className="mt-3 text-xs text-ink-600">Decide every highlighted row first: confirm the suggested learner, choose the right one, or leave the row out with a reason.</p>}
      </Card>

      {job.warnings.length > 0 && (
        <div className="mb-5 rounded-lg bg-gold-500/15 p-3 text-sm text-navy-900">
          <p className="font-semibold">Check how this file was read ({job.method}, {Math.round(job.confidence * 100)}% confidence)</p>
          <ul className="mt-1 list-disc pl-5">{job.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      {editable && (
        <Card title="Columns" className="mb-5">
          <form action={remapAction} className="space-y-3">
            <input type="hidden" name="job" value={job.id} />
            <p className="text-sm text-ink-600">Shulife guessed what each column holds. Values marked “sent to parents” go to each family for their own child only. Changing this checks every row again and clears the decisions made so far.</p>
            <div className="overflow-x-auto">
              <table className="text-sm">
                <thead>
                  <tr>{job.headers.map((h, i) => <th key={i} className="whitespace-nowrap px-2 pb-1 text-left font-semibold text-navy-900">{h}</th>)}</tr>
                </thead>
                <tbody>
                  <tr>
                    {job.headers.map((h, i) => (
                      <td key={i} className="px-2">
                        <select name={`role_${i}`} defaultValue={job.roles[i]} aria-label={`What the “${h}” column holds`} className="h-9 rounded-lg border border-cream-200 bg-white px-2 text-sm">
                          {Object.entries(COLUMN_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                    ))}
                  </tr>
                  <tr>{job.headers.map((_, i) => <td key={i} className="px-2 pt-1 text-xs text-ink-600">e.g. {rows.find((r) => r.cells[i])?.cells[i] ?? "—"}</td>)}</tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm font-semibold text-navy-900">Header is on row<input name="headerRow" type="number" min={1} defaultValue={job.headerRow + 1} className="ml-2 h-9 w-20 rounded-lg border border-cream-200 px-2 text-sm" /></label>
              <button className={`${btn} text-navy-900 ring-1 ring-navy-900`}>Save columns and re-check</button>
            </div>
          </form>
        </Card>
      )}

      <nav className="mb-3 flex flex-wrap gap-2 text-sm font-semibold" aria-label="Filter rows">
        {FILTERS.map(([k, v]) => (
          <a key={k} href={`?f=${k}`} className={`rounded-full px-3 py-1.5 ${filter === k ? "bg-navy-900 text-cream-50" : "text-navy-900 ring-1 ring-cream-200"}`}>
            {v} ({k === "all" ? rows.length : k === "review" ? pending : k === "ready" ? count(ready) : count((r) => r.resolution === "excluded")})
          </a>
        ))}
      </nav>

      <ul className="space-y-3">
        {!shown.length && <li className="rounded-xl bg-white p-5 text-sm text-ink-600 ring-1 ring-cream-200">Nothing here.</li>}
        {shown.map((r) => {
          const m = MATCH_LABEL[r.matchStatus];
          const assigned = who(r.learnerId);
          return (
            <li key={r.id} id={`r${r.rowNo}`} className={`scroll-mt-24 rounded-xl bg-white p-4 ring-1 ${r.resolution === "pending" ? "ring-gold-500" : "ring-cream-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-900">
                    Row {r.rowNo}: {r.name ?? <i className="font-normal text-ink-600">no name</i>}{r.admission && <span className="font-normal text-ink-600"> · Adm {r.admission}</span>}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${m.cls}`}>{m.label}</span>
                    <span className="rounded-full bg-cream-100 px-2 py-0.5 font-semibold text-navy-900">{RESOLUTION_LABEL[r.resolution]}</span>
                    {r.record && <span className={`rounded-full px-2 py-0.5 font-semibold ${r.record.revokedAt ? "bg-due/10 text-due" : "bg-paid/15 text-navy-900"}`}>{r.record.revokedAt ? "Record withdrawn" : r.record.viewed ? "Opened by family" : "Sent, not opened yet"}</span>}
                  </p>
                  {r.note && r.resolution !== "auto" && <p className="mt-1 text-sm text-ink-600">{r.note}</p>}
                  {r.excludeReason && r.resolution === "excluded" && r.note !== r.excludeReason && <p className="mt-1 text-sm text-ink-600">Left out: {r.excludeReason}</p>}
                  {assigned && r.resolution !== "excluded" && <p className="mt-1 text-sm text-navy-900">{r.resolution === "pending" ? "Suggested: " : "Learner: "}<b>{assigned}</b></p>}
                </div>
                {editable && r.resolution !== "pending" && (
                  <form action={rowAction}>
                    <Hidden job={job.id} row={r} filter={filter} />
                    <input type="hidden" name="do" value="reopen" />
                    <button className={`${btn} text-navy-900 ring-1 ring-cream-200`}>Undo</button>
                  </form>
                )}
              </div>
              {valueCols.length > 0 && (
                <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {valueCols.map((i) => (
                    <div key={i} className="flex gap-1">
                      <dt className="text-ink-600">{job.headers[i]}:</dt>
                      <dd className={`font-semibold ${r.corrected[String(i)] !== undefined ? "text-gold-700" : "text-navy-900"}`} title={r.corrected[String(i)] !== undefined ? `Corrected from “${r.cells[i] ?? ""}”` : undefined}>{value(r, i) || "—"}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {editable && r.resolution === "pending" && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
                  {r.learnerId && (
                    <form action={rowAction}>
                      <Hidden job={job.id} row={r} filter={filter} />
                      <input type="hidden" name="do" value="confirm" />
                      <button className={`${btn} bg-navy-900 text-cream-50`}>Confirm</button>
                    </form>
                  )}
                  <form action={rowAction} className="flex flex-wrap items-center gap-2">
                    <Hidden job={job.id} row={r} filter={filter} />
                    <input type="hidden" name="do" value="assign" />
                    <select name="learner" required aria-label={`Learner for row ${r.rowNo}`} className="h-9 max-w-[18rem] rounded-lg border border-cream-200 bg-white px-2 text-sm">
                      <option value="">Choose the learner…</option>
                      {r.candidates.length > 0 && (
                        <optgroup label="Suggestions">
                          {r.candidates.filter((c) => scope.some((l) => l.id === c.learnerId)).map((c) => <option key={c.learnerId} value={c.learnerId}>{who(c.learnerId)}</option>)}
                        </optgroup>
                      )}
                      <optgroup label="Everyone in this document’s classes">
                        {scope.map((l) => <option key={l.id} value={l.id}>{l.lastName}, {l.firstName} · Adm {l.admissionNumber}</option>)}
                      </optgroup>
                    </select>
                    <button className={`${btn} text-navy-900 ring-1 ring-navy-900`}>Use this learner</button>
                  </form>
                  <form action={rowAction} className="flex flex-wrap items-center gap-2">
                    <Hidden job={job.id} row={r} filter={filter} />
                    <input type="hidden" name="do" value="exclude" />
                    <input name="reason" required minLength={3} placeholder="Why leave it out?" aria-label={`Reason to leave out row ${r.rowNo}`} className="h-9 w-44 rounded-lg border border-cream-200 px-2 text-sm" />
                    <button className={`${btn} text-due ring-1 ring-due/40`}>Leave out</button>
                  </form>
                </div>
              )}
              {editable && r.resolution !== "excluded" && valueCols.length > 0 && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">Correct a value</summary>
                  <form action={correctAction} className="mt-2 flex flex-wrap items-end gap-2">
                    <Hidden job={job.id} row={r} filter={filter} />
                    {valueCols.map((i) => (
                      <label key={i} className="text-xs font-semibold text-navy-900">
                        {job.headers[i]}
                        <input name={`c_${i}`} defaultValue={value(r, i)} maxLength={200} className="mt-0.5 block h-9 w-28 rounded-lg border border-cream-200 px-2 text-sm font-normal" />
                      </label>
                    ))}
                    <button className={`${btn} text-navy-900 ring-1 ring-navy-900`}>Save corrections</button>
                  </form>
                </details>
              )}
              {job.status === "distributed" && approver && r.record && !r.record.revokedAt && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer font-semibold text-due underline underline-offset-4">Withdraw this learner’s record</summary>
                  <form action={stepAction} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="job" value={job.id} />
                    <input type="hidden" name="t" value="revoke_record" />
                    <input type="hidden" name="record" value={r.record.id} />
                    <input name="reason" required minLength={3} placeholder="Reason" aria-label={`Reason to withdraw row ${r.rowNo}`} className="h-9 w-56 rounded-lg border border-cream-200 px-2 text-sm" />
                    <button className={`${btn} text-due ring-1 ring-due/40`}>Withdraw</button>
                  </form>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {approver && events.length > 0 && (
        <Card title="History" className="mt-6">
          <ul className="divide-y divide-cream-200 text-sm">
            {events.map((e, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <b className="text-navy-900">{EVENT_LABEL[e.action] ?? e.action}</b>
                  {e.rowNo && <span className="text-ink-600"> · row {e.rowNo}</span>}
                  {e.action === "cell.corrected" && e.before && e.after && <span className="text-ink-600"> · {e.after.column}: “{e.before.value}” → “{e.after.value}”</span>}
                  {e.reason && <span className="text-ink-600"> · {e.reason}</span>}
                  {e.actor === me && <span className="text-ink-600"> · you</span>}
                </span>
                <span className="text-xs text-ink-600">{formatDate(new Date(e.at))} {formatTime(new Date(e.at))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function Hidden({ job, row, filter }: { job: string; row: DocRowView; filter: string }) {
  return (
    <>
      <input type="hidden" name="job" value={job} />
      <input type="hidden" name="row" value={row.id} />
      <input type="hidden" name="rowNo" value={row.rowNo} />
      <input type="hidden" name="filter" value={filter} />
    </>
  );
}

function Step({ job, t, label, primary, reason, danger, disabled }: { job: string; t: string; label: string; primary?: boolean; reason?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <form action={stepAction} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="job" value={job} />
      <input type="hidden" name="t" value={t} />
      {reason && <input name="reason" required minLength={3} placeholder="Reason" aria-label={`Reason: ${label.toLowerCase()}`} className="h-10 w-48 rounded-lg border border-cream-200 px-3 text-sm" />}
      <button disabled={disabled} className={`h-10 rounded-full px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${primary ? "bg-navy-900 text-cream-50" : danger ? "text-due ring-1 ring-due/40" : "text-navy-900 ring-1 ring-cream-200"}`}>{label}</button>
    </form>
  );
}
