import { redirect } from "next/navigation";
import { formatDate, formatKes } from "@shulife/core";
import { FINANCE_KINDS, financeHistory, listFinanceRequests, type FinanceRequest } from "@shulife/db";
import { Card, Empty, PageTitle } from "@/components/app/ui";
import { Icon } from "@/components/icons";
import { getPool, school, withDb } from "@/lib/db";
import { actorId, can, getSession } from "@/lib/session";
import { staffNames } from "@/lib/staff";
import { cancelFinanceAction, decideFinanceAction, refundPaidAction } from "../finance-actions";
import { DONE, EFFECT, STATUS } from "./labels";

export const metadata = { title: "Approvals" };
const TABS = [["waiting", "Waiting"], ["refunds", "Refunds to pay"], ["history", "History"]] as const;
const btn = "h-9 rounded-full px-4 text-sm font-semibold";

export default async function Approvals({ searchParams }: { searchParams: Promise<{ tab?: string; error?: string; done?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.requestFinance(session.role)) redirect("/app/");
  const q = await searchParams;
  const tab = TABS.some(([k]) => k === q.tab) ? q.tab! : "waiting";
  const s = await school(session.orgId);
  const me = actorId(session);
  const approver = can.approveFinance(session.role);
  const status = tab === "waiting" ? ["pending"] : tab === "refunds" ? ["approved"] : ["approved", "rejected", "cancelled", "paid"];
  const all = (await withDb((c) => listFinanceRequests(c, s.org.id, { status: status as FinanceRequest["status"][] }))) ?? [];
  const rows = tab === "refunds" ? all.filter((r) => r.kind === "refund") : all;
  const history = new Map(await Promise.all(rows.slice(0, 60).map(async (r) => [r.id, (await withDb((c) => financeHistory(c, s.org.id, r.id))) ?? []] as const)));
  const names = await staffNames(rows.flatMap((r) => [r.requestedBy, r.decidedBy, ...(history.get(r.id) ?? []).map((h) => h.actor)]));
  const who = (id: string | null) => (id ? (id === me ? "you" : names.get(id) ?? "a staff member") : "");
  const learner = (id: string | null) => s.learners.find((l) => l.id === id);
  const family = (id: string | null) => s.families.find((f) => f.id === id);
  const k = (c: number) => formatKes(c);

  const subject = (r: FinanceRequest) => {
    const p = r.paymentId ? s.payments.find((x) => x.id === r.paymentId) : null;
    const l = learner(r.learnerId);
    const f = family(r.familyId) ?? (l ? family(l.familyId) : undefined);
    const fee = r.feeItemId ? s.feeItems.find((x) => x.id === r.feeItemId)?.name : null;
    return (
      <>
        {l && <>{l.firstName} {l.lastName} · Adm {l.admissionNumber}</>}
        {!l && f && <>{f.displayName}</>}
        {f && <> · <a className="underline decoration-gold-500 underline-offset-4" href={`/app/families/${f.id}/`}>{f.code}</a></>}
        {fee && <> · {fee}</>}
        {p && <> · payment {p.providerRef} of {k(p.amount)}{p.receiptNo ? ` (receipt ${p.receiptNo})` : ""}</>}
      </>
    );
  };

  return (
    <>
      <PageTitle title="Approvals" sub="Waivers, charges, credits, refunds and payment corrections need a second person. Nothing is posted until it is approved." />
      <nav className="mb-4 flex flex-wrap gap-2 text-sm font-semibold">
        {TABS.map(([key, label]) => (
          <a key={key} href={`/app/approvals/?tab=${key}`} className={`rounded-full px-3 py-1.5 ${tab === key ? "bg-navy-900 text-cream-50" : "text-navy-900 ring-1 ring-cream-200"}`}>{label}</a>
        ))}
      </nav>
      {q.error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{q.error}</p>}
      {q.done && DONE[q.done] && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">{DONE[q.done]}</p>}
      {tab === "waiting" && <p className="mb-4 text-sm text-ink-600">To ask for a change, open the family (or the payment) and use <b>Request a change</b>. {approver ? "You can approve anything you didn’t ask for yourself." : "The director or head teacher approves."}</p>}

      {!rows.length ? (
        <Empty title={tab === "waiting" ? "Nothing waiting" : tab === "refunds" ? "No refunds to pay" : "No decisions yet"} body={tab === "refunds" ? "Approved refunds appear here until someone records how the school paid them." : "Requests appear here as soon as someone asks for one."} icon={Icon.Check} />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const st = STATUS[r.status];
            const mine = r.requestedBy === me;
            return (
              <li key={r.id} className="rounded-xl bg-white p-4 ring-1 ring-cream-200" id={`f${r.id.slice(0, 8)}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-900">{FINANCE_KINDS[r.kind]} · {k(r.amount)}</p>
                    <p className="text-sm text-ink-600">{subject(r)}</p>
                    <p className="mt-1 text-sm text-navy-900">“{r.reason}”{r.evidence && <span className="text-ink-600"> · evidence: {r.evidence}</span>}</p>
                    <p className="mt-1 text-xs text-ink-600">Asked by {who(r.requestedBy)} on {formatDate(new Date(r.requestedAt))}{r.decidedBy && <> · {r.status === "rejected" ? "rejected" : "approved"} by {who(r.decidedBy)}{r.decisionNote ? `: “${r.decisionNote}”` : ""}</>}{r.paidRef && <> · paid, ref {r.paidRef}</>}</p>
                    {r.status === "pending" && <p className="mt-1 text-xs text-ink-600">{EFFECT[r.kind]}</p>}
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                </div>
                {r.status === "pending" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
                    {approver && !mine && (
                      <>
                        <form action={decideFinanceAction} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="decision" value="approve" />
                          <input name="note" maxLength={300} placeholder="Note (optional)" aria-label="Approval note" className="h-9 w-48 rounded-lg border border-cream-200 px-2 text-sm" />
                          <button className={`${btn} bg-navy-900 text-cream-50`}>Approve and post</button>
                        </form>
                        <form action={decideFinanceAction} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="decision" value="reject" />
                          <input name="note" required minLength={3} maxLength={300} placeholder="Why reject?" aria-label="Reason to reject" className="h-9 w-44 rounded-lg border border-cream-200 px-2 text-sm" />
                          <button className={`${btn} text-due ring-1 ring-due/40`}>Reject</button>
                        </form>
                      </>
                    )}
                    {approver && mine && <p className="text-xs text-ink-600">You asked for this, so another director or head teacher must approve it.</p>}
                    {mine && (
                      <form action={cancelFinanceAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className={`${btn} text-navy-900 ring-1 ring-cream-200`}>Withdraw request</button>
                      </form>
                    )}
                  </div>
                )}
                {r.kind === "reallocate" && r.status === "approved" && r.paymentId && (
                  <a href={`/app/review/?payment=${r.paymentId}`} className="mt-3 inline-block text-sm font-semibold text-navy-900 underline">
                    Assign this payment to the right family
                  </a>
                )}
                {r.kind === "refund" && r.status === "approved" && (
                  <form action={refundPaidAction} className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="back" value="/app/approvals/?tab=refunds" />
                    <input name="ref" required minLength={3} maxLength={120} placeholder="Bank or M-Pesa reference" aria-label="Refund payment reference" className="h-9 w-56 rounded-lg border border-cream-200 px-2 text-sm" />
                    <button className={`${btn} bg-navy-900 text-cream-50`}>Record refund as paid</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
