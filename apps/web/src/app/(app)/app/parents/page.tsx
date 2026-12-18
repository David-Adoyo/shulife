import { redirect } from "next/navigation";
import { formatDate } from "@shulife/core";
import { listParentLinks, parentSettings, type StaffLinkView } from "@shulife/db";
import { Card, Empty, PageTitle } from "@/components/app/ui";
import { Icon } from "@/components/icons";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { staffNames } from "@/lib/staff";
import { decideParentAction, parentSettingsAction, revokeParentAction } from "./actions";

export const metadata = { title: "Parent access" };
const TABS = [["waiting", "Waiting"], ["access", "With access"], ["closed", "Closed"], ["settings", "Settings"]] as const;
const DONE: Record<string, string> = {
  approved: "Approved. The parent can now see this family’s children.",
  rejected: "Rejected. The parent sees your note.",
  revoked: "Access removed. It won’t come back automatically.",
  settings: "Settings saved.",
};
const btn = "h-9 rounded-full px-4 text-sm font-semibold";
const input = "h-9 rounded-lg border border-cream-200 px-2 text-sm";

export default async function ParentAccess({ searchParams }: { searchParams: Promise<{ tab?: string; error?: string; done?: string }> }) {
  if (!getPool()) redirect("/app/");
  const session = await getSession();
  if (!can.parentAccess(session.role)) redirect("/app/");
  const q = await searchParams;
  const tab = TABS.some(([k]) => k === q.tab) ? q.tab! : "waiting";
  const s = await school(session.orgId);
  const decide = can.approveParents(session.role);
  const statuses = tab === "waiting" ? (["pending"] as const) : tab === "access" ? (["approved"] as const) : (["rejected", "revoked", "cancelled"] as const);
  const [rows, settings] = await Promise.all([
    tab === "settings" ? Promise.resolve([] as StaffLinkView[]) : withDb((c) => listParentLinks(c, s.org.id, [...statuses])).then((r) => r ?? []),
    withDb((c) => parentSettings(c, s.org.id)),
  ]);
  const names = await staffNames(rows.map((r) => r.decidedBy));
  const who = (id: string | null) => (id ? names.get(id) ?? "a staff member" : "");

  return (
    <>
      <PageTitle title="Parent access" sub="Parents sign in with a verified email. They see a family only after it’s linked here, or automatically when their email is on your records." />
      {q.error && <p role="alert" className="mb-4 rounded-xl bg-due/10 px-4 py-3 text-sm text-due">{q.error}</p>}
      {q.done && DONE[q.done] && <p role="status" className="mb-4 rounded-xl bg-paid/10 px-4 py-3 text-sm text-navy-900">{DONE[q.done]}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.filter(([k]) => k !== "settings" || can.settings(session.role)).map(([k, label]) => (
          <a key={k} href={`?tab=${k}`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? "bg-navy-900 text-cream-50" : "bg-white ring-1 ring-cream-200"}`}>
            {label}
          </a>
        ))}
      </div>

      {tab === "settings" && settings && (
        <Card>
          <form action={parentSettingsAction} className="space-y-4 text-sm">
            <label className="flex items-start gap-3">
              <input type="checkbox" name="autoLink" defaultChecked={settings.autoLink} className="mt-1 size-4" />
              <span>
                <b className="text-navy-900">Link parents automatically when their email is on our records</b>
                <span className="block text-ink-600">A parent who proves they own an email address already saved on a guardian’s record (for example from your class-list import) sees that family straight away. Turn this off to approve every parent by hand. Access you remove is never restored automatically.</span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" name="familyLinks" defaultChecked={settings.familyLinks} className="mt-1 size-4" />
              <span>
                <b className="text-navy-900">Keep the private family links working</b>
                <span className="block text-ink-600">The older links that open a family’s page without signing in. Turn this off once your parents have moved to sign-in; anyone using an old link is then asked to sign in.</span>
              </span>
            </label>
            <button className="h-10 rounded-full bg-navy-900 px-5 font-semibold text-cream-50">Save</button>
          </form>
        </Card>
      )}

      {tab !== "settings" && rows.length === 0 && (
        <Empty icon={Icon.Users} title={tab === "waiting" ? "No requests waiting" : "Nothing here yet"} body={tab === "waiting" ? "When a parent asks for access to a child, the request appears here for you to check." : "Parents who sign in and are linked to a family are listed here."} />
      )}

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} data-link={r.id}>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-navy-900">{r.email ?? "Parent"}</p>
                <p className="text-xs text-ink-600">
                  Asked {formatDate(new Date(r.requestedAt))}
                  {r.method === "email_on_record" && " · linked automatically (email on your records)"}
                  {r.method === "staff_approved" && r.decidedBy && ` · approved by ${who(r.decidedBy)}`}
                </p>
              </div>
              {r.familyId && (
                <a href={`/app/families/${r.familyId}/`} className="text-sm font-semibold text-navy-900 underline">
                  {r.familyName} · {r.familyCode}
                </a>
              )}
            </div>

            {(r.given.admission || r.given.firstName) && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-ink-600">Admission given</dt><dd className="font-mono">{r.given.admission ?? "—"}</dd></div>
                <div><dt className="text-xs text-ink-600">Child’s name given</dt><dd>{r.given.firstName ?? "—"}</dd></div>
                <div><dt className="text-xs text-ink-600">Says they are</dt><dd>{r.given.relationship ?? "—"}</dd></div>
                <div><dt className="text-xs text-ink-600">Phone given</dt><dd>{r.given.phone ?? "—"}</dd></div>
              </dl>
            )}

            {r.status === "pending" && (
              <div className="mt-3 rounded-xl bg-cream-100 p-3 text-sm">
                {r.learner ? (
                  <>
                    <p>
                      Matches <b>{r.learner.name}</b> ({r.learner.admission}). Approving gives access to everyone in {r.familyName ?? "this family"}:{" "}
                      <b>{r.familyLearners.map((k) => k.name).join(", ")}</b>.
                    </p>
                    <p className="mt-1 text-ink-600">
                      On your records: {[...r.guardianPhones, ...r.guardianEmails].join(" · ") || "no contact details"}. Call the number on record if you’re not sure.
                    </p>
                  </>
                ) : (
                  <p className="text-partial">No learner matches the admission number and name given. Check with the parent; if you know the child, enter their admission number to approve.</p>
                )}
              </div>
            )}

            {r.status === "approved" && (
              <p className="mt-3 text-sm text-ink-600">Can see: {r.familyLearners.map((k) => `${k.name} (${k.admission})`).join(", ") || "—"}</p>
            )}
            {r.note && r.status !== "pending" && <p className="mt-2 text-sm text-navy-900">Note: {r.note}</p>}

            {decide && r.status === "pending" && (
              <div className="mt-3 flex flex-wrap gap-3 border-t border-cream-200 pt-3">
                <form action={decideParentAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="decision" value="approve" />
                  {!r.learner && <input name="admission" required placeholder="Admission number" aria-label="Admission number of the child" className={`${input} w-40`} />}
                  <input name="note" maxLength={300} placeholder="How you checked (optional)" aria-label="How you checked" className={`${input} w-56`} />
                  <button className={`${btn} bg-navy-900 text-cream-50`}>Approve</button>
                </form>
                <form action={decideParentAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="decision" value="reject" />
                  <input name="note" required minLength={3} maxLength={300} placeholder="Why? The parent sees this" aria-label="Reason to reject" className={`${input} w-56`} />
                  <button className={`${btn} text-due ring-1 ring-due/40`}>Reject</button>
                </form>
              </div>
            )}
            {decide && r.status === "approved" && (
              <details className="mt-3 border-t border-cream-200 pt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-navy-900">Remove access</summary>
                <form action={revokeParentAction} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input name="reason" required minLength={3} maxLength={300} placeholder="Reason (kept on record)" aria-label="Reason for removing access" className={`${input} w-64`} />
                  <button className={`${btn} text-due ring-1 ring-due/40`}>Remove access</button>
                </form>
              </details>
            )}
          </Card>
          </div>
        ))}
      </div>
    </>
  );
}
