import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { CtaBand, FeatureGrid, PageHero, PhotoCard, SectionHeading, type Feature, type PhotoName } from "@/components/shared";
import { Button, Container } from "@/components/ui";

export const metadata: Metadata = {
  title: "Features",
  description: "Notices with read confirmations, a school calendar with replies, parent questions, approved results and attendance, private learner documents, and fees matched to the right child. Everything Shulife does for Kenyan schools.",
};

type Group = { id: string; also?: string[]; eyebrow: string; title: string; intro: string; photo: PhotoName; alt: string; items: Feature[] };

const groups: Group[] = [
  {
    id: "communication",
    eyebrow: "Communication",
    title: "Notices that reach the right families",
    intro: "Write once, choose who it’s for, and see who has read it. Parents find every notice on their own page, in English or Kiswahili.",
    photo: "parent",
    alt: "A mother checking her phone at the school gate",
    items: [
      { t: "Choose exactly who receives it", d: "The whole school, one campus, a grade, a single class, a transport route, boarders or day scholars.", icon: Icon.Users },
      { t: "English and Kiswahili", d: "Write both versions side by side. Each parent reads the notice in the language they chose.", icon: Icon.Globe },
      { t: "Priority and category", d: "Routine, important or urgent; general, academic, finance, event, closure or emergency. Urgent notices go to the top.", icon: Icon.Bell },
      { t: "“I have read this”", d: "Ask parents to confirm, or to answer a question such as “Will your child attend?”. You see the answers and who hasn’t opened it.", icon: Icon.Check },
      { t: "Schedule and withdraw", d: "Set a notice to go out later. If something was wrong, withdraw it and families stop seeing it at once.", icon: Icon.Clock },
      { t: "Teachers write, the head approves", d: "Class teachers can draft notices for their own class. Nothing goes out until a head or director approves it.", icon: Icon.Shield },
    ],
  },
  {
    id: "calendar",
    also: ["enquiries"],
    eyebrow: "Calendar and questions",
    title: "Dates, replies and questions in one place",
    intro: "Families see only the dates that concern their children, reply in one tap, and can ask the school a question without phoning the office.",
    photo: "music",
    alt: "Pupils singing and playing instruments with their music teacher",
    items: [
      { t: "School calendar", d: "Openings, exams, meetings, trips, sports days and closures, each sent to the families it concerns.", icon: Icon.Calendar },
      { t: "Yes, No or Maybe", d: "Ask whether a parent is coming and see the count straight away, with names for anyone who said no.", icon: Icon.Check },
      { t: "Nairobi time, always", d: "Dates and times are shown in East Africa Time, whatever phone the parent uses.", icon: Icon.Clock },
      { t: "Ask the school", d: "Parents send a question from their page. Staff answer from one queue, close it when done and reopen it if needed.", icon: Icon.Inbox },
      { t: "Kept on record", d: "Every question and answer stays with the family, so the next staff member can see what was said.", icon: Icon.Book },
      { t: "No WhatsApp group chaos", d: "Replies come to the school, not to 40 other parents. Private matters stay private.", icon: Icon.Lock },
    ],
  },
  {
    id: "academics",
    also: ["attendance"],
    eyebrow: "Academics",
    title: "Results and attendance, approved before anyone sees them",
    intro: "Teachers enter marks and take the register. The head approves before results reach parents, and every correction is kept on record.",
    photo: "classroom",
    alt: "A teacher helping pupils with their exercise books",
    items: [
      { t: "Subjects and grading bands", d: "Set the subjects for each grade and your own bands. The CBC bands EE, ME, AE and BE are there to start with.", icon: Icon.Book },
      { t: "Marks in one screen", d: "Class teachers enter a whole class’s marks and comments at once, or paste them from Excel.", icon: Icon.Clipboard },
      { t: "Draft, approve, publish", d: "Marks move from draft to submitted, approved and published. The person who submits can’t approve their own marks.", icon: Icon.Shield },
      { t: "Corrections keep history", d: "Reopening or withdrawing published results needs a reason. Every changed mark keeps its old and new value.", icon: Icon.Lock },
      { t: "Daily register", d: "Present, absent, late or excused, with a note, taken by the class teacher in about a minute.", icon: Icon.Check },
      { t: "Parents see their own child", d: "A Learning tab shows each child’s published results, bands, comments and attendance. Nothing about other learners.", icon: Icon.Eye },
    ],
  },
  {
    id: "documents",
    eyebrow: "Learner documents",
    title: "One class sheet in, one private record per family out",
    intro: "Upload the results list or class sheet you already have. Shulife finds each learner’s row and, once a staff member has checked it, sends it only to that learner’s parents.",
    photo: "library",
    alt: "A teacher reading a story to pupils on the library floor",
    items: [
      { t: "The files you already use", d: "Excel, Word, CSV, or PDFs with selectable text, up to 4 MB. Read on Shulife’s own servers, never sent to an outside service.", icon: Icon.Doc },
      { t: "Matched by admission number", d: "Each row is matched to a learner. Rows Shulife can’t place, and totals rows like “Class mean”, are set aside for you.", icon: Icon.Match },
      { t: "Checked before it goes out", d: "Review every match and fix a value before approving. Class teachers can only upload for their own classes.", icon: Icon.Eye },
      { t: "Only their own row", d: "Parents see their child’s values, never the original file and never another learner’s row.", icon: Icon.Lock },
      { t: "See who has opened it", d: "Staff can see which families have opened each record.", icon: Icon.Check },
      { t: "Withdraw if needed", d: "Withdraw a whole batch or one learner’s record, with a reason. Families stop seeing it immediately.", icon: Icon.Close },
    ],
  },
  {
    id: "fees",
    eyebrow: "Fees",
    title: "Fees matched to the right child",
    intro: "Payments go straight into the school’s own Paybill or bank account. Shulife works out whose they are, shares them between siblings and sends the receipt.",
    photo: "bursar",
    alt: "A bursar at her desk with a laptop",
    items: [
      { t: "Automatic matching", d: "Admission number, family code, guardian phone, remembered phones and names in the reference, weighed together.", icon: Icon.Match },
      { t: "A review queue for the rest", d: "Payments Shulife isn’t sure about come with the best suggestions and the reasons. Every decision helps next time.", icon: Icon.Chart },
      { t: "Sibling splits", d: "Oldest balance first, shared in proportion, eldest or youngest first. Your school chooses the rule.", icon: Icon.Split },
      { t: "Receipts and statements", d: "Numbered receipts with a QR code anyone can verify, and a statement for each child and each family.", icon: Icon.Receipt },
      { t: "Bank statement import", d: "Upload the Excel or CSV from online banking. Payments are matched the same way, and nothing is imported twice.", icon: Icon.Bank },
      { t: "“My payment isn’t showing”", d: "Parents report a missing payment from their page. Staff see what Shulife found and close it with a note the parent reads.", icon: Icon.Inbox },
    ],
  },
  {
    id: "approvals",
    eyebrow: "Approvals and records",
    title: "Two people for every change, and a record of all of it",
    intro: "Anything that changes what a family owes, or what parents are told, needs a second person. Nothing is quietly edited.",
    photo: "art",
    alt: "Pupils painting in an art lesson",
    items: [
      { t: "Money changes need approval", d: "Waivers, credits, extra charges, refunds and moved payments are requested by one person and approved by another.", icon: Icon.Shield },
      { t: "Credits shown separately", d: "Money held for a family is shown as credit, not mixed into the balance, so parents can see exactly what they have.", icon: Icon.Heart },
      { t: "Clearance, not amounts", d: "Teachers see whether a learner is cleared for an exam or trip, never what the family owes.", icon: Icon.Eye },
      { t: "Audit trail", d: "Every payment, approval, published result and settings change records who did it and when.", icon: Icon.Lock },
    ],
  },
  {
    id: "leadership",
    eyebrow: "Leadership",
    title: "The whole school on one screen",
    intro: "For directors and heads: what families have been told, what’s waiting for approval, and where fee collection stands.",
    photo: "director",
    alt: "A school director walking with pupils",
    items: [
      { t: "Director’s dashboard", d: "Collected today and this term, outstanding, the review queue and cash not yet banked.", icon: Icon.Chart },
      { t: "Everything waiting for you", d: "Notices, results, documents and money changes waiting for approval, in one list.", icon: Icon.Bell },
      { t: "Several campuses", d: "Each campus has its own Paybill and classes. Directors switch between campuses or schools from the sidebar.", icon: Icon.Gate },
      { t: "Morning summary by email", d: "A short daily summary for directors: collected, outstanding and what needs attention.", icon: Icon.Clock },
    ],
  },
  {
    id: "staff",
    eyebrow: "Every role",
    title: "Each person sees what their job needs",
    intro: "Director, head teacher, bursar, front office and class teacher each get their own view.",
    photo: "football",
    alt: "Pupils in football kit celebrating on the school field",
    items: [
      { t: "Class teachers", d: "Their own classes only: marks, the register, class notices for approval and documents. No fee amounts.", icon: Icon.Clipboard },
      { t: "Front office", d: "Find any family by learner, admission number or phone, answer questions and resend a statement.", icon: Icon.Users },
      { t: "Bursars", d: "Payments, statements, the review queue and requests for money changes. No access to marks.", icon: Icon.Receipt },
      { t: "Two-step sign-in", d: "Directors, heads and bursars confirm each sign-in with a code from an authenticator app.", icon: Icon.Lock },
      { t: "Set up in an afternoon", d: "Import learners and parents from Excel, add classes and staff, and switch on the parts you want.", icon: Icon.Sparkle },
      { t: "Works beside your other systems", d: "Excel and CSV in and out, so Shulife fits next to Zeraki, spreadsheets or anything else.", icon: Icon.Globe },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        photo={{ name: "sports", alt: "Pupils in navy and gold kit at the finish of a relay race on sports day" }}
        eyebrow="Features"
        title={
          <>
            Everything Shulife does
          </>
        }
        intro="Communication, the school calendar, results and attendance, private learner documents and fees, for Kenyan private schools. Each part works on its own, and together they keep every family up to date."
        actions={
          <>
            <Button href="/book-demo/" arrow>
              Book a demo
            </Button>
            <Button href="/pricing/" variant="outline">
              See pricing
            </Button>
          </>
        }
        aside={
          <nav aria-label="Feature groups" className="grid gap-3 sm:grid-cols-2">
            {groups.map((g, i) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className={`group flex items-center justify-between gap-4 rounded-xl p-5 ring-1 ring-navy-900/10 ${
                  i === 0 ? "bg-navy-900 text-cream-50 sm:col-span-2" : "bg-cream-50 text-navy-900"
                }`}
              >
                <span>
                  <span className={`block text-sm font-semibold ${i === 0 ? "text-gold-300" : "text-gold-700"}`}>{g.eyebrow}</span>
                  <span className="mt-1 block font-display text-xl">{g.title}</span>
                </span>
                <Icon.Arrow className="size-5 shrink-0 transition group-hover:translate-x-1" />
              </a>
            ))}
          </nav>
        }
      />

      {groups.map((g, i) => (
        <section key={g.id} id={g.id} className={`scroll-mt-20 py-24 sm:py-28 ${i % 2 === 0 ? "bg-cream-100" : ""}`}>
          {g.also?.map((id) => <span key={id} id={id} className="block scroll-mt-20" aria-hidden />)}
          <Container>
            <div className="grid items-end gap-10 lg:grid-cols-[1.3fr_1fr]">
              <SectionHeading eyebrow={g.eyebrow} title={g.title} intro={g.intro} />
              <Reveal delay={100}>
                <PhotoCard name={g.photo} alt={g.alt} className="aspect-[16/10]" />
              </Reveal>
            </div>
            <div className="mt-14">
              <FeatureGrid items={g.items} cols={3} />
            </div>
          </Container>
        </section>
      ))}

      <CtaBand />
    </>
  );
}
