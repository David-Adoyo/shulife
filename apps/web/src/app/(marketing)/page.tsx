import { Hero } from "@/components/hero";
import { SiblingDemo } from "@/components/sibling-demo";
import { ConnectTabs } from "@/components/connect-tabs";
import { Calculator } from "@/components/calculator";
import { Container, DotLink, Intro, Panel } from "@/components/ui";
import { CornerDot, CtaBand, DashboardMock, FaqJsonLd, FaqList, FeatureGrid, Photo } from "@/components/shared";
import { faqSchools, pillars, securityPromises } from "@/components/content";
import { NoApp } from "@/components/blocks";

export default function Home() {
  return (
    <>
      <Hero />
      <TermStory />
      <EachPayment />
      <Matching />
      <ForTeams />
      <Parents />
      <Plans />
      <Directors />
      <Pillars />
      <Security />
      <Pricing />
      <NoApp />
      <Faq />
      <CtaBand />
    </>
  );
}

const section = "scroll-mt-24 pt-24 sm:pt-32";
const label = "font-mono text-[0.72rem] uppercase tracking-[0.06em]";

/* ---------- The first fortnight of term ---------- */
function TermStory() {
  const people = [
    {
      who: "Bursar",
      now: "Spends the first two weeks of term reading M-Pesa statements line by line and writing admission numbers into Excel.",
      then: "Opens a review queue of the dozen or so payments Shulife couldn’t place and clears them before lunch.",
    },
    {
      who: "Front office",
      now: "Fields “whose fees is this?” when a grandmother pays from her own phone with “FEES” as the account.",
      then: "Shulife remembers that number belongs to the family, so next time the payment goes straight through.",
    },
    {
      who: "Parent",
      now: "Is told “we haven’t seen your payment” and has to dig out the M-Pesa message to prove it.",
      then: "Gets a numbered receipt within seconds and can ask for a statement on WhatsApp at any time.",
    },
  ];
  return (
    <section className={section}>
      <Container>
        <Intro title="The first fortnight of term is mostly paperwork" link={{ href: "/how-it-works/", label: "See how it works" }}>
          Parents pay into your Paybill the way they always have. The work comes afterwards: working out whose payment is whose, splitting it between children and writing receipts.
        </Intro>
        <div className="mt-16 divide-y divide-navy-900/10 border-y border-navy-900/10">
          {people.map((p) => (
            <div key={p.who} className="grid gap-4 py-8 md:grid-cols-[10rem_1fr_1fr] md:gap-10">
              <p className="font-display text-2xl text-navy-900">{p.who}</p>
              <div>
                <p className={`${label} text-ink-400`}>Today</p>
                <p className="mt-2 text-lg leading-relaxed text-ink-600">{p.now}</p>
              </div>
              <div>
                <p className={`${label} text-gold-700`}>With Shulife</p>
                <p className="mt-2 text-lg leading-relaxed text-navy-900">{p.then}</p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

/* ---------- What happens to each payment: stacked circles ---------- */
function EachPayment() {
  const steps = [
    { t: "Reads the reference", d: "“2041”, “adm 2041 gr8”, a child’s name or just “FEES”.", tone: "bg-gold-200" },
    { t: "Finds the family", d: "Admission number, family code, guardian’s phone or a number that has paid before.", tone: "bg-cream-100" },
    { t: "Splits between siblings", d: "Using the rule your school chose: oldest first, equal shares or by balance.", tone: "bg-cream-100" },
    { t: "Sends the receipt", d: "A numbered receipt by SMS or WhatsApp, usually within seconds.", tone: "bg-gold-200" },
  ];
  return (
    <section id="how-it-works" className={section}>
      <div className="relative mx-auto w-full max-w-[1520px] px-3 sm:px-6">
        <div aria-hidden className="absolute inset-x-3 top-0 h-[min(46rem,58%)] rounded-[22px] bg-cream-200 sm:inset-x-6 sm:rounded-[30px]" />
        <div className="relative grid gap-12 px-5 pt-14 sm:px-10 sm:pt-20 lg:grid-cols-2 lg:px-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className={`mb-4 ${label} text-gold-700`}>What happens to each payment</p>
            <h2 className="font-display text-[2.2rem] leading-[1.08] text-navy-900 sm:text-5xl">Setting up takes an afternoon. After that, payments look after themselves.</h2>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-600">You keep your school system, your Paybill and your bank. Send us your learner list in Excel and last term’s fee structure, and we’ll do the import with you.</p>
            <DotLink href="/how-it-works/" className="mt-7">Full walkthrough</DotLink>
          </div>
          <ol className="flex flex-col items-center">
            {steps.map((s, i) => (
              <li
                key={s.t}
                className={`flex aspect-square w-full max-w-[min(560px,86vw)] flex-col items-center justify-center rounded-full px-[13%] text-center ${s.tone} ${i ? "mt-2" : ""}`}
              >
                <span className={`${label} text-gold-700`}>Step {i + 1}</span>
                <h3 className="mt-3 font-display text-[1.6rem] leading-tight text-navy-900 sm:text-4xl">{s.t}</h3>
                <p className="mt-3 max-w-xs text-[0.95rem] text-ink-600 sm:mt-4 sm:text-lg">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="mx-auto mt-20 w-full max-w-[1000px] px-5 sm:mt-28 sm:px-8">
        <a href="/for-bursars/#matching" className="group flex min-h-20 items-center justify-center gap-4 rounded-[14px] bg-gold-200 px-6 py-4 text-center text-navy-950 transition hover:bg-gold-300">
          <span aria-hidden className="size-3 shrink-0 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
          <span className="font-display text-xl sm:text-2xl">What happens when Shulife isn’t sure</span>
        </a>
      </div>
    </section>
  );
}

/* ---------- Matching: reference chips + sibling demo ---------- */
const refs = [
  ["2041", "Otieno family", "OT"],
  ["ADM 2041 GR8", "Amani Otieno", "AO"],
  ["FEES", "Remembered phone · Wanjiru", "WA"],
  ["OTIENO GRADE 8", "Otieno family", "OT"],
  ["F-0417", "Family code · Kamau", "KA"],
  ["adm-1188", "Zawadi Mwangi", "ZM"],
  ["BARAKA G3 LUNCH", "Baraka Achieng", "BA"],
  ["school fees term 1", "Guardian’s phone · Njeri", "NJ"],
  ["1203 1204", "Two siblings · Kiprono", "KI"],
] as const;

function Chip({ text, who, initials }: { text: string; who: string; initials: string }) {
  return (
    <div className="flex h-[72px] w-[290px] shrink-0 items-center justify-between gap-4 rounded-full bg-cream-50 pl-7 pr-2 sm:h-20 sm:w-[350px]">
      <div className="min-w-0">
        <p className="truncate font-mono text-[0.85rem] uppercase text-navy-900">{text}</p>
        <p className="mt-0.5 truncate font-mono text-[0.66rem] uppercase tracking-[0.04em] text-ink-400">Matched · {who}</p>
      </div>
      <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gold-200 text-sm font-semibold text-navy-900 sm:size-16">
        {initials}
      </span>
    </div>
  );
}

function Matching() {
  const rows = [refs.slice(0, 4), refs.slice(3, 7), refs.slice(5, 9)];
  return (
    <section id="collect" className={section}>
      <Panel className="bg-cream-100 pb-16 sm:pb-20">
        <div className="px-5 pt-14 sm:px-10 sm:pt-20 lg:px-16">
          <Intro eyebrow="Matching" title="Parents rarely type the account number right" link={{ href: "/for-bursars/#matching", label: "How matching works" }}>
            Shulife checks each payment against everything it knows about your families. When it’s sure, the payment is applied and receipted. When it isn’t, it goes to the bursar with its best three guesses.
          </Intro>
        </div>
        <ul className="sr-only">
          {refs.map(([t, w]) => (
            <li key={t}>
              “{t}” is matched to {w}
            </li>
          ))}
        </ul>
        <div aria-hidden className="mt-14 space-y-4">
          {rows.map((r, i) => (
            <div key={i} className="overflow-hidden">
              <div className={`flex w-max gap-4 motion-safe:animate-marquee ${i === 1 ? "pl-32 [animation-direction:reverse]" : ""}`} style={{ animationDuration: `${70 + i * 15}s` }}>
                {[...r, ...r, ...r, ...r].map(([t, w, ini], j) => (
                  <Chip key={j} text={t} who={w} initials={ini} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Container className="mt-24 sm:mt-32">
        <div id="siblings" className="scroll-mt-24">
          <Intro eyebrow="Siblings" title="When one payment covers three children">
            Each school decides how a family payment is shared. Pick a rule below and tap the payment to see where the money goes.
          </Intro>
          <div className="mt-12">
            <SiblingDemo />
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ---------- Photo card: who it's for ---------- */
function ForTeams() {
  return (
    <section className={section}>
      <Panel className="min-h-[640px] bg-navy-950 sm:min-h-[720px]">
        <Photo name="art" alt="Pupils painting in an art lesson" sizes="(min-width: 1520px) 1472px, 100vw" className="absolute inset-0 size-full" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/45 to-navy-950/10" />
        <div className="relative flex min-h-[inherit] flex-col justify-end px-6 pb-8 pt-40 sm:px-12 sm:pb-10 lg:px-24">
          <div className="max-w-xl">
            <h2 className="font-display text-[2.2rem] leading-[1.08] text-gold-200 sm:text-5xl">Built for the people who run the fees office</h2>
            <p className="mt-5 text-lg leading-relaxed text-gold-200/90">Directors see where the term stands without asking. Bursars stop matching statements by hand. Parents get receipts and balances without calling the office.</p>
            <a href="/features/" className="group mt-7 inline-flex h-11 items-center gap-3 rounded-full bg-cream-50 px-5 text-[0.95rem] font-medium text-navy-900">
              <span aria-hidden className="size-2.5 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
              All features
            </a>
          </div>
          <div className="mt-14 grid gap-3 sm:grid-cols-3 lg:mt-20">
            {[
              ["For directors", "/for-directors/"],
              ["For bursars", "/for-bursars/"],
              ["For parents", "/for-parents/"],
            ].map(([l, h]) => (
              <a key={h} href={h} className="group flex min-h-16 items-center justify-center gap-4 rounded-[14px] bg-gold-200/60 px-6 text-navy-950 backdrop-blur-sm transition hover:bg-gold-200 sm:min-h-20">
                <span aria-hidden className="size-2.5 rounded-full bg-navy-950 transition-transform group-hover:scale-150" />
                <span className="font-display text-xl sm:text-2xl">{l}</span>
              </a>
            ))}
          </div>
        </div>
      </Panel>
    </section>
  );
}

/* ---------- Parents ---------- */
function Parents() {
  return (
    <section id="connect" className={section}>
      <Panel className="bg-navy-900 pb-16 text-cream-50 sm:pb-20">
        <div className="px-5 pt-14 sm:px-10 sm:pt-20 lg:px-16">
          <Intro tone="dark" eyebrow="Parents" title={<span className="text-gold-200">What parents get on their phone</span>} link={{ href: "/for-parents/", label: "Help for parents" }}>
            Receipts, balances and school notices by SMS or WhatsApp, in English or Kiswahili. Fewer phone calls to the office, and fewer arguments about what was paid.
          </Intro>
          <div className="mt-14">
            <ConnectTabs />
          </div>
        </div>
      </Panel>
    </section>
  );
}

/* ---------- Paying over the term: notched cards ---------- */
function Plans() {
  const cards = [
    { k: "Payment plans", tag: "Instalments", t: "Instalments agreed with the school", d: "The parent confirms the plan with a one-time code and gets a reminder two days before each instalment." },
    { k: "M-PESA Ratiba", tag: "Standing orders", t: "Standing orders, if the parent wants them", d: "Instalments go through automatically on the agreed dates, so nobody has to remember." },
    { k: "Family code", tag: "Siblings", t: "One payment for all the children", d: "Parents pay once with the family code and Shulife shares it between siblings." },
    { k: "Before exams and trips", tag: "Clearance", t: "Parents hear first, privately", d: "A week before, families who haven’t cleared get a polite message with the options. Children aren’t sent home to find out." },
    { k: "Cash, cheque and bank", tag: "Every channel", t: "Not everyone pays by M-Pesa", d: "Receipt cash and cheques at the window, import bank statements and close the day with a cash-up report." },
  ];
  return (
    <section id="plans" className={section}>
      <Container>
        <Intro eyebrow="Paying over the term" title="For families who can’t pay it all on day one" link={{ href: "/for-parents/#plans", label: "Payment plans for parents" }}>
          Late fees are off unless your school turns them on. Reminders go to the parent, never to the child.
        </Intro>
      </Container>
      <div className="mx-auto mt-14 grid w-full max-w-[1520px] gap-5 px-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {cards.map((c) => (
          <article key={c.k} className="relative flex min-h-[340px] flex-col rounded-[22px] bg-cream-100 p-7 pb-24 sm:rounded-[30px] sm:p-8 sm:pb-24">
            <p className={`${label} text-ink-400`}>{c.k}</p>
            <span className="mt-6 self-start rounded-full bg-cream-200 px-4 py-1.5 font-mono text-[0.72rem] uppercase tracking-[0.04em] text-navy-900">{c.tag}</span>
            <h3 className="mt-4 font-display text-[1.6rem] leading-[1.15] text-navy-900">{c.t}</h3>
            <p className="mt-3 leading-relaxed text-ink-600">{c.d}</p>
            <CornerDot size="sm" />
          </article>
        ))}
        <a href="/book-demo/" className="group relative flex min-h-[340px] flex-col justify-end rounded-[22px] bg-gold-200 p-7 sm:rounded-[30px] sm:p-8">
          <span aria-hidden className="absolute right-8 top-8 size-3 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
          <p className="font-display text-[1.9rem] leading-[1.12] text-navy-950">Set your school’s rules on a demo call</p>
          <p className="mt-4 font-mono text-[0.78rem] uppercase tracking-[0.04em] text-navy-900 underline underline-offset-[5px]">Book a demo</p>
        </a>
      </div>
    </section>
  );
}

/* ---------- Directors ---------- */
function Directors() {
  return (
    <section id="grow" className={section}>
      <Container>
        <Intro eyebrow="Directors" title="Where the term stands, without asking the bursar" link={{ href: "/for-directors/", label: "Shulife for directors" }}>
          Collection for every grade and stream, what’s due in over the next 30 days, and a log of every manual change.
        </Intro>
        <div className="mt-14">
          <DashboardMock />
        </div>
      </Container>
      <div className="mx-auto mt-16 grid w-full max-w-[1520px] items-center gap-10 px-3 sm:mt-24 sm:px-6 lg:grid-cols-2 lg:gap-20">
        <div className="relative aspect-[4/3.2] overflow-hidden rounded-[22px] sm:rounded-[30px]">
          <Photo name="sports" alt="Pupils in navy and gold kit at the finish of a relay race on sports day" className="absolute inset-0 size-full" sizes="(min-width: 1024px) 740px, 100vw" />
        </div>
        <div className="px-2 lg:max-w-xl">
          <p className="font-display text-[1.7rem] leading-[1.25] text-navy-900 sm:text-[2.1rem]">
            When fees come in on time and every shilling is accounted for, the school can plan: the new classroom, the bus, the teacher you want to keep.
          </p>
          <DotLink href="/about/" className="mt-8">Why we built Shulife</DotLink>
        </div>
      </div>
    </section>
  );
}

/* ---------- Everything else ---------- */
function Pillars() {
  return (
    <section id="features" className={section}>
      <Panel className="bg-cream-100">
        <div className="px-5 py-14 sm:px-10 sm:py-20 lg:px-16">
          <Intro eyebrow="Also included" title="The rest of the fees office" link={{ href: "/features/", label: "All features" }}>
            Invoices, fee structures, statements, clearance lists and the day’s cash-up, in the same place as your payments.
          </Intro>
          <div className="mt-14">
            <FeatureGrid items={pillars} />
          </div>
        </div>
      </Panel>
    </section>
  );
}

/* ---------- Security: gold panel with a cream circle ---------- */
function Security() {
  return (
    <section id="security" className={section}>
      <Panel className="bg-gold-200">
        <div className="grid items-center gap-10 px-5 py-14 sm:px-10 sm:py-20 lg:grid-cols-2 lg:px-16">
          <div>
            <p className={`mb-4 ${label} text-navy-800`}>Money and data</p>
            <h2 className="font-display text-[2.2rem] leading-[1.08] text-navy-950 sm:text-5xl">We never hold your fees</h2>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-navy-900/80">Parents pay the school directly. Safaricom or your bank tells Shulife a payment arrived, and that’s all we see of the money.</p>
            <DotLink href="/security/" className="mt-7">Security details</DotLink>
          </div>
          <div className="flex justify-center lg:justify-end">
            <div className="flex aspect-square w-full max-w-[440px] flex-col items-center justify-center rounded-full bg-cream-50 px-10 text-center">
              <p className={`${label} text-gold-700`}>Fees held by Shulife</p>
              <p className="mt-3 font-display text-6xl text-navy-900 sm:text-7xl">KSh 0</p>
              <p className="mt-4 max-w-[16rem] text-ink-600">Payments go to your own Paybill or bank account.</p>
            </div>
          </div>
        </div>
      </Panel>
      <Container className="mt-16">
        <FeatureGrid items={securityPromises} />
      </Container>
    </section>
  );
}

/* ---------- Pricing / calculator ---------- */
function Pricing() {
  return (
    <section id="pricing" className={section}>
      <Container>
        <Intro eyebrow="Cost of late fees" title="How much is sitting unpaid at the start of term?" link={{ href: "/pricing/", label: "See pricing" }}>
          Move the sliders to match your school. Shulife is priced per enrolled learner per term, and you don’t pay anything until the first payment has been matched automatically.
        </Intro>
        <div className="mt-14">
          <Calculator />
        </div>
      </Container>
    </section>
  );
}

/* ---------- FAQ ---------- */
function Faq() {
  return (
    <section id="faq" className={section}>
      <FaqJsonLd items={faqSchools} />
      <Container className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className={`mb-4 ${label} text-gold-700`}>Questions</p>
          <h2 className="font-display text-[2.2rem] leading-[1.08] text-navy-900 sm:text-5xl">What schools ask us</h2>
          <p className="mt-6 text-lg text-ink-600">More in the help centre, or ask us on a demo call.</p>
          <DotLink href="/help/" className="mt-7">Help centre</DotLink>
        </div>
        <FaqList items={faqSchools} />
      </Container>
    </section>
  );
}
