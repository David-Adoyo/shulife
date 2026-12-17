import { redirect } from "next/navigation";
import { formatDate, formatTime } from "@shulife/core";
import { listEnquiries } from "@shulife/db";
import { Card, PageTitle } from "@/components/app/ui";
import { ENQUIRY_STATUS, ENQUIRY_TAGS } from "@/lib/comms-labels";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";

export const metadata = { title: "Enquiries" };

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ status?: string; tag?: string }> }) {
  if (!getPool()) redirect("/app/notices/");
  const session = await getSession();
  if (!can.enquiries(session.role)) redirect("/app/");
  const s = await school(session.orgId);
  const { status = "open", tag } = await searchParams;
  const all = (await withDb((c) => listEnquiries(c, s.org.id))) ?? [];
  const rows = all.filter((t) => (status === "all" || t.status === status) && (!tag || t.tag === tag));
  const count = (st: string) => all.filter((t) => t.status === st).length;

  return (
    <>
      <PageTitle title="Enquiries" sub="Questions parents send from their Shulife page. Replies appear on the parent’s page." />
      <nav className="mb-4 flex flex-wrap gap-2 text-sm font-semibold">
        {[["open", `Waiting for us (${count("open")})`], ["answered", `Answered (${count("answered")})`], ["closed", `Closed (${count("closed")})`], ["all", "All"]].map(([k, l]) => (
          <a key={k} href={`?status=${k}${tag ? `&tag=${tag}` : ""}`} className={`rounded-full px-3 py-1.5 ${status === k ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>{l}</a>
        ))}
        <span className="mx-1 self-center text-cream-300">|</span>
        {Object.entries(ENQUIRY_TAGS).map(([k, v]) => (
          <a key={k} href={`?status=${status}${tag === k ? "" : `&tag=${k}`}`} className={`rounded-full px-3 py-1.5 ${tag === k ? "bg-gold-300 text-navy-950" : "ring-1 ring-cream-200 text-navy-900"}`}>{v.en}</a>
        ))}
      </nav>
      <Card className="!p-0 overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-ink-600">Nothing here.</p>
        ) : (
          <ul className="divide-y divide-cream-200">
            {rows.map((t) => {
              const last = t.messages.at(-1);
              return (
                <li key={t.id}>
                  <a href={`/app/enquiries/${t.id}/`} className="block px-5 py-4 hover:bg-cream-50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-navy-900">{t.subject}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ENQUIRY_STATUS[t.status]?.cls}`}>{ENQUIRY_STATUS[t.status]?.en}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-600">
                      {t.family} · {ENQUIRY_TAGS[t.tag]?.en ?? t.tag} · {formatDate(new Date(t.lastMessageAt))} {formatTime(new Date(t.lastMessageAt))}
                    </p>
                    {last && <p className="mt-1 line-clamp-1 text-sm text-ink-600">{last.direction === "out" ? "You: " : ""}{last.body}</p>}
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
