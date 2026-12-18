import { redirect } from "next/navigation";
import { gradeName } from "@shulife/core";
import { reviewQueue, termPosition } from "@shulife/demo";
import { school } from "@/lib/db";
import { Card, KSh, PageTitle } from "@/components/app/ui";
import { getSession } from "@/lib/session";
import { startNextTermAction } from "./actions";

export const metadata = { title: "Close the term" };

const input = "mt-1 block h-11 w-full rounded-lg border border-cream-200 bg-white px-3 text-[0.95rem] text-ink-900";
const label = "block text-sm font-semibold text-navy-900";

export default async function TermPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await getSession();
  if (session.role !== "director") redirect("/app/");
  const q = await searchParams;
  const s = await school(session.orgId);
  const term = s.terms.find((t) => t.status === "open");

  if (q.done) {
    return (
      <>
        <PageTitle title={`${q.done} is open`} sub="The previous term is closed. Unpaid fees stay owed and are paid off first; family credit will be used on the new invoices." />
        <Card title="What happened">
          <ul className="space-y-1 text-ink-600">
            <li>{q.enrolled} learners carried into the new term with their class, boarding, route and lunch.</li>
            {Number(q.promoted) > 0 && <li>{q.promoted} moved up a grade.</li>}
            {Number(q.graduated) > 0 && <li>{q.graduated} in your top grade were marked as graduated and won’t be invoiced.</li>}
          </ul>
        </Card>
        <Card title="Next steps" className="mt-4">
          <ol className="space-y-3">
            {[
              ["Check the new term’s fees", "They were copied from last term with any increase applied. Change anything that’s different.", "/setup/?step=fees"],
              ["Invoice the term", "Creates every learner’s invoice and applies family credit automatically.", "/setup/?step=invoices"],
              ["Tell parents", "Send an opening notice with the dates and how to pay.", "/app/notices/"],
            ].map(([t, d, href], i) => (
              <li key={t} className="flex gap-4">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-semibold text-cream-50">{i + 1}</span>
                <div>
                  <a href={href} className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t}</a>
                  <p className="text-sm text-ink-600">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </>
    );
  }

  if (!term) {
    return <PageTitle title="Close the term" sub="There is no open term. Set the term dates in Set-up first." />;
  }

  const next = term.number >= 3 ? { year: term.year + 1, number: 1 } : { year: term.year, number: term.number + 1 };
  const active = s.learners.filter((l) => l.status === "active");
  const owed = active.reduce((a, l) => a + Math.max(0, termPosition(s, l.id).balance), 0);
  const queue = reviewQueue(s).length;
  const invoiced = s.invoices.filter((i) => i.termId === term.id).length;

  return (
    <>
      <PageTitle title="Close the term" sub={`${term.name} · ${term.opening} to ${term.closing}`} />
      {q.error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{q.error}</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Card title="Before you close">
          <ul className="space-y-3 text-[0.95rem]">
            <li className="flex justify-between gap-4"><span className="text-ink-600">Learners invoiced this term</span><b>{invoiced} of {active.length}</b></li>
            <li className="flex justify-between gap-4"><span className="text-ink-600">Still owed (carries forward)</span><KSh cents={owed} /></li>
            <li className="flex justify-between gap-4"><span className="text-ink-600">Payments waiting in the review queue</span><b className={queue ? "text-due" : ""}>{queue}</b></li>
          </ul>
          <p className="mt-5 text-sm text-ink-600">Nothing is lost when a term closes. Unpaid fees stay on each statement as “balance brought forward” and are paid off first. Payments that arrive later are still matched.</p>
          {queue > 0 && <p className="mt-3 rounded-lg bg-partial/15 p-3 text-sm text-navy-900">It’s best to clear the review queue first, so every payment counts against the right term.</p>}
        </Card>

        <Card title="Start the next term">
          <form action={startNextTermAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>Year<input name="year" type="number" min={term.year} defaultValue={next.year} className={input} required /></label>
              <label className={label}>Term
                <select name="number" defaultValue={next.number} className={input}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>Term {n}</option>)}
                </select>
              </label>
              <label className={label}>Opens<input name="opens" type="date" className={input} required /></label>
              <label className={label}>Closes<input name="closes" type="date" className={input} required /></label>
              <label className={label}>Fees due by<input name="due" type="date" className={input} required /></label>
              <label className={label}>Fee increase (%)<input name="uplift" type="number" min={0} max={50} step="0.5" defaultValue={0} className={input} /></label>
            </div>
            <label className="flex items-start gap-3 rounded-lg bg-cream-50 p-3 text-sm">
              <input type="checkbox" name="promote" value="yes" defaultChecked={next.number === 1} className="mt-1" />
              <span><b className="text-navy-900">Move every learner up a grade.</b> For the first term of a new school year only. Learners in your top grade ({s.grades.length ? gradeName(s.grades[s.grades.length - 1]) : "—"}) are marked as graduated.</span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="confirm" value="yes" className="mt-1" required />
              <span>Close {term.name}. Staff can no longer invoice it, and new invoices go on the new term.</span>
            </label>
            <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50 hover:bg-navy-800">Close {term.name} and open the next term</button>
          </form>
        </Card>
      </div>
    </>
  );
}
