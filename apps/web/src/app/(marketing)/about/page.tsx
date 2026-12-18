import type { Metadata } from "next";
import { CtaBand, PageHero, Photo } from "@/components/shared";
import { Container, Eyebrow } from "@/components/ui";

export const metadata: Metadata = {
  title: "About",
  description: "Shulife connects Kenyan schools with the families they serve: notices, the calendar, results, attendance, learner documents and fees in one place. The name comes from shule, Kiswahili for school.",
};

const decisions = [
  ["One place for each family.", "Notices, dates, questions, results, attendance, documents and fees for all of a parent’s children sit on one page. Parents shouldn’t have to search a WhatsApp group, a paper diary and an M-Pesa inbox to know what’s going on."],
  ["Each family sees only their own children.", "A parent never sees another learner’s marks, documents or balance. Results and documents are delivered per learner, to that learner’s linked parents only."],
  ["Nothing reaches parents without a second look.", "Teachers draft; heads approve. Results, class notices and documents are checked by someone else before families see them, and money changes need two people."],
  ["Teachers never see amounts.", "A class teacher sees whether a learner is cleared for an exam or trip. They don’t see what the family owes, and bursars don’t see marks."],
  ["We don’t touch the money.", "Fees go into the school’s own Paybill or bank account. We only receive the notification that a payment arrived. If Shulife disappeared tomorrow, not a shilling would be stuck with us."],
  ["Nothing is quietly changed.", "Published results, payments and approvals are never edited or deleted. A correction is a new entry with a reason, and the director can see who did what."],
  ["Parents don’t need an app.", "Parents open their family page from a link or sign in with their email, in English or Kiswahili. The pages are light enough for a basic phone on a slow connection."],
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title="One connection between a school and its families"
        intro={
          <p>
            Shulife takes its name from <i>shule</i>, Kiswahili for school. It gives each school one dependable place for everything it shares with parents: notices, dates, questions, results, attendance, learner documents and fees.
          </p>
        }
        photo={{ name: "garden", alt: "A teacher and pupils planting seedlings in the school garden" }}
      />

      <section className="bg-navy-900 py-24 text-cream-50 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <div>
            <Eyebrow tone="cream">Why it exists</Eyebrow>
            <h2 className="font-display text-4xl leading-[1.08] sm:text-5xl">How schools and parents talk today</h2>
          </div>
          <div className="space-y-6 text-lg leading-relaxed text-cream-100/85">
            <p>A notice goes out on a WhatsApp group of 300 parents and is buried by lunchtime. Results are printed, folded into exercise books and sometimes never reach home. A parent who wants to ask about a trip phones the office during the morning rush.</p>
            <p>Fees are no easier. In the first two weeks of term a school of 500 can receive over a thousand M-Pesa payments, many with the wrong account number, and the bursar spends days working out whose money each one is.</p>
            <p>Shulife puts all of this in one place. The school writes once and the right families receive it. Parents read, reply and ask questions on their own page. Payments are matched and receipted, and staff only handle what needs a person.</p>
          </div>
        </Container>
      </section>

      <section className="py-24 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
          <div>
            <Eyebrow>How we’ve built it</Eyebrow>
            <h2 className="font-display text-4xl leading-[1.08] text-navy-900 sm:text-5xl">Decisions we made early</h2>
            <div className="mt-10 hidden overflow-hidden rounded-2xl lg:block">
              <Photo name="art" alt="Pupils painting in an art lesson" className="aspect-[4/5] w-full object-[60%_50%]" sizes="440px" />
            </div>
          </div>
          <ol className="divide-y divide-navy-900/10 border-y border-navy-900/10">
            {decisions.map(([t, d]) => (
              <li key={t} className="py-7">
                <h3 className="font-display text-2xl text-navy-900">{t}</h3>
                <p className="mt-2 text-lg leading-relaxed text-ink-600">{d}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
