import { notFound, redirect } from "next/navigation";
import { formatDate, formatTime } from "@shulife/core";
import { noticeDetail } from "@shulife/db";
import { Card, Kpi, PageTitle } from "@/components/app/ui";
import { getPool, school, UUID_RE, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { changeNoticeAction, publishNoticeAction } from "../../comms-actions";
import { STATUS, shownStatus } from "../status";

export const metadata = { title: "Notice" };

export default async function NoticePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; filter?: string }> }) {
  if (!getPool()) redirect("/app/notices/");
  const session = await getSession();
  if (!can.sendNotice(session.role)) redirect("/app/");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { error, filter } = await searchParams;
  const s = await school(session.orgId);
  const n = await withDb((c) => noticeDetail(c, s.org.id, id));
  if (!n) notFound();
  const st = STATUS[shownStatus(n)] ?? STATUS.draft;
  const total = n.recipients.length;
  const read = n.recipients.filter((r) => r.readAt).length;
  const acked = n.recipients.filter((r) => r.acknowledgedAt).length;
  const manage = can.approveNotice(session.role) || session.role === "front_office";
  const rows = n.recipients.filter((r) => (filter === "unread" ? !r.readAt : filter === "pending" ? !r.acknowledgedAt : true));

  return (
    <>
      <a href="/app/notices/" className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">All notices</a>
      <PageTitle title={n.title} sub={`${n.audienceLabel} · ${n.category} · ${n.priority}`} action={<span className={`rounded-full px-3 py-1 text-sm font-semibold ${st[1]}`}>{st[0]}</span>} />
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}

      {total > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Kpi label="Families" value={total} hint="Sent to in Shulife" />
          <Kpi label="Opened" value={`${read}`} hint={`${total ? Math.round((read / total) * 100) : 0}% have opened it in Shulife`} />
          {n.requiresAck ? <Kpi label="Acknowledged" value={acked} hint={`${total - acked} still to acknowledge`} /> : <Kpi label="Not yet opened" value={total - read} />}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.2fr]">
        <Card title="Message">
          <p className="whitespace-pre-line text-ink-900">{n.bodyEn}</p>
          {n.bodySw && (
            <>
              <p className="mt-4 text-xs font-semibold text-ink-600">Kiswahili</p>
              <p className="whitespace-pre-line text-ink-900">{n.bodySw}</p>
            </>
          )}
          {n.responsePrompt && <p className="mt-4 rounded-lg bg-cream-50 p-3 text-sm"><b>Question for parents:</b> {n.responsePrompt}</p>}
          <p className="mt-4 text-xs text-ink-600">
            {n.publishedAt ? `${Date.parse(n.publishedAt) > Date.now() ? "Scheduled for" : "Published"} ${formatDate(new Date(n.publishedAt))} ${formatTime(new Date(n.publishedAt))}` : "Not published"}
            {n.expiresAt ? ` · current until ${formatDate(new Date(n.expiresAt))}` : ""}
          </p>
          {manage && (
            <div className="mt-5 flex flex-wrap gap-3 border-t border-cream-200 pt-4">
              {(n.status === "draft" || (n.status === "awaiting_approval" && can.approveNotice(session.role))) && (
                <form action={publishNoticeAction}>
                  <input type="hidden" name="id" value={n.id} />
                  <button className="h-10 rounded-full bg-navy-900 px-5 text-sm font-semibold text-cream-50">{n.status === "awaiting_approval" ? "Approve and publish" : "Publish now"}</button>
                </form>
              )}
              {n.status === "published" && (
                <form action={changeNoticeAction}>
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="status" value="archived" />
                  <button className="h-10 rounded-full px-5 text-sm font-semibold text-navy-900 ring-1 ring-cream-200">Archive</button>
                </form>
              )}
              {(n.status === "published" || n.status === "archived") && (
                <form action={changeNoticeAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="status" value="withdrawn" />
                  <input name="reason" required placeholder="Reason for withdrawing" className="h-10 rounded-lg border border-cream-200 px-3 text-sm" />
                  <button className="h-10 rounded-full px-5 text-sm font-semibold text-due ring-1 ring-due/40">Withdraw</button>
                </form>
              )}
            </div>
          )}
          {n.status === "withdrawn" && <p className="mt-4 text-sm text-ink-600">Withdrawn: parents no longer see this notice. The record stays in the audit log.</p>}
        </Card>

        <Card
          title="Families"
          action={
            total > 0 && (
              <nav className="flex gap-1 text-xs font-semibold">
                {[["", "All"], ["unread", "Not opened"], ...(n.requiresAck ? [["pending", "Not acknowledged"]] : [])].map(([k, l]) => (
                  <a key={k} href={`?filter=${k}`} className={`rounded-full px-3 py-1 ${(filter ?? "") === k ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>{l}</a>
                ))}
              </nav>
            )
          }
        >
          {total === 0 ? (
            <p className="text-sm text-ink-600">Families are added when the notice is published.</p>
          ) : (
            <ul className="divide-y divide-cream-200 text-sm">
              {rows.slice(0, 300).map((r) => (
                <li key={r.familyId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <a href={`/app/families/${r.familyId}/`} className="font-semibold text-navy-900 hover:underline">{r.family}</a>
                  <span className="text-xs text-ink-600">
                    {r.acknowledgedAt ? `Acknowledged ${formatDate(new Date(r.acknowledgedAt))}` : r.readAt ? `Opened ${formatDate(new Date(r.readAt))}` : "Not opened yet"}
                    {r.response ? ` · “${r.response}”` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-600">“Opened” means the family viewed the notice in Shulife. It isn’t counted from message delivery.</p>
        </Card>
      </div>
    </>
  );
}
