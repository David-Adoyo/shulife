import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { autoLinkByEmail, parentLinks, schoolsForParents } from "@shulife/db";
import { Wordmark } from "@/components/brand";
import { withDb } from "@/lib/db";
import { getParent } from "@/lib/parent";
import { cancelLinkAction, openFamilyAction, requestLinkAction, signOutParent } from "./actions";
import { F, type FLang } from "./strings";

export const metadata: Metadata = { title: "My children", robots: { index: false } };
export const dynamic = "force-dynamic";

const day = (iso: string, lang: FLang) => new Date(iso).toLocaleDateString(lang === "sw" ? "sw-KE" : "en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

export default async function MyChildren({ searchParams }: { searchParams: Promise<{ lang?: string; done?: string; error?: string }> }) {
  const q = await searchParams;
  const lang: FLang = q.lang === "sw" ? "sw" : "en";
  const t = F[lang];
  const parent = await getParent();
  if (!parent) redirect(`/family/sign-in/?lang=${lang}`);
  // A school may have added this email since the last visit.
  await withDb((c) => autoLinkByEmail(c, parent.id, parent.email));
  const [links, schools] = await Promise.all([withDb((c) => parentLinks(c, parent.id)), withDb((c) => schoolsForParents(c))]).then(([a, b]) => [a ?? [], b ?? []] as const);
  const approved = links.filter((l) => l.status === "approved");
  const pending = links.filter((l) => l.status === "pending");
  const closed = links.filter((l) => l.status === "rejected" || l.status === "revoked").slice(0, 5);
  const done = q.done === "approved" ? t.doneApproved : q.done === "pending" ? t.donePending : q.done === "cancelled" ? t.doneCancelled : null;
  const err = q.error === "too_many" ? t.errTooMany : q.error ? t.errRequest : null;
  const Hidden = () => <input type="hidden" name="lang" value={lang} />;

  return (
    <main className="min-h-screen bg-cream-50 px-4 py-8">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between gap-3">
          <Wordmark size="sm" />
          <div className="flex items-center gap-4 text-sm">
            <a href={`?lang=${lang === "sw" ? "en" : "sw"}`} className="font-semibold text-navy-900 underline">
              {t.lang}
            </a>
            <form action={signOutParent}>
              <Hidden />
              <button className="font-semibold text-navy-900 underline">{t.signOut}</button>
            </form>
          </div>
        </div>
        <h1 className="mt-10 text-3xl font-bold tracking-tight text-navy-900">{t.myChildren}</h1>
        <p className="mt-1 text-sm text-ink-600">
          {t.signedInAs} {parent.email}
        </p>
        {done && <p role="status" className="mt-5 rounded-xl bg-paid/10 p-4 text-sm text-navy-900">{done}</p>}

        <section className="mt-6 space-y-3">
          {approved.length === 0 && (
            <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
              <p className="font-semibold text-navy-900">{t.none}</p>
              <p className="mt-1 text-sm text-ink-600">{t.noneBody}</p>
            </div>
          )}
          {approved.map((l) => (
            <form key={l.id} action={openFamilyAction} className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
              <Hidden />
              <input type="hidden" name="family" value={l.familyId!} />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-ink-600">{l.schoolName}</p>
                  <ul className="mt-2 space-y-1">
                    {l.children.map((k) => (
                      <li key={k.id} className="text-lg font-semibold text-navy-900">
                        {k.name} {k.grade && <span className="text-sm font-normal text-ink-600">· {k.grade}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
                <button className="shrink-0 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-cream-50">{t.open}</button>
              </div>
            </form>
          ))}
        </section>

        {pending.length > 0 && (
          <section className="mt-6 space-y-2">
            <h2 className="font-semibold text-navy-900">{t.pending}</h2>
            <p className="text-sm text-ink-600">{t.pendingBody}</p>
            {pending.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-cream-200">
                <span>
                  <b className="text-navy-900">{l.givenFirstName}</b> · {l.givenAdmission} · {l.schoolName}
                  <span className="block text-xs text-ink-600">{day(l.requestedAt, lang)}</span>
                </span>
                <form action={cancelLinkAction}>
                  <Hidden />
                  <input type="hidden" name="id" value={l.id} />
                  <button className="font-semibold text-navy-900 underline">{t.withdraw}</button>
                </form>
              </div>
            ))}
          </section>
        )}

        {closed.length > 0 && (
          <section className="mt-6 space-y-2">
            {closed.map((l) => (
              <div key={l.id} className="rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-cream-200">
                <b className="text-due">{l.status === "revoked" ? t.revoked : t.rejected}</b> · {l.givenFirstName ?? l.familyName ?? l.schoolName} · {l.schoolName}
                {l.note && <p className="mt-1 text-navy-900">{l.note}</p>}
              </div>
            ))}
          </section>
        )}

        <section id="add" className="mt-8 scroll-mt-6 rounded-2xl bg-white p-5 ring-1 ring-cream-200">
          <h2 className="font-semibold text-navy-900">{t.addChild}</h2>
          <p className="mt-1 text-sm text-ink-600">{t.addChildBody}</p>
          {err && <p className="mt-3 rounded-lg bg-due/10 p-3 text-sm text-due">{err}</p>}
          {schools.length === 0 ? (
            <p className="mt-3 text-sm text-ink-600">{t.noSchools}</p>
          ) : (
            <form action={requestLinkAction} className="mt-4 grid grid-cols-2 gap-3">
              <Hidden />
              <label className="col-span-2 text-sm font-semibold text-navy-900">
                {t.school}
                <select name="school" required defaultValue="" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 bg-white px-3 text-base font-normal">
                  <option value="" disabled>
                    {t.chooseSchool}
                  </option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-navy-900">
                {t.admission}
                <input name="admission" required maxLength={20} autoComplete="off" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 text-base font-normal" />
              </label>
              <label className="text-sm font-semibold text-navy-900">
                {t.firstName}
                <input name="firstName" required minLength={2} maxLength={60} autoComplete="off" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 text-base font-normal" />
              </label>
              <label className="text-sm font-semibold text-navy-900">
                {t.relationship}
                <select name="relationship" required className="mt-1 block h-11 w-full rounded-lg border border-cream-200 bg-white px-3 text-base font-normal">
                  {Object.entries(t.rel).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-navy-900">
                {t.phone}
                <input name="phone" inputMode="tel" maxLength={20} autoComplete="tel" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 text-base font-normal" />
              </label>
              <button className="col-span-2 h-11 rounded-full bg-navy-900 text-sm font-semibold text-cream-50">{t.send}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
