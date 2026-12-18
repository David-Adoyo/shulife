import { Hero } from "@/components/hero";
import { SiblingDemo } from "@/components/sibling-demo";
import { ConnectTabs } from "@/components/connect-tabs";
import { Container, DotLink, Intro, Panel } from "@/components/ui";
import { CornerDot, CtaBand, DashboardMock, FaqJsonLd, FaqList, FeatureGrid, Photo } from "@/components/shared";
import { faqSchools, securityPromises } from "@/components/content";
import { NoApp } from "@/components/blocks";

export default function Home() {
  return (
    <>
      <Hero />
      <TermStory />
      <EachNotice />
      <Modules />
      <ForTeams />
      <Parents />
      <Fees />
      <Directors />
      <Security />
      <NoApp />
      <Faq />
      <CtaBand />
    </>
  );
}

const section = "scroll-mt-24 pt-24 sm:pt-32";
const label = "font-mono text-[0.72rem] uppercase tracking-[0.06em]";

/* ---------- How it is today ---------- */
function TermStory() {
  const people = [
    {
      who: "Head teacher",
      now: "Sends a notice to the parents’ WhatsApp group and finds out at the meeting that half of them never saw it.",
      then: "Sends it to the classes it concerns and sees who has read and confirmed it, and who to follow up.",
    },
    {
      who: "Class teacher",
      now: "Writes results into a book, prints slips and hopes they reach home folded inside an exercise book.",
      then: "Enters marks once. After the head approves, each parent sees their own child’s results on their phone.",
    },
    {
      who: "Bursar",
      now: "Spends the first two weeks of term matching M-Pesa statements line by line, then answers “did you get my payment?” calls.",
      then: "Clears the dozen or so payments Shulife couldn’t place before lunch. Receipts have already gone out.",
    },
    {
      who: "Parent",
      now: "Checks three WhatsApp groups, a paper diary and an M-Pesa inbox, and still phones the office to ask about Friday.",
      then: "Opens one page: notices, dates, results, attendance and fees for all their children, and asks the school directly.",
    },
  ];
  return (
    <section className={section}>
      <Container>
        <Intro title="A school’s conversation with its families is scattered" link={{ href: "/how-it-works/", label: "See how it works" }}>
          Notices in group chats, results on paper, dates on a printed calendar and fees in M-Pesa messages. Shulife brings them into one dependable place for each family.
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

/* ---------- From the school to the family: stacked circles ---------- */
function EachNotice() {
  const steps = [
    { t: "The school writes once", d: "A notice, a date, approved results or a class sheet, in English and Kiswahili.", tone: "bg-gold-200" },
    { t: "The right families receive it", d: "A class, a grade, a bus route, boarders, or one learner’s parents only.", tone: "bg-cream-100" },
    { t: "Parents read and reply", d: "“I have read this”, Yes, No or Maybe, an answer to your question, or a question of their own.", tone: "bg-cream-100" },
    { t: "It stays on record", d: "Who read what, who replied, who approved it and when, for every family.", tone: "bg-gold-200" },
  ];
  return (
    <section id="how-it-works" className={section}>
      <Panel className="bg-cream-200">
        <div className="px-5 pt-14 sm:px-10 sm:pt-20 lg:px-16">
          <Intro eyebrow="How it works" title="Everything the school shares, delivered to the families it concerns" link={{ href: "/how-it-works/", label: "Full walkthrough" }}>
            You keep your Paybill, your bank and any other system you use. Send us your learner and parent lists in Excel, and we’ll set up your classes, staff and families with you in an afternoon.
          </Intro>
        </div>
        <ol className="grid grid-cols-1 justify-items-center gap-3 px-5 pb-14 pt-14 sm:grid-cols-2 sm:px-10 sm:pb-20 lg:px-16 xl:grid-cols-4 xl:gap-0">
          {steps.map((s, i) => (
            <li
              key={s.t}
              className={`flex aspect-square w-full max-w-[340px] flex-col items-center justify-center rounded-full px-[14%] text-center xl:max-w-none ${s.tone === "bg-gold-200" ? "bg-gold-200" : "bg-cream-50"} ${i ? "xl:-ml-4" : ""}`}
            >
              <span className={`${label} text-gold-700`}>Step {i + 1}</span>
              <h3 className="mt-3 font-display text-2xl leading-tight text-navy-900 xl:text-[1.75rem]">{s.t}</h3>
              <p className="mt-3 text-[0.95rem] leading-snug text-ink-600">{s.d}</p>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="mx-auto mt-20 w-full max-w-[1000px] px-5 sm:mt-28 sm:px-8">
        <a href="/features/" className="group flex min-h-20 items-center justify-center gap-4 rounded-[14px] bg-gold-300 px-6 py-4 text-center text-navy-950 transition hover:bg-gold-400">
          <span aria-hidden className="size-3 shrink-0 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
          <span className="font-display text-xl sm:text-2xl">See everything Shulife does</span>
        </a>
      </div>
    </section>
  );
}

/* ---------- The parts of Shulife: notched cards ---------- */
function Modules() {
  const cards = [
    { k: "Communication", tag: "Notices", t: "Notices that reach the right families", d: "Choose the classes, routes or campus. Parents confirm they’ve read it or answer your question, and you see who hasn’t opened it.", href: "/features/#communication" },
    { k: "Calendar and questions", tag: "Replies", t: "Dates, RSVPs and questions in one place", d: "Families see only the dates that concern them, reply Yes, No or Maybe, and send questions to one queue your staff answer.", href: "/features/#calendar" },
    { k: "Academics", tag: "Results", t: "Results approved before parents see them", d: "Teachers enter marks and take the daily register. The head approves and publishes. Corrections keep the old mark on record.", href: "/features/#academics" },
    { k: "Learner documents", tag: "Private", t: "One class sheet in, one record per family out", d: "Upload the Excel, Word or PDF results list you already have. Each family receives only their own child’s row, after a staff check.", href: "/features/#documents" },
    { k: "Fees", tag: "M-Pesa and bank", t: "Payments matched to the right child", d: "Matched, split between siblings and receipted. Money changes need two people, and parents can report a payment that isn’t showing.", href: "/features/#fees" },
  ];
  return (
    <section id="platform" className={section}>
      <Container>
        <Intro eyebrow="The platform" title="Five parts, one family page" link={{ href: "/features/", label: "All features" }}>
          Use them together or switch on what you need. Each family sees everything for all their children in one place, in English or Kiswahili.
        </Intro>
      </Container>
      <div className="mx-auto mt-14 grid w-full max-w-[1520px] gap-5 px-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {cards.map((c) => (
          <a key={c.k} href={c.href} className="group relative flex min-h-[340px] flex-col rounded-[22px] bg-cream-100 p-7 pb-24 transition hover:bg-cream-200 sm:rounded-[30px] sm:p-8 sm:pb-24">
            <p className={`${label} text-ink-400`}>{c.k}</p>
            <span className="mt-6 self-start rounded-full bg-cream-200 px-4 py-1.5 font-mono text-[0.72rem] uppercase tracking-[0.04em] text-navy-900 group-hover:bg-cream-50">{c.tag}</span>
            <h3 className="mt-4 font-display text-[1.6rem] leading-[1.15] text-navy-900">{c.t}</h3>
            <p className="mt-3 leading-relaxed text-ink-600">{c.d}</p>
            <CornerDot size="sm" />
          </a>
        ))}
        <a href="/book-demo/" className="group relative flex min-h-[340px] flex-col justify-end rounded-[22px] bg-gold-200 p-7 sm:rounded-[30px] sm:p-8">
          <span aria-hidden className="absolute right-8 top-8 size-3 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
          <p className="font-display text-[1.9rem] leading-[1.12] text-navy-950">See it set up with your own classes on a demo call</p>
          <p className="mt-4 font-mono text-[0.78rem] uppercase tracking-[0.04em] text-navy-900 underline underline-offset-[5px]">Book a demo</p>
        </a>
      </div>
    </section>
  );
}

/* ---------- Fees: matching + sibling demo ---------- */
function Fees() {
  return (
    <section id="collect" className={section}>
      <Panel className="bg-cream-100 pb-14 sm:pb-20">
        <div className="px-5 pt-14 sm:px-10 sm:pt-20 lg:px-16">
          <Intro eyebrow="Fees" title="Payments matched to the right child, even with the wrong account number" link={{ href: "/for-bursars/#matching", label: "How matching works" }}>
            Parents keep paying into your Paybill or bank. Shulife reads each payment, finds the family, shares it between siblings and sends a numbered receipt. Your bursar only sees the few it can’t place, with its best three guesses. The statement sits on the same family page as everything else.
          </Intro>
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
            <h2 className="font-display text-[2.2rem] leading-[1.08] text-gold-200 sm:text-5xl">Built for everyone a school works with</h2>
            <p className="mt-5 text-lg leading-relaxed text-gold-200/90">Leaders approve what goes out and see the whole school. Teachers enter marks and take the register. Bursars stop matching statements by hand. Parents find everything about their children in one place.</p>
            <a href="/features/" className="group mt-7 inline-flex h-11 items-center gap-3 rounded-full bg-cream-50 px-5 text-[0.95rem] font-medium text-navy-900">
              <span aria-hidden className="size-2.5 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
              All features
            </a>
          </div>
          <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
            {[
              ["For directors", "/for-directors/"],
              ["For teachers", "/for-teachers/"],
              ["For bursars", "/for-bursars/"],
              ["For parents", "/for-parents/"],
            ].map(([l, h]) => (
              <a key={h} href={h} className="group flex min-h-16 items-center justify-center gap-4 rounded-[14px] bg-gold-300/80 px-6 text-navy-950 backdrop-blur-sm transition hover:bg-gold-300 sm:min-h-20">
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
          <Intro tone="dark" eyebrow="Parents" title={<span className="text-gold-200">What parents see on their phone</span>} link={{ href: "/for-parents/", label: "Help for parents" }}>
            Notices, results, dates, receipts and balances for all their children, in English or Kiswahili. Fewer phone calls to the office, and nothing about any other family.
          </Intro>
          <div className="mt-14">
            <ConnectTabs />
          </div>
        </div>
      </Panel>
    </section>
  );
}

/* ---------- Directors ---------- */
function Directors() {
  return (
    <section id="grow" className={section}>
      <Container>
        <Intro eyebrow="Directors and heads" title="The whole school on one screen" link={{ href: "/for-directors/", label: "Shulife for directors" }}>
          What’s waiting for your approval, which notices families haven’t read, open questions from parents, and fee collection for every grade and stream.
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
            When parents know what’s happening and trust what they’re told, they stay with the school, pay on time and recommend it to the family next door.
          </p>
          <DotLink href="/about/" className="mt-8">Why we built Shulife</DotLink>
        </div>
      </div>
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
            <p className={`mb-4 ${label} text-navy-800`}>Privacy, money and records</p>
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
