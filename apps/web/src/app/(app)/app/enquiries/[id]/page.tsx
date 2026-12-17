import { notFound, redirect } from "next/navigation";
import { formatDate, formatTime } from "@shulife/core";
import { enquiry } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { ENQUIRY_STATUS, ENQUIRY_TAGS } from "@/lib/comms-labels";
import { getPool, school, UUID_RE, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { enquiryStatusAction, replyEnquiryAction } from "../../comms-actions";

export const metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.enquiries(session.role)) redirect("/app/");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { error } = await searchParams;
  const s = await school(session.orgId);
  const t = await withDb((c) => enquiry(c, s.org.id, id));
  if (!t) notFound();

  return (
    <>
      <a href="/app/enquiries/" className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">All enquiries</a>
      <PageTitle title={t.subject} sub={`${t.family} · ${ENQUIRY_TAGS[t.tag]?.en ?? t.tag}`} action={<span className={`rounded-full px-3 py-1 text-sm font-semibold ${ENQUIRY_STATUS[t.status]?.cls}`}>{ENQUIRY_STATUS[t.status]?.en}</span>} />
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Conversation">
          <ol className="space-y-3">
            {t.messages.map((m) => (
              <li key={m.id} className={`max-w-[85%] rounded-xl p-3 text-sm ${m.direction === "out" ? "ml-auto bg-navy-900 text-cream-50" : "bg-cream-100 text-ink-900"}`}>
                <p className="whitespace-pre-line">{m.body}</p>
                <p className={`mt-1 text-[0.7rem] ${m.direction === "out" ? "text-cream-100/70" : "text-ink-600"}`}>
                  {m.author ?? (m.direction === "out" ? "School" : "Parent")} · {formatDate(new Date(m.at))} {formatTime(new Date(m.at))}
                </p>
              </li>
            ))}
          </ol>
          <form action={replyEnquiryAction} className="mt-5 space-y-3 border-t border-cream-200 pt-4">
            <input type="hidden" name="id" value={t.id} />
            <label className="block text-sm font-semibold text-navy-900">
              Reply
              <textarea name="body" required rows={4} className="mt-1 block w-full rounded-lg border border-cream-200 px-3 py-2.5" />
            </label>
            <label className="flex items-center gap-2 text-sm text-navy-900">
              <input type="checkbox" name="close" /> Close the enquiry after replying
            </label>
            <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">Send reply</button>
            <p className="text-xs text-ink-600">The parent sees your reply on their Shulife page. Don’t include other families’ details.</p>
          </form>
        </Card>
        <Card title="Family">
          <a href={`/app/families/${t.familyId}/`} className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t.family}</a>
          <p className="mt-2 text-sm text-ink-600">Opened {formatDate(new Date(t.createdAt))}</p>
          <form action={enquiryStatusAction} className="mt-4">
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="status" value={t.status === "closed" ? "open" : "closed"} />
            <button className="h-10 rounded-full px-5 text-sm font-semibold text-navy-900 ring-1 ring-cream-200">{t.status === "closed" ? "Reopen" : "Close without replying"}</button>
          </form>
        </Card>
      </div>
    </>
  );
}
