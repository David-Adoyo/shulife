import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatKes, formatTime } from "@shulife/core";
import { attendanceSummary, familyClaims, familyRefunds, type FamilyClaim, familyDocuments, markDocumentsViewed, type FamilyDocument, familyEnquiries, familyEvents, familyNotices, getModules, markNoticeRead, publishedResultsFor, type FamilyEvent, type FamilyNotice, type PublishedResult, type Thread } from "@shulife/db";
import { parentView } from "@shulife/demo";
import { Wordmark } from "@/components/brand";
import { ENQUIRY_STATUS, ENQUIRY_TAGS, EVENT_KINDS } from "@/lib/comms-labels";
import { getPool, orgForFamily, schoolForFamily, UUID_RE, withDb } from "@/lib/db";
import { familyAccess } from "@/lib/parent";
import { parentTokenKind, verifyParentToken } from "@/lib/session";
import { acknowledgeAction, claimAction, newEnquiryAction, replyAction, rsvpAction } from "./actions";
import { T, type Lang } from "./strings";

/**
 * Family Hub (masterplan v3 §5): one place for a family's school updates, calendar,
 * children, fees and questions to the school. Mobile-first, renders on the server and
 * works without JavaScript. Access is the family's signed, expiring link; every query is
 * scoped to that family in its own school.
 */
export const metadata: Metadata = { title: "Family Hub", robots: { index: false } };
export const dynamic = "force-dynamic";

type Tab = "home" | "updates" | "calendar" | "learning" | "fees" | "enquiries";
type Q = { lang?: string; tab?: string; n?: string; t?: string; child?: string; new?: string; done?: string; error?: string; receipt?: string };

export default async function FamilyHub({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Q> }) {
  const { token } = await params;
  const q = await searchParams;
  const familyId = await familyAccess(token);
  // A real link that no longer opens (school turned links off, or access was removed): ask to sign in.
  if (!familyId) {
    if (verifyParentToken(token)) redirect(`/family/sign-in/${q.lang === "sw" ? "?lang=sw" : ""}`);
    notFound();
  }
  const viaAccount = parentTokenKind(token) === "session";
  const s = await schoolForFamily(familyId);
  if (!s) notFound();
  const v = parentView(s, familyId);
  if (!v) notFound();
  const lang: Lang = q.lang === "sw" || (q.lang !== "en" && v.family.lang === "sw") ? "sw" : "en";
  const t = T[lang];
  const tab: Tab = (["home", "updates", "calendar", "learning", "fees", "enquiries"] as const).find((x) => x === q.tab) ?? "home";
  const live = Boolean(getPool());
  const org = live ? await orgForFamily(familyId) : null;

  // Opening a notice records that the family has seen it (not the same as acknowledging it).
  if (org && q.n && UUID_RE.test(q.n)) await withDb((c) => markNoticeRead(c, org, familyId, q.n!));
  const [notices, events, threads] = org
    ? await Promise.all([withDb((c) => familyNotices(c, org, familyId)), withDb((c) => familyEvents(c, org, familyId)), withDb((c) => familyEnquiries(c, org, familyId))]).then(([a, b, c]) => [a ?? [], b ?? [], c ?? []] as [FamilyNotice[], FamilyEvent[], Thread[]])
    : ([demoNotices(v.notices), [] as FamilyEvent[], [] as Thread[]] as const);

  // Learning: only published results, and only for this family's own children.
  const kidIds = v.children.map((c) => c.id);
  const learning = org && tab === "learning"
    ? await withDb(async (c) => {
        const mods = await getModules(c, org);
        // This term, plus the last 90 days so recent registers always show.
        const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
        const recent = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
        const from = v.term.opening < recent ? v.term.opening : recent;
        const to = v.term.closing > today ? v.term.closing : today;
        const documents = await familyDocuments(c, org, kidIds);
        // Record that the family opened the selected child's records (shown to staff as "opened").
        const shownChild = kidIds.includes(q.child ?? "") ? q.child : kidIds[0];
        await markDocumentsViewed(c, org, documents.filter((d) => d.learnerId === shownChild).map((d) => d.id));
        return { results: await publishedResultsFor(c, org, kidIds), attendance: mods.attendance ? await attendanceSummary(c, org, kidIds, from, to) : null, documents };
      })
    : null;

  // Fees: the family's own payment reports and approved refunds.
  const money = org && tab === "fees"
    ? await withDb(async (c) => ({ claims: await familyClaims(c, s, familyId), refunds: await familyRefunds(c, org, familyId) }))
    : null;

  const href = (query: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ lang, ...Object.fromEntries(Object.entries(query).filter(([, x]) => x !== undefined)) as Record<string, string> });
    return `/p/${token}/?${p.toString()}`;
  };
  const k = (c: number) => formatKes(Math.round(Math.max(0, c) / 100) * 100);
  const childName = (id: string) => v.children.find((c) => c.id === id)?.name ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = events.filter((e) => e.date >= today && e.status === "published");
  const needsAck = notices.filter((n) => n.requiresAck && !n.acknowledgedAt && !n.past);
  const unread = notices.filter((n) => !n.readAt && !n.past);
  const rsvpDue = upcoming.filter((e) => e.rsvp && !e.response);
  const answered = threads.filter((x) => x.status === "answered");
  const hidden = { token, lang };

  return (
    <div lang={lang === "sw" ? "sw" : "en-GB"} className="mx-auto min-h-screen max-w-md bg-cream-50 pb-24">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-navy-900 px-5 py-3.5 text-cream-50">
        <div className="min-w-0">
          <p className="truncate font-display text-lg">{v.school}</p>
          <p className="truncate text-xs text-cream-100/70">{v.term.name} · {v.family.displayName}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {viaAccount && (
            <a href={`/family/?lang=${lang}`} className="rounded-full bg-cream-50/10 px-3 py-1.5 text-xs font-semibold">
              {lang === "sw" ? "Watoto wangu" : "My children"}
            </a>
          )}
          <a href={href({ tab, n: q.n, t: q.t, child: q.child }).replace(`lang=${lang}`, `lang=${lang === "en" ? "sw" : "en"}`)} className="rounded-full bg-cream-50/10 px-3 py-1.5 text-xs font-semibold">
            {t.otherLang}
          </a>
        </div>
      </header>

      <main className="px-4 pt-5">
        {q.done && <Banner tone="ok">{q.done === "ack" ? t.ackDone : q.done === "rsvp" ? t.rsvpDone : q.done === "claim" ? t.claimDone : q.done === "claim_matched" ? `${t.claimMatched}${q.receipt ? ` (${q.receipt})` : ""}` : t.sentDone}</Banner>}
        {q.error && <Banner tone="err">{q.error === "short" ? t.tooShort : q.error === "claim" ? t.claimError : q.error === "claims" ? t.claimsError : q.error === "amount" ? t.amountError : t.notAvailable}</Banner>}

        {tab === "home" && (
          <div className="space-y-5">
            <p className="text-ink-600">{t.hello}</p>
            {(needsAck.length > 0 || rsvpDue.length > 0 || answered.length > 0) && (
              <Section title={t.attention}>
                <ul className="space-y-2">
                  {needsAck.map((n) => (
                    <Row key={n.id} href={href({ tab: "updates", n: n.id })} title={n.title} sub={t.pleaseAck} badge={t.action} tone="warn" />
                  ))}
                  {rsvpDue.map((e) => (
                    <Row key={e.id} href={href({ tab: "calendar" })} title={e.title} sub={`${t.areYouComing} · ${fmtDay(e.date, lang)}`} badge={t.reply} tone="warn" />
                  ))}
                  {answered.map((x) => (
                    <Row key={x.id} href={href({ tab: "enquiries", t: x.id })} title={x.subject} sub={t.schoolReplied} badge={t.new} tone="ok" />
                  ))}
                </ul>
              </Section>
            )}
            <Section title={t.children}>
              <ul className="space-y-2">
                {v.children.map((c) => (
                  <li key={c.id}>
                    <a href={href({ tab: "fees", child: c.id })} className="flex items-center justify-between rounded-xl bg-white p-4 ring-1 ring-cream-200">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-navy-900">{c.fullName}</span>
                        <span className="block text-sm text-ink-600">{c.grade} · ADM {c.admission}</span>
                      </span>
                      <span className={`shrink-0 text-right text-sm font-semibold ${c.balance > 0 ? "text-navy-900" : "text-paid"}`}>{c.balance > 0 ? k(c.balance) : t.upToDate}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
            <FeeSummary v={v} t={t} k={k} href={href({ tab: "fees" })} />
            {upcoming.length > 0 && (
              <Section title={t.comingUp} more={{ href: href({ tab: "calendar" }), label: t.calendar }}>
                <ul className="space-y-2">{upcoming.slice(0, 3).map((e) => <EventItem key={e.id} e={e} lang={lang} />)}</ul>
              </Section>
            )}
            <Section title={t.latest} more={{ href: href({ tab: "updates" }), label: t.allUpdates }}>
              {notices.length ? (
                <ul className="space-y-2">
                  {notices.slice(0, 3).map((n) => (
                    <Row key={n.id} href={live ? href({ tab: "updates", n: n.id }) : href({ tab: "updates" })} title={n.title} sub={fmtDay(n.publishedAt, lang)} badge={!n.readAt && live ? t.new : undefined} tone={n.priority === "urgent" ? "urgent" : "ok"} />
                  ))}
                </ul>
              ) : (
                <Empty>{t.noUpdates}</Empty>
              )}
            </Section>
          </div>
        )}

        {tab === "updates" && <Updates notices={notices} q={q} t={t} lang={lang} href={href} childName={childName} hidden={hidden} live={live} unread={unread.length} />}

        {tab === "calendar" && (
          <div className="space-y-5">
            <h1 className="font-display text-2xl text-navy-900">{t.calendar}</h1>
            <p className="text-xs text-ink-600">{t.nairobiTime}</p>
            {upcoming.length === 0 && <Empty>{live ? t.noEvents : t.needsSchool}</Empty>}
            <ul className="space-y-3">
              {upcoming.map((e) => (
                <EventItem key={e.id} e={e} lang={lang}>
                  {e.rsvp && (
                    <form action={rsvpAction} className="mt-3 flex flex-wrap gap-2">
                      <Hidden {...hidden} />
                      <input type="hidden" name="eventId" value={e.id} />
                      {(["yes", "no", "maybe"] as const).map((r) => (
                        <button key={r} name="response" value={r} aria-pressed={e.response === r} className={`h-10 rounded-full px-4 text-sm font-semibold ${e.response === r ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>
                          {t[r]}
                        </button>
                      ))}
                    </form>
                  )}
                </EventItem>
              ))}
            </ul>
            {events.some((e) => e.status === "cancelled" && e.date >= today) && (
              <Section title={t.cancelled}>
                <ul className="space-y-2">{events.filter((e) => e.status === "cancelled" && e.date >= today).map((e) => <EventItem key={e.id} e={e} lang={lang} />)}</ul>
              </Section>
            )}
          </div>
        )}

        {tab === "learning" && <Learning v={v} t={t} lang={lang} href={href} child={q.child} live={live} data={learning} />}

        {tab === "fees" && <Fees v={v} t={t} k={k} lang={lang} token={token} href={href} child={q.child} money={money} hidden={hidden} />}

        {tab === "enquiries" && <Enquiries threads={threads} q={q} t={t} lang={lang} href={href} hidden={hidden} live={live} />}
      </main>

      <footer className="mt-10 flex flex-col items-center gap-1 px-5 text-center text-xs text-ink-400">
        <Wordmark size="sm" />
        <span>{t.footer}</span>
        {s.org.isDemo && <span>{t.demo}</span>}
      </footer>

      <nav aria-label={t.menu} className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md border-t border-cream-200 bg-white">
        {([
          ["home", t.home, 0],
          ["updates", t.updates, unread.length],
          ["calendar", t.calendar, rsvpDue.length],
          ...(live ? ([["learning", t.learning, 0]] as const) : []),
          ["fees", t.fees, 0],
          ["enquiries", t.help, answered.length],
        ] as const).map(([key, l, badge]) => (
          <a key={key} href={href({ tab: key })} aria-current={tab === key ? "page" : undefined} className={`relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[0.72rem] font-semibold ${tab === key ? "text-navy-900" : "text-ink-400"}`}>
            <span className={`h-1 w-6 rounded-full ${tab === key ? "bg-gold-500" : "bg-transparent"}`} />
            {l}
            {badge > 0 && <span className="absolute right-[22%] top-1 rounded-full bg-due px-1.5 text-[0.6rem] text-white">{badge}</span>}
          </a>
        ))}
      </nav>
    </div>
  );
}

/* ---------------- Sections ---------------- */

type Str = (typeof T)["en"];
type Href = (q: Record<string, string | undefined>) => string;

function Updates({ notices, q, t, lang, href, childName, hidden, live, unread }: { notices: FamilyNotice[]; q: Q; t: Str; lang: Lang; href: Href; childName: (id: string) => string; hidden: { token: string; lang: Lang }; live: boolean; unread: number }) {
  const open = q.n ? notices.find((n) => n.id === q.n) : null;
  if (open) {
    const body = lang === "sw" && open.bodySw ? open.bodySw : open.bodyEn;
    const kids = open.learnerIds.map(childName).filter(Boolean);
    return (
      <article className="space-y-4">
        <a href={href({ tab: "updates" })} className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t.allUpdates}</a>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
          {open.priority !== "routine" && <p className={`mb-2 inline-block rounded px-2 py-0.5 text-xs font-bold ${open.priority === "urgent" ? "bg-due text-white" : "bg-gold-200 text-navy-900"}`}>{open.priority === "urgent" ? t.urgent : t.important}</p>}
          <h1 className="font-display text-2xl leading-tight text-navy-900">{open.title}</h1>
          <p className="mt-1 text-xs text-ink-600">
            {fmtDay(open.publishedAt, lang)}
            {kids.length ? ` · ${t.about} ${kids.join(", ")}` : ""}
          </p>
          <p className="mt-4 whitespace-pre-line leading-relaxed text-ink-900">{body}</p>
          {lang === "sw" && !open.bodySw && <p className="mt-2 text-xs text-ink-600">{t.englishOnly}</p>}
        </div>
        {open.requiresAck || open.responsePrompt ? (
          open.acknowledgedAt ? (
            <Banner tone="ok">
              {t.acknowledgedOn} {fmtDay(open.acknowledgedAt, lang)}
              {open.response ? ` · “${open.response}”` : ""}
            </Banner>
          ) : open.past ? null : (
            <form action={acknowledgeAction} className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-cream-200">
              <Hidden {...hidden} />
              <input type="hidden" name="noticeId" value={open.id} />
              {open.responsePrompt && (
                <label className="block text-sm font-semibold text-navy-900">
                  {open.responsePrompt}
                  <input name="response" maxLength={500} className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3" />
                </label>
              )}
              <button className="h-12 w-full rounded-full bg-navy-900 font-semibold text-cream-50">{open.responsePrompt ? t.sendAnswer : t.acknowledge}</button>
            </form>
          )
        ) : null}
      </article>
    );
  }
  const current = notices.filter((n) => !n.past);
  const past = notices.filter((n) => n.past);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl text-navy-900">{t.updates}</h1>
      {unread > 0 && <p className="text-sm text-ink-600">{unread} {t.unreadCount}</p>}
      {current.length === 0 && <Empty>{t.noUpdates}</Empty>}
      <ul className="space-y-2">
        {current.map((n) => (
          <Row
            key={n.id}
            href={live ? href({ tab: "updates", n: n.id }) : undefined}
            title={n.title}
            sub={`${fmtDay(n.publishedAt, lang)}${n.learnerIds.length && !live ? "" : ""}`}
            body={!live ? (lang === "sw" && n.bodySw ? n.bodySw : n.bodyEn) : undefined}
            badge={n.requiresAck && !n.acknowledgedAt ? t.action : live && !n.readAt ? t.new : n.acknowledgedAt ? t.done : undefined}
            tone={n.priority === "urgent" ? "urgent" : n.requiresAck && !n.acknowledgedAt ? "warn" : "ok"}
          />
        ))}
      </ul>
      {past.length > 0 && (
        <Section title={t.past}>
          <ul className="space-y-2">
            {past.map((n) => <Row key={n.id} href={href({ tab: "updates", n: n.id })} title={n.title} sub={fmtDay(n.publishedAt, lang)} />)}
          </ul>
        </Section>
      )}
    </div>
  );
}

type View = NonNullable<ReturnType<typeof parentView>>;

function FeeSummary({ v, t, k, href }: { v: View; t: Str; k: (c: number) => string; href: string }) {
  const net = Math.max(0, v.outstanding - v.credit);
  return (
    <a href={href} className="block rounded-2xl bg-navy-900 p-5 text-cream-50">
      <p className="text-sm text-cream-100/80">{t.balance}</p>
      <p className="mt-1 font-display text-4xl">{net > 0 ? k(net) : t.allPaid}</p>
      {v.credit > 0 && <p className="mt-1 text-sm text-cream-100/80">{t.afterCredit} {k(v.credit)}</p>}
      {v.nextDue && (
        <p className="mt-2 text-sm text-gold-300">
          {t.instalment} {v.nextDue.n}: {k(v.nextDue.amount - v.nextDue.paid)} · {formatDate(new Date(v.nextDue.dueDate))}
        </p>
      )}
      <p className="mt-3 text-xs font-semibold underline decoration-gold-400 underline-offset-4">{t.seeStatements}</p>
    </a>
  );
}

function Fees({ v, t, k, lang, token, href, child, money, hidden }: { v: View; t: Str; k: (c: number) => string; lang: Lang; token: string; href: Href; child?: string; money: { claims: FamilyClaim[]; refunds: Awaited<ReturnType<typeof familyRefunds>> } | null; hidden: { token: string; lang: Lang } }) {
  const c = v.children.find((x) => x.id === child) ?? v.children[0];
  const net = Math.max(0, v.outstanding - v.credit);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl text-navy-900">{t.fees}</h1>
      <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
        <dl className="space-y-2 text-sm">
          {v.children.map((x) => (
            <div key={x.id} className="flex justify-between gap-3">
              <dt className="text-ink-600">{x.fullName}</dt>
              <dd className="font-semibold text-navy-900">{x.balance > 0 ? k(x.balance) : t.upToDate}</dd>
            </div>
          ))}
          {v.credit > 0 && (
            <div className="flex justify-between gap-3 text-paid">
              <dt>{t.creditLabel}</dt>
              <dd className="font-semibold">− {k(v.credit)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-cream-200 pt-2 text-base">
            <dt className="font-semibold text-navy-900">{t.balance}</dt>
            <dd className="font-display text-xl text-navy-900">{net > 0 ? k(net) : t.allPaid}</dd>
          </div>
        </dl>
        {money?.refunds.map((r, i) => (
          <p key={i} className="mt-2 flex justify-between gap-3 text-sm text-navy-900">
            <span>{r.status === "paid" ? t.refundPaid : t.refundApproved}{r.paidAt ? ` · ${fmtDay(r.paidAt, lang)}` : ""}</span>
            <b>{k(r.amount)}</b>
          </p>
        ))}
        <p className="mt-3 text-xs leading-relaxed text-ink-600">{t.recordsNote}</p>
      </div>

      <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
        <h2 className="font-semibold text-navy-900">{t.how}</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-900">
          <li>{t.step1}</li>
          <li>
            {t.step2} <b className="font-mono">{v.campus.paybill || "—"}</b>
          </li>
          <li>{t.step3}</li>
        </ol>
        <ul className="mt-3 space-y-1 text-sm">
          {v.children.map((x) => (
            <li key={x.id} className="flex justify-between rounded-lg bg-cream-50 px-3 py-2">
              <span>{x.name}</span>
              <b className="font-mono text-navy-900">{x.admission}</b>
            </li>
          ))}
          <li className="flex justify-between rounded-lg bg-cream-50 px-3 py-2">
            <span>{t.allChildren}</span>
            <b className="font-mono text-navy-900">{v.family.code}</b>
          </li>
        </ul>
        <p className="mt-3 text-xs text-ink-600">{t.receiptNote}</p>
      </div>

      {money && (
        <div id="claims" className="scroll-mt-20 rounded-2xl bg-white p-5 ring-1 ring-cream-200">
          <h2 className="font-semibold text-navy-900">{t.paidNotShowing}</h2>
          <p className="mt-1 text-sm text-ink-600">{t.paidNotShowingHelp}</p>
          {money.claims.length > 0 && (
            <ul className="mt-3 space-y-2 text-sm">
              {money.claims.map((c) => (
                <li key={c.id} className="rounded-lg bg-cream-50 px-3 py-2">
                  <div className="flex justify-between gap-3">
                    <span className="font-mono text-navy-900">{c.ref} · {k(c.amount)}</span>
                    <span className={`text-xs font-semibold ${c.status === "matched" ? "text-paid" : c.status === "closed" ? "text-ink-600" : "text-gold-700"}`}>{c.status === "matched" ? t.claimReceived : c.status === "closed" ? t.claimClosed : t.claimUnderReview}</span>
                  </div>
                  {c.receiptNo && <p className="text-xs text-ink-600">{c.receiptNo}</p>}
                  {c.staffNote && <p className="mt-1 text-xs text-navy-900">{c.staffNote}</p>}
                </li>
              ))}
            </ul>
          )}
          <form action={claimAction} className="mt-3 grid grid-cols-2 gap-2">
            <input type="hidden" name="token" value={hidden.token} />
            <input type="hidden" name="lang" value={hidden.lang} />
            <label className="col-span-2 text-xs font-semibold text-navy-900">{t.txCode}<input name="ref" required minLength={6} maxLength={30} autoCapitalize="characters" autoComplete="off" placeholder="QKA1B2C3D4" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 font-mono text-base uppercase" /></label>
            <label className="text-xs font-semibold text-navy-900">{t.amountPaid}<input name="amount" required inputMode="decimal" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 text-base" /></label>
            <label className="text-xs font-semibold text-navy-900">{t.datePaid}<input name="paidOn" type="date" className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-2 text-base" /></label>
            <label className="col-span-2 text-xs font-semibold text-navy-900">{t.noteOptional}<input name="note" maxLength={500} className="mt-1 block h-11 w-full rounded-lg border border-cream-200 px-3 text-base" /></label>
            <button className="col-span-2 h-11 rounded-full bg-navy-900 text-sm font-semibold text-cream-50">{t.sendToSchool}</button>
          </form>
        </div>
      )}

      {v.plan && (
        <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
          <h2 className="font-semibold text-navy-900">{t.plan}</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {v.plan.instalments.map((i) => (
              <li key={i.n} className="flex justify-between">
                <span>{t.instalment} {i.n} · {formatDate(new Date(i.dueDate))}</span>
                <span className={i.paid >= i.amount ? "text-paid" : "text-navy-900"}>{i.paid >= i.amount ? t.paidShort : k(i.amount - i.paid)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-navy-900">{t.statement}</h2>
          <a href={`/api/pdf/statement/${token}/`} className="text-xs font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">PDF</a>
        </div>
        {v.children.length > 1 && (
          <nav aria-label={t.children} className="mt-3 flex flex-wrap gap-2">
            {v.children.map((x) => (
              <a key={x.id} href={href({ tab: "fees", child: x.id })} aria-current={x.id === c.id ? "true" : undefined} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${x.id === c.id ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>
                {x.name}
              </a>
            ))}
          </nav>
        )}
        <p className="mt-3 text-sm font-semibold text-navy-900">{c.fullName} · {c.grade}</p>
        {c.statement.sections.slice(-2).map((sec) => (
          <table key={sec.termKey} className="mt-2 w-full text-sm tabular">
            <caption className="py-1 text-left text-xs font-semibold text-ink-600">{t.term} {sec.termKey.split("-").reverse().join(" · ")}</caption>
            <tbody className="divide-y divide-cream-200">
              {sec.broughtForward !== 0 && (
                <tr>
                  <td className="py-2 text-ink-600">{t.fromBefore}</td>
                  <td className="py-2 text-right">{k(sec.broughtForward)}</td>
                </tr>
              )}
              {sec.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-2 text-navy-900">
                    {l.description}
                    <span className="block text-[0.7rem] text-ink-600">{lineKind(l.kind, t)}{l.ref ? ` · ${l.ref}` : ""}</span>
                  </td>
                  <td className={`py-2 text-right ${l.amount < 0 ? "text-paid" : ""}`}>
                    {l.amount < 0 ? "− " : ""}
                    {formatKes(Math.abs(Math.round(l.amount / 100) * 100))}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="py-2 font-semibold text-navy-900">{t.closing}</td>
                <td className="py-2 text-right font-semibold text-navy-900">{sec.closing < 0 ? `− ${k(-sec.closing)}` : k(sec.closing)}</td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-5 ring-1 ring-cream-200">
        <h2 className="font-semibold text-navy-900">{t.receipts}</h2>
        {v.receipts.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">{t.noReceipts}</p>
        ) : (
          <ul className="mt-2 divide-y divide-cream-200 text-sm">
            {v.receipts.slice(0, 12).map((r) => (
              <li key={r.number} className="flex items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="block font-semibold text-navy-900">{k(r.amount)}</span>
                  <span className="text-xs text-ink-600">{r.number} · {fmtDay(r.at, lang)}{r.split.length > 1 ? ` · ${r.split.map((x) => x.name).join(", ")}` : ""}</span>
                </span>
                <span className="flex shrink-0 gap-3">
                  <a href={`/api/pdf/receipt/${r.verifyCode}/`} className="text-xs font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">PDF</a>
                  <a href={`/r/${r.verifyCode}/`} className="text-xs font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t.verify}</a>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-600">{t.missingPayment}</p>
      </div>
    </div>
  );
}

function Enquiries({ threads, q, t, lang, href, hidden, live }: { threads: Thread[]; q: Q; t: Str; lang: Lang; href: Href; hidden: { token: string; lang: Lang }; live: boolean }) {
  if (!live) return <Empty>{t.needsSchool}</Empty>;
  const open = q.t ? threads.find((x) => x.id === q.t) : null;
  const field = "mt-1 block w-full rounded-lg border border-cream-200 bg-white px-3 py-2.5";
  if (open)
    return (
      <div className="space-y-4">
        <a href={href({ tab: "enquiries" })} className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t.yourQuestions}</a>
        <h1 className="font-display text-2xl text-navy-900">{open.subject}</h1>
        <p className="text-xs text-ink-600">{ENQUIRY_TAGS[open.tag]?.[lang]} · {ENQUIRY_STATUS[open.status]?.[lang]}</p>
        <ol className="space-y-3">
          {open.messages.map((m) => (
            <li key={m.id} className={`max-w-[88%] rounded-2xl p-3.5 text-sm ${m.direction === "in" ? "ml-auto bg-navy-900 text-cream-50" : "bg-white text-ink-900 ring-1 ring-cream-200"}`}>
              <p className="whitespace-pre-line">{m.body}</p>
              <p className={`mt-1 text-[0.7rem] ${m.direction === "in" ? "text-cream-100/70" : "text-ink-600"}`}>{m.direction === "in" ? t.you : (m.author ?? t.school)} · {fmtDay(m.at, lang)} {formatTime(new Date(m.at))}</p>
            </li>
          ))}
        </ol>
        <form action={replyAction} className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-cream-200">
          <Hidden {...hidden} />
          <input type="hidden" name="threadId" value={open.id} />
          <label className="block text-sm font-semibold text-navy-900">
            {t.addMessage}
            <textarea name="body" required rows={3} className={field} />
          </label>
          <button className="h-11 w-full rounded-full bg-navy-900 font-semibold text-cream-50">{t.send}</button>
        </form>
      </div>
    );
  if (q.new)
    return (
      <form action={newEnquiryAction} className="space-y-4">
        <a href={href({ tab: "enquiries" })} className="text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{t.yourQuestions}</a>
        <h1 className="font-display text-2xl text-navy-900">{t.askSchool}</h1>
        <Hidden {...hidden} />
        <label className="block text-sm font-semibold text-navy-900">
          {t.topic}
          <select name="tag" className={field} defaultValue="general">
            {Object.entries(ENQUIRY_TAGS).map(([key, x]) => (
              <option key={key} value={key}>{x[lang]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-navy-900">
          {t.subject}
          <input name="subject" required maxLength={140} className={field} />
        </label>
        <label className="block text-sm font-semibold text-navy-900">
          {t.message}
          <textarea name="body" required rows={5} className={field} />
        </label>
        <label className="block text-sm font-semibold text-navy-900">
          {t.yourName}
          <input name="author" maxLength={80} className={field} />
        </label>
        <p className="text-xs text-ink-600">{t.privateNote}</p>
        <button className="h-12 w-full rounded-full bg-navy-900 font-semibold text-cream-50">{t.send}</button>
      </form>
    );
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl text-navy-900">{t.help}</h1>
      <a href={href({ tab: "enquiries", new: "1" })} className="flex h-12 items-center justify-center rounded-full bg-navy-900 font-semibold text-cream-50">{t.askSchool}</a>
      <Section title={t.yourQuestions}>
        {threads.length === 0 ? (
          <Empty>{t.noQuestions}</Empty>
        ) : (
          <ul className="space-y-2">
            {threads.map((x) => (
              <Row key={x.id} href={href({ tab: "enquiries", t: x.id })} title={x.subject} sub={`${ENQUIRY_TAGS[x.tag]?.[lang] ?? ""} · ${fmtDay(x.lastMessageAt, lang)}`} badge={ENQUIRY_STATUS[x.status]?.[lang]} tone={x.status === "answered" ? "ok" : x.status === "open" ? "warn" : undefined} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/* ---------------- Small pieces ---------------- */

function Section({ title, children, more }: { title: string; children: React.ReactNode; more?: { href: string; label: string } }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-semibold text-navy-900">{title}</h2>
        {more && <a href={more.href} className="text-xs font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{more.label}</a>}
      </div>
      {children}
    </section>
  );
}

function Row({ href, title, sub, body, badge, tone }: { href?: string; title: string; sub?: string; body?: string; badge?: string; tone?: "ok" | "warn" | "urgent" }) {
  const badgeCls = tone === "urgent" ? "bg-due text-white" : tone === "warn" ? "bg-gold-200 text-navy-900" : "bg-paid/10 text-paid";
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-navy-900">{title}</span>
        {sub && <span className="block text-xs text-ink-600">{sub}</span>}
        {body && <span className="mt-1 block text-sm text-ink-600">{body}</span>}
      </span>
      {badge && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.7rem] font-bold ${badgeCls}`}>{badge}</span>}
    </>
  );
  const cls = `flex items-start gap-3 rounded-xl bg-white p-4 ring-1 ${tone === "urgent" ? "ring-due/40" : "ring-cream-200"}`;
  return <li>{href ? <a href={href} className={cls}>{inner}</a> : <div className={cls}>{inner}</div>}</li>;
}

function EventItem({ e, lang, children }: { e: FamilyEvent; lang: Lang; children?: React.ReactNode }) {
  const when = e.allDay || !e.startsAt ? "" : ` · ${formatTime(new Date(e.startsAt))}${e.endsAt ? `–${formatTime(new Date(e.endsAt))}` : ""}`;
  return (
    <li className="flex gap-3 rounded-xl bg-white p-4 ring-1 ring-cream-200">
      <div className="w-12 shrink-0 rounded-lg bg-cream-100 py-1 text-center">
        <p className="text-[0.65rem] font-semibold uppercase text-ink-600">{new Date(`${e.date}T12:00:00+03:00`).toLocaleDateString(lang === "sw" ? "sw-KE" : "en-GB", { month: "short", timeZone: "Africa/Nairobi" })}</p>
        <p className="font-display text-lg text-navy-900">{Number(e.date.slice(8, 10))}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${e.status === "cancelled" ? "text-ink-400 line-through" : "text-navy-900"}`}>{e.title}</p>
        <p className="text-xs text-ink-600">
          {EVENT_KINDS[e.kind]?.[lang] ?? e.kind}
          {when}
          {e.location ? ` · ${e.location}` : ""}
        </p>
        {e.description && <p className="mt-1 text-sm text-ink-600">{e.description}</p>}
        {children}
      </div>
    </li>
  );
}

function Banner({ tone, children }: { tone: "ok" | "err"; children: React.ReactNode }) {
  return <p role={tone === "err" ? "alert" : "status"} className={`mb-4 rounded-xl p-3 text-sm ${tone === "ok" ? "bg-paid/10 text-navy-900" : "bg-due/10 text-due"}`}>{children}</p>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-white p-4 text-sm text-ink-600 ring-1 ring-cream-200">{children}</p>;
}
function Hidden({ token, lang }: { token: string; lang: Lang }) {
  return (
    <>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lang" value={lang} />
    </>
  );
}

function fmtDay(at: string, lang: Lang) {
  const d = at.length === 10 ? new Date(`${at}T12:00:00+03:00`) : new Date(at);
  return d.toLocaleDateString(lang === "sw" ? "sw-KE" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

function lineKind(kind: string, t: Str) {
  return kind === "allocation" || kind === "credit_applied" ? t.kindPayment : kind === "discount" || kind === "sponsor" || kind === "waiver" ? t.kindDiscount : kind === "reversal" ? t.kindReversal : t.kindCharge;
}

/** Offline demo (no database): the demo school's fictional notices, read-only. */
function demoNotices(ns: { id: string; title: string; bodyEn: string; bodySw: string; sentAt: string }[]): FamilyNotice[] {
  return ns.map((n) => ({ id: n.id, title: n.title, bodyEn: n.bodyEn, bodySw: n.bodySw, priority: "routine", category: "general", publishedAt: n.sentAt, expiresAt: null, requiresAck: false, responsePrompt: null, learnerIds: [], readAt: null, acknowledgedAt: null, response: null, past: false }));
}

function Learning({ v, t, lang, href, child, live, data }: { v: View; t: Str; lang: Lang; href: Href; child?: string; live: boolean; data: { results: PublishedResult[]; attendance: Awaited<ReturnType<typeof attendanceSummary>> | null; documents: FamilyDocument[] } | null }) {
  if (!live || !data) return <Empty>{t.needsSchool}</Empty>;
  const c = v.children.find((x) => x.id === child) ?? v.children[0];
  const results = data.results.filter((r) => r.learnerId === c.id);
  const att = data.attendance?.get(c.id);
  const docs = data.documents.filter((d) => d.learnerId === c.id);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl text-navy-900">{t.learning}</h1>
      {v.children.length > 1 && (
        <nav aria-label={t.children} className="flex flex-wrap gap-2">
          {v.children.map((x) => (
            <a key={x.id} href={href({ tab: "learning", child: x.id })} aria-current={x.id === c.id ? "true" : undefined} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${x.id === c.id ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}>
              {x.name}
            </a>
          ))}
        </nav>
      )}
      <p className="text-sm font-semibold text-navy-900">{c.fullName} · {c.grade} · ADM {c.admission}</p>

      {data.attendance && (
        <Section title={t.attendance}>
          {!att || att.present + att.absent + att.late + att.excused === 0 ? (
            <Empty>{t.noAttendance}</Empty>
          ) : (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-cream-200">
              <dl className="grid grid-cols-4 gap-2 text-center">
                {(["present", "absent", "late", "excused"] as const).map((k) => (
                  <div key={k} className="rounded-lg bg-cream-50 py-2">
                    <dd className="font-display text-xl text-navy-900">{att[k]}</dd>
                    <dt className="text-[0.7rem] text-ink-600">{t[k]}</dt>
                  </div>
                ))}
              </dl>
              {att.days.length > 0 && (
                <>
                  <p className="mt-3 text-xs font-semibold text-ink-600">{t.daysAway}</p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {att.days.slice(0, 10).map((d) => (
                      <li key={d.date} className="flex justify-between gap-2">
                        <span>{fmtDay(d.date, lang)}{d.note ? ` · ${d.note}` : ""}</span>
                        <span className="text-ink-600">{t[d.status]}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </Section>
      )}

      {docs.length > 0 && (
        <Section title={t.schoolRecords}>
          <div className="space-y-3">
            {docs.map((d) => (
              <article key={d.id} className="rounded-2xl bg-white p-4 ring-1 ring-cream-200">
                <h3 className="font-semibold text-navy-900">{d.title}</h3>
                <p className="text-xs text-ink-600">{fmtDay(d.publishedAt, lang)}</p>
                <dl className="mt-2 divide-y divide-cream-200 text-sm">
                  {d.fields.map((f, i) => (
                    <div key={i} className="flex justify-between gap-3 py-1.5">
                      <dt className="text-navy-900">{f.label}</dt>
                      <dd className="text-right font-semibold tabular-nums text-navy-900">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
            <p className="text-xs text-ink-600">{t.learningRecordsNote}</p>
          </div>
        </Section>
      )}

      {(results.length > 0 || docs.length === 0) && (
        <Section title={t.results}>
          {results.length === 0 ? (
            <Empty>{t.noResults}</Empty>
          ) : (
            <div className="space-y-3">
              {results.map((r) => {
                const comment = r.subjects.find((x) => x.comment)?.comment;
                return (
                  <article key={r.assessmentId} className="rounded-2xl bg-white p-4 ring-1 ring-cream-200">
                    <h3 className="font-semibold text-navy-900">{r.name}</h3>
                    <p className="text-xs text-ink-600">{fmtDay(r.publishedAt, lang)} · {t.outOf} {r.maxMarks}</p>
                    <table className="mt-2 w-full text-sm">
                      <tbody className="divide-y divide-cream-200">
                        {r.subjects.map((x) => (
                          <tr key={x.subjectId}>
                            <td className="py-1.5 text-navy-900">{x.name}</td>
                            <td className="py-1.5 text-right tabular-nums">{x.absent ? t.absentMark : x.marks ?? "–"}</td>
                            <td className="w-16 py-1.5 text-right">{x.band && <span title={x.band.description ?? undefined} className="rounded bg-cream-100 px-1.5 py-0.5 text-xs font-semibold text-navy-900">{x.band.label}</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {comment && <p className="mt-2 rounded-lg bg-cream-50 p-2 text-sm"><span className="text-xs font-semibold text-ink-600">{t.teacherComment}: </span>{comment}</p>}
                  </article>
                );
              })}
              <p className="text-xs text-ink-600">{t.resultsNote}</p>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
