import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { Checklist, CtaBand, FeatureGrid, PageHero, SectionHeading } from "@/components/shared";
import { Button, Container } from "@/components/ui";

export const metadata: Metadata = {
  title: "For teachers",
  description: "Enter marks, take the daily register, draft notices for your class and upload results sheets. The head approves before parents see anything, and teachers never see fee amounts.",
};

const day = [
  ["Morning", "Take the register: present, absent, late or excused, with a note. About a minute for a class of 40."],
  ["During the week", "Draft a notice for your class, such as a trip or a change to homework days. It waits for the head’s approval before parents see it."],
  ["End of a test", "Enter the class’s marks and comments in one screen, or paste them from Excel, then submit them for approval."],
  ["End of term", "Upload the results sheet you already keep. Shulife matches each row to a learner, and after the head approves, each family sees only their own child’s row."],
];

const results = [
  { t: "Your own classes only", d: "You see and enter marks for the classes you teach, and nobody else’s.", icon: Icon.Users },
  { t: "Grading bands done for you", d: "Marks are banded with your school’s bands. The CBC bands EE, ME, AE and BE are there to start with.", icon: Icon.Book },
  { t: "Submit, then someone else approves", d: "You can’t approve your own marks. The head checks them first, so a slip doesn’t reach a parent.", icon: Icon.Shield },
  { t: "Corrections without confusion", d: "If a published mark is wrong, the head reopens it with a reason. The old and new mark are both kept.", icon: Icon.Lock },
  { t: "Paste from Excel", d: "Copy a column of marks from your spreadsheet straight into the marks screen.", icon: Icon.Clipboard },
  { t: "Results sheets you already have", d: "Upload an Excel, Word, CSV or text PDF results list instead of retyping it.", icon: Icon.Doc },
];

export default function ForTeachersPage() {
  return (
    <>
      <PageHero
        photo={{ name: "science", alt: "A teacher and pupils in safety glasses watching a science experiment" }}
        eyebrow="For teachers"
        title={<>Less paperwork between you and your class</>}
        intro="Take the register, enter marks, draft class notices and upload results sheets from one place. The head approves before parents see anything, and you never handle fees."
        actions={
          <>
            <Button href="/book-demo/" arrow>
              Book a demo
            </Button>
            <Button href="#results" variant="outline">
              Marks and results
            </Button>
          </>
        }
      />

      <section className="bg-cream-100 py-24 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
          <SectionHeading eyebrow="A term with Shulife" title="What a class teacher does in Shulife" intro="Everything you send to parents goes through the head first, and families see only their own children." />
          <ol className="divide-y divide-navy-900/10 border-y border-navy-900/10">
            {day.map(([t, d]) => (
              <li key={t} className="grid gap-2 py-7 sm:grid-cols-[10rem_1fr] sm:gap-6">
                <p className="font-mono text-[0.75rem] uppercase tracking-[0.06em] text-gold-700 sm:pt-1.5">{t}</p>
                <p className="text-lg leading-relaxed text-ink-600">{d}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section id="results" className="scroll-mt-20 py-24 sm:py-28">
        <Container>
          <SectionHeading eyebrow="Marks and results" title="Enter once, checked once, seen by the right parents" />
          <div className="mt-14">
            <FeatureGrid items={results} cols={3} />
          </div>
        </Container>
      </section>

      <section className="bg-navy-900 py-24 text-cream-50 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <SectionHeading tone="dark" eyebrow="Fees" title="You see clearance, never amounts" intro="Before an exam or trip you can see which learners are cleared. You never see what a family owes, and children are never sent messages." />
          <Reveal className="rounded-2xl bg-navy-800 p-8 sm:p-10">
            <h3 className="font-display text-2xl">What goes away</h3>
            <Checklist
              tone="dark"
              className="mt-6"
              items={["Printing and sending home results slips", "Retyping marks from your spreadsheet", "Answering parents about dates in your own WhatsApp", "Being asked about a family’s fees at the classroom door"]}
            />
          </Reveal>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
