import { redirect } from "next/navigation";
import { formatDate } from "@shulife/core";
import { listNotices, type NoticeRow } from "@shulife/db";
import { AudiencePicker } from "@/components/app/audience-picker";
import { Card, PageTitle } from "@/components/app/ui";
import { audienceOptions } from "@/lib/audience-options";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { saveNoticeAction } from "../comms-actions";
import { DemoNotices } from "./demo-notices";
import { STATUS, shownStatus } from "./status";

export const metadata = { title: "Notices" };

const input = "mt-1 block w-full rounded-lg border border-cream-200 bg-white px-3 py-2.5 text-[0.95rem]";
const label = "block text-sm font-semibold text-navy-900";

export default async function Notices({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!getPool()) return <DemoNotices />;
  const session = await getSession();
  if (!can.sendNotice(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  const { error } = await searchParams;
  const notices = (await withDb((c) => listNotices(c, s.org.id))) ?? [];
  const teacher = session.role === "class_teacher";
  const awaiting = notices.filter((n) => n.status === "awaiting_approval");

  return (
    <>
      <PageTitle title="Notices" sub="Announcements, circulars and urgent notices, sent to exactly the families they concern" />
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}
      {can.approveNotice(session.role) && awaiting.length > 0 && (
        <Card title={`Awaiting your approval (${awaiting.length})`} className="mb-5">
          <NoticeList rows={awaiting} />
        </Card>
      )}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_1fr]">
        <Card title="New notice">
          <form action={saveNoticeAction} className="space-y-4">
            <label className={label}>
              Title
              <input name="title" required maxLength={140} className={input} placeholder="e.g. Half-term dates" />
            </label>
            <label className={label}>
              Message (English)
              <textarea name="bodyEn" required rows={5} className={input} />
            </label>
            <label className={label}>
              Message (Kiswahili) <span className="font-normal text-ink-600">optional; parents who chose Kiswahili see this</span>
              <textarea name="bodySw" rows={4} className={input} />
            </label>
            <AudiencePicker {...audienceOptions(s, session)} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>
                Priority
                <select name="priority" className={input} defaultValue="routine">
                  <option value="routine">Routine</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className={label}>
                Type
                <select name="category" className={input} defaultValue="general">
                  <option value="general">General</option>
                  <option value="academic">Academic</option>
                  <option value="finance">Fees and finance</option>
                  <option value="event">Event</option>
                  <option value="closure">Closure</option>
                  {can.approveNotice(session.role) && <option value="emergency">Emergency</option>}
                </select>
              </label>
              <label className={label}>
                Publish at <span className="font-normal text-ink-600">blank = now</span>
                <input name="scheduledFor" type="datetime-local" className={input} />
              </label>
              <label className={label}>
                Stops showing as current after <span className="font-normal text-ink-600">optional</span>
                <input name="expiresAt" type="date" className={input} />
              </label>
            </div>
            <fieldset className="space-y-2 rounded-lg bg-cream-50 p-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <input type="checkbox" name="requiresAck" /> Ask parents to acknowledge it
              </label>
              <label className="block text-sm text-navy-900">
                Question for parents <span className="text-ink-600">optional, e.g. “Will your child attend?”</span>
                <input name="responsePrompt" maxLength={200} className={input} />
              </label>
            </fieldset>
            {!teacher && (
              <label className="flex items-start gap-2 text-sm text-ink-600">
                <input type="checkbox" name="confirm" className="mt-1" /> I’ve checked the audience. Required for whole-school and urgent notices.
              </label>
            )}
            <p className="text-xs text-ink-600">Parents see notices in their Shulife page. SMS and WhatsApp alerts are switched off until the school’s messaging account is connected.</p>
            <div className="flex flex-wrap gap-3">
              <button name="intent" value="publish" className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">
                {teacher ? "Send for approval" : "Publish"}
              </button>
              <button name="intent" value="draft" className="h-11 rounded-full px-6 text-sm font-semibold text-navy-900 ring-1 ring-navy-900">
                Save as draft
              </button>
            </div>
          </form>
        </Card>
        <Card title="All notices">
          {notices.length ? <NoticeList rows={notices} /> : <p className="text-sm text-ink-600">No notices yet. The first one you publish appears here with its read and acknowledgement counts.</p>}
        </Card>
      </div>
    </>
  );
}

function NoticeList({ rows }: { rows: NoticeRow[] }) {
  return (
    <ul className="divide-y divide-cream-200">
      {rows.map((n) => {
        const st = STATUS[shownStatus(n)] ?? STATUS.draft;
        return (
          <li key={n.id} className="py-3">
            <a href={`/app/notices/${n.id}/`} className="group block">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy-900 group-hover:underline">
                  {n.priority === "urgent" && <span className="mr-2 rounded bg-due px-1.5 py-0.5 text-[0.7rem] font-bold text-white">URGENT</span>}
                  {n.title}
                </p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st[1]}`}>{st[0]}</span>
              </div>
              <p className="mt-1 text-xs text-ink-600">
                {n.audienceLabel} · {formatDate(new Date(n.publishedAt ?? n.createdAt))}
                {n.recipients > 0 && (
                  <>
                    {" "}· {n.recipients} families · {n.read} opened{n.requiresAck ? ` · ${n.acknowledged} acknowledged` : ""}
                  </>
                )}
              </p>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
