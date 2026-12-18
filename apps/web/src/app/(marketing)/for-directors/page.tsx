import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { CtaBand, DashboardMock, FeatureRow, PageHero, Photo, SectionHeading } from "@/components/shared";
import { Button, Container, Money } from "@/components/ui";

export const metadata: Metadata = {
  title: "For directors and head teachers",
  description: "Know what every family has been told, approve results and notices before they go out, and see fee collection by grade in real time, across one campus or several.",
};

const pains = [
  ["Parents say they never got the notice.", "Every notice records who opened it and who confirmed. Resend to the families who haven’t, not to everyone."],
  ["I only find out about a wrong result when a parent complains.", "Results reach parents only after the head approves them. Corrections need a reason and the old mark stays on record."],
  ["I can’t see collections without asking the bursar.", "A live dashboard: collected today and this term, by grade and stream, with what needs your attention."],
  ["The office phone rings all morning.", "Parents find dates, notices, results and balances on their own page, and send questions to one queue staff can answer."],
  ["I worry about errors and leakage.", "Fees go straight to the school account. Waivers, refunds and moved payments need a second person, and every change is logged."],
  ["Several campuses, no single view.", "Each campus keeps its own classes and Paybill. You switch between them from one sign-in."],
];

function Projection() {
  const base = [8, 14, 22, 27, 31, 36, 40, 44, 47, 50, 53, 55];
  const w = 520;
  const h = 200;
  const pts = base.map((v, i) => [(i / (base.length - 1)) * w, h - (v / 60) * h] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const upper = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(y - 6 - i * 1.6).toFixed(1)}`).join(" ");
  const lower = [...pts].reverse().map(([x, y], i) => `L${x.toFixed(1)} ${(y + 6 + (base.length - 1 - i) * 1.6).toFixed(1)}`).join(" ");
  return (
    <div className="rounded-2xl bg-cream-50 p-6 ring-1 ring-navy-900/5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-gold-700">Cash projected · next 30 days</p>
          <p className="mt-1 font-display text-4xl text-navy-900">
            <Money amount={2_740_000} />
          </p>
        </div>
        <div className="flex gap-1 rounded-full bg-cream-100 p-1 text-sm font-semibold">
          {["30", "60", "90"].map((d, i) => (
            <span key={d} className={`rounded-full px-3 py-1 ${i === 0 ? "bg-navy-900 text-cream-50" : "text-navy-900"}`}>
              {d} days
            </span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 -20 ${w} ${h + 40}`} className="mt-6 w-full" role="img" aria-label="Projected cash rising over the next 30 days, with a confidence band">
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1="0" x2={w} y1={(h / 3) * i} y2={(h / 3) * i} stroke="var(--color-cream-200)" />
        ))}
        <path d={`${upper} ${lower} Z`} fill="var(--color-gold-200)" opacity="0.7" />
        <path d={line} fill="none" stroke="var(--color-navy-900)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="6" fill="var(--color-gold-500)" stroke="white" strokeWidth="2" />
      </svg>
      <p className="mt-4 rounded-xl bg-cream-100 p-3 text-sm text-ink-600">
        <b className="text-navy-900">Note:</b> 14 plan instalments and 22 Ratiba payments are due before salaries on the 28th.
      </p>
      <p className="mt-3 text-xs text-ink-400">Illustrative example with fictional data. Projections need at least one term of history.</p>
    </div>
  );
}

function ClearanceBoard() {
  const cols = [
    { t: "Cleared", cls: "bg-paid/10 text-paid", names: ["Amani O.", "Wanjiru K.", "Priya S.", "Liam M.", "Neema A."] },
    { t: "On plan", cls: "bg-partial/10 text-partial", names: ["Baraka O.", "Chen L."] },
    { t: "Not cleared", cls: "bg-due/10 text-due", names: ["Kioko M."] },
    { t: "Overridden", cls: "bg-navy-100 text-navy-700", names: ["Fatma H."] },
  ];
  return (
    <div className="rounded-2xl bg-navy-900 p-6 text-cream-50 shadow-lift sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-cream-100/70">Grade 6 East · Science trip</p>
          <p className="font-display text-2xl">Clearance board</p>
        </div>
        <span className="rounded-full bg-cream-50/10 px-3 py-1 text-xs font-semibold">No amounts shown</span>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cols.map((c) => (
          <div key={c.t} className="rounded-2xl bg-navy-800 p-3">
            <p className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${c.cls}`}>{c.t}</p>
            <ul className="mt-3 space-y-1.5">
              {c.names.map((n) => (
                <li key={n} className="rounded-lg bg-cream-50/10 px-2 py-1.5 text-xs">
                  {n}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-5 text-xs text-cream-100/50">Fictional learners. This is exactly what teachers see: status only.</p>
    </div>
  );
}

export default function ForDirectorsPage() {
  return (
    <>
      <PageHero
        eyebrow="For directors and head teachers"
        title={
          <>
            Know what every family has been told, and what’s waiting for you.
          </>
        }
        intro="Approve notices, results and documents before they reach parents. See who has read what, which questions are open and how fee collection stands, on one screen."
        actions={
          <>
            <Button href="/book-demo/" arrow>
              Book a demo
            </Button>
            <Button href="/pricing/" variant="outline">
              How pricing works
            </Button>
          </>
        }
        photo={{ name: "director", alt: "A school director walking along a corridor with pupils", position: "object-[35%_50%]" }}
      />

      <section className="bg-cream-100 py-24 sm:py-32">
        <Container>
          <SectionHeading eyebrow="What directors tell us" title="Problems we hear on almost every demo call" />
          <div className="mt-14 grid gap-4 md:grid-cols-2">
            {pains.map(([p, s], i) => (
              <Reveal key={p} delay={(i % 2) * 80} className="grid gap-4 rounded-2xl bg-cream-50 p-6 ring-1 ring-navy-900/5 sm:grid-cols-[1fr_auto_1.2fr] sm:items-center sm:p-7">
                <p className="font-display text-xl leading-snug text-navy-900">“{p}”</p>
                <Icon.Arrow className="size-5 text-gold-500 max-sm:rotate-90" />
                <p className="text-ink-600">{s}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-24 sm:py-32">
        <Container className="space-y-28">
          <FeatureRow
            eyebrow="Live dashboard"
            title="One page for the whole term"
            body="The term collection ring, a heatmap of every grade and stream, today’s payments as they arrive and a short list of what needs your attention."
            points={["Collected today and this term", "Share of payments matched automatically", "Review queue, unbanked cash and parent messages in one place"]}
            visual={<DashboardMock />}
          />
          <FeatureRow
            reverse
            id="academics"
            eyebrow="Approvals"
            title="Nothing reaches parents without your say"
            body="Teachers draft class notices, enter marks and upload results sheets. They wait in your approvals list until a head or director publishes them, and the person who submits can never approve their own work."
            points={["Notices, results, documents and money changes in one list", "See who has read and confirmed each notice", "Withdraw anything published, with a reason, and families stop seeing it at once"]}
            visual={<Photo name="classroom" alt="A teacher helping pupils with their exercise books" className="aspect-[4/3] w-full rounded-2xl" sizes="(min-width:1024px) 560px, 92vw" />}
          />
          <FeatureRow
            eyebrow="Cash projection"
            title="Will there be enough for salaries on the 28th?"
            body="Shulife projects what will arrive in the next 30, 60 and 90 days from plan instalments, Ratiba standing orders and how your own families paid in past terms, with notes in plain English."
            visual={<Projection />}
          />
          <FeatureRow
            id="clearance"
            reverse
            eyebrow="Exams and trips"
            title="Parents hear about arrears before their child does"
            body="A week before exams or trips, families who haven’t cleared get a private, polite message with options to pay or agree a plan. The day before, teachers get a list showing status only."
            points={["Clear if paid above your threshold, or on a plan with no missed instalment", "Overrides by the head or bursar, with a reason", "Nothing ever shown to learners or other parents"]}
            visual={<ClearanceBoard />}
          />
        </Container>
      </section>

      <section className="bg-navy-950 py-24 text-cream-50 sm:py-32">
        <Container className="grid gap-14 lg:grid-cols-2 lg:gap-20">
          <SectionHeading tone="dark" eyebrow="Control" title="Your school, your records, your money" intro="Shulife never holds fees: every payment goes straight to the school’s own account. Every change to a result, a notice or a balance leaves a trail you can read." />
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["Multi-campus groups", "One login, every campus, a group dashboard.", Icon.Gate],
              ["Daily cash-up alerts", "Variances between receipts and banking flagged to you.", Icon.Bell],
              ["Two people for money changes", "Waivers, credits, refunds and moved payments need a second approver.", Icon.Check],
              ["Activity log", "Every payment, approval, published result and settings change, visible to you.", Icon.Lock],
            ].map(([t, d, I]) => {
              const C = I as typeof Icon.Bell;
              return (
                <Reveal key={t as string} className="rounded-2xl bg-navy-900 p-7 ring-1 ring-cream-50/5">
                  <C className="size-7 text-gold-300" />
                  <h3 className="mt-5 text-lg font-bold">{t as string}</h3>
                  <p className="mt-2 text-cream-100/70">{d as string}</p>
                </Reveal>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="py-24 sm:py-28">
        <Container className="grid items-center gap-10 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl">
            <Photo name="football" alt="A school football team with their coach" className="aspect-[4/3] w-full" sizes="(min-width:1024px) 560px, 92vw" />
          </div>
          <Reveal>
            <h2 className="font-display text-4xl leading-tight text-navy-900">Pricing</h2>
            <p className="mt-4 text-lg text-ink-600">Per enrolled learner, per term, with communication, academics, documents and fees all included. Nothing to pay until your first payment has been matched automatically.</p>
            <div className="mt-8">
              <Button href="/pricing/" variant="navy" arrow>
                See pricing
              </Button>
            </div>
          </Reveal>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
