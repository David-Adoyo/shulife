import type { Metadata } from "next";
import { matchSignals } from "@/components/blocks";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { CtaBand, PageHero, PhotoCard, SectionHeading } from "@/components/shared";
import { SplitBar } from "@/components/charts";
import { Button, Container, Eyebrow, Money } from "@/components/ui";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Shulife works: staff publish notices, dates, results and documents, heads approve them, families read and reply on their own page, and fee payments are matched as they arrive. Plus what setting up involves.",
};

const onboarding = [
  ["School details", "Name, campuses, crest, county and each campus’s Paybill."],
  ["Classes and term", "Grades pre-filled for Kenya. Add streams, this term’s dates and the subjects each grade takes."],
  ["Learners and families", "Paste or upload your class lists from Excel. Siblings are grouped by parent phone, and parents’ emails let them sign in."],
  ["Staff", "Invite your head teacher, bursar, front office and class teachers. Each sees only what their role needs."],
  ["Communication", "Choose who may send notices, and whether class teachers’ notices need the head’s approval."],
  ["Academics", "Set your grading bands and switch on the daily register when you’re ready."],
  ["Fees", "Fees per grade, transport routes, your sibling rule and opening balances, then invoice the term."],
  ["Connect payments", "Register your Paybill with Safaricom using the addresses Shulife gives you, and choose your bank statement format."],
  ["Go live", "Share family page links with parents. Your first automatically matched payment starts your free period."],
];

const lifecycle = [
  { t: "Before the term", d: "Set the calendar, publish the opening notice, invoice the term and send each family their statement.", icon: Icon.Calendar },
  { t: "During the term", d: "Notices and dates go to the right families, the register is taken daily, payments are matched as they arrive and questions are answered from one queue.", icon: Icon.Phone },
  { t: "End of term", d: "Approve and publish results, send the results sheet to each family privately, and carry every balance forward.", icon: Icon.Book },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title={
          <>
            How Shulife works
          </>
        }
        intro="Staff publish notices, dates, results and documents. Heads approve what needs approving. Each family reads, replies and asks questions on their own page, and fee payments are matched to the right child as they arrive."
        actions={
          <>
            <Button href="/book-demo/" arrow>
              Book a demo
            </Button>
            <Button href="#onboarding" variant="outline">
              Setting up
            </Button>
          </>
        }
        photo={{ name: "art", alt: "Happy children painting colourful pictures with their art teacher" }}
      />

      <section className="bg-cream-100 py-24 sm:py-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionHeading eyebrow="Who does what" title="Three groups of people, one record" intro="Every notice, result, document and payment passes through the same simple path, so nothing reaches a family by accident and nothing gets lost." />
          <ol className="divide-y divide-navy-900/10 border-y border-navy-900/10">
            {[
              ["Staff publish", "Teachers draft class notices, enter marks, take the register and upload results sheets. The office adds dates and answers questions. The bursar handles payments."],
              ["Leaders approve", "The head or director approves notices from teachers, results before they’re published, documents before they’re sent and every change to what a family owes."],
              ["Families receive and reply", "Each parent sees only their own children: they confirm they’ve read a notice, reply to a date, read results and documents, check fees and ask the school."],
            ].map(([t, d], i) => (
              <li key={t} className="grid gap-3 py-7 sm:grid-cols-[3rem_1fr]">
                <span className="font-mono text-sm text-gold-700">0{i + 1}</span>
                <div>
                  <h3 className="font-display text-2xl text-navy-900">{t}</h3>
                  <p className="mt-2 text-lg leading-relaxed text-ink-600">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Payment journey */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading center eyebrow="Fees: follow one payment" title="What happens to one payment" />
          <ol className="mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                n: "1",
                t: "The parent pays",
                body: (
                  <div className="rounded-2xl bg-navy-900 p-4 text-cream-50">
                    <p className="text-xs text-cream-100/60">M-Pesa · Paybill</p>
                    <p className="mt-1 font-display text-2xl">
                      <Money amount={45000} />
                    </p>
                    <p className="text-xs text-cream-100/70">Account: 2041 grade 8</p>
                  </div>
                ),
              },
              {
                n: "2",
                t: "Shulife matches it",
                body: (
                  <div className="space-y-2 rounded-2xl bg-cream-100 p-4 text-sm">
                    {matchSignals.slice(0, 3).map(([s], i) => (
                      <p key={s} className="flex items-center gap-2 text-navy-900">
                        <Icon.Check className={`size-4 ${i < 2 ? "text-paid" : "text-ink-400"}`} strokeWidth={2.4} />
                        {s}
                      </p>
                    ))}
                  </div>
                ),
              },
              {
                n: "3",
                t: "It splits between siblings",
                body: (
                  <div className="rounded-2xl bg-cream-100 p-4">
                    <SplitBar />
                  </div>
                ),
              },
              {
                n: "4",
                t: "Everyone is receipted",
                body: (
                  <div className="rounded-2xl bg-[#e7f6ea] p-4 text-sm text-ink-900">
                    Received <b>KSh 45,000</b> for Amani, Zawadi and Baraka. Receipt RCT-RUI-2027-000456.
                  </div>
                ),
              },
            ].map((s, i) => (
              <Reveal as="li" key={s.n} delay={i * 90} className="flex flex-col gap-5 rounded-2xl bg-cream-50 p-6 ring-1 ring-navy-900/5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-full bg-gold-400 font-display text-lg text-navy-950">{s.n}</span>
                  <h3 className="font-semibold text-navy-900">{s.t}</h3>
                </div>
                {s.body}
              </Reveal>
            ))}
          </ol>
          <p className="mt-6 text-center text-sm text-ink-600">Anything Shulife isn’t sure about waits in a review queue for the bursar, with the three most likely families and the reasons.</p>
        </Container>
      </section>

      {/* Onboarding */}
      <section id="onboarding" className="scroll-mt-20 bg-navy-900 py-24 text-cream-50 sm:py-32">
        <Container className="grid gap-14 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <Reveal>
            <Eyebrow tone="cream">Onboarding</Eyebrow>
            <h2 className="font-display text-4xl leading-[1.08] sm:text-[3.2rem]">
              Setting up
            </h2>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-cream-100/80">A step-by-step set-up that saves as you go, so you can stop and pick up again at any time. Most schools finish in an afternoon.</p>
            <div className="mt-8 rounded-2xl bg-navy-800 p-6">
              <p className="font-semibold text-gold-300">Prefer us to do it?</p>
              <p className="mt-2 text-cream-100/80">We can do the import for you: learners, parents, staff, fees, opening balances and payment settings. Each step is recorded in your audit log.</p>
            </div>
            <PhotoCard name="bursar" alt="A bursar at her desk with a laptop and box files" className="mt-8 aspect-[4/3.4]" />
          </Reveal>
          <ol className="space-y-3">
            {onboarding.map(([t, d], i) => (
              <Reveal as="li" key={t} delay={i * 50} className="flex gap-5 rounded-2xl bg-navy-800/70 p-5 ring-1 ring-cream-50/5">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-gold-400/50 font-display text-gold-300">{i + 1}</span>
                <div>
                  <h3 className="font-semibold">{t}</h3>
                  <p className="mt-1 text-cream-100/70">{d}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </Container>
      </section>

      {/* Term lifecycle */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading eyebrow="The whole term" title="Across the school year" intro="Three terms a year, from the opening notice to the last results sheet." />
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {lifecycle.map((l, i) => (
              <Reveal key={l.t} delay={i * 100} className="rounded-2xl bg-cream-100 p-8">
                <l.icon className="size-8 text-gold-600" />
                <h3 className="mt-6 font-display text-2xl text-navy-900">{l.t}</h3>
                <p className="mt-3 text-lg leading-relaxed text-ink-600">{l.d}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-10 flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-navy-900/10 p-8">
            <p className="max-w-xl text-lg text-navy-900">
              <b>Works alongside your other systems.</b> Import and export learners, classes, results and balances as Excel or CSV.
            </p>
            <Button href="/features/" variant="navy" arrow>
              See every feature
            </Button>
          </Reveal>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
