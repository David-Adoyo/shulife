import type { Metadata } from "next";
import { securityPromises } from "@/components/content";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { Checklist, CtaBand, FeatureGrid, MoneyFlow, PageHero, PlaceholderNote, SectionHeading } from "@/components/shared";
import { Button, Container, Eyebrow } from "@/components/ui";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Security and privacy",
  description: "Each family sees only their own children, results reach parents only after approval, teachers see no fee amounts, Shulife never holds school fees and every action is audited. Built for the Kenya Data Protection Act, 2019.",
};

const practices = [
  { t: "Separate for every school", d: "Each school’s data is isolated at the database level, and access is checked on every request.", icon: Icon.Gate },
  { t: "Two-factor sign-in", d: "Directors, heads and bursars sign in with a password and a second factor.", icon: Icon.Lock },
  { t: "Encrypted throughout", d: "Encrypted connections everywhere. M-Pesa credentials are stored in a vault and never shown again after saving.", icon: Icon.Shield },
  { t: "Append-only audit log", d: "Every payment, approval, published result, permission, export and settings action is recorded, and the director can read the log.", icon: Icon.Book },
  { t: "Private files", d: "Receipts, statements, slip photos and uploaded results sheets sit in private storage. Parents never see an original file, only their own child’s row.", icon: Icon.Receipt },
  { t: "Records that can’t be rewritten", d: "Payments, receipts and ledger entries are append-only. A mistake is corrected with a new, approved entry, never by editing the old one.", icon: Icon.Clock },
];

const roles = [
  ["Director / owner", "Everything, across their campuses"],
  ["Head teacher", "Notices, calendar, results and documents, with approval. Fee overview"],
  ["Bursar", "Fees, payments, receipts and reports. No marks. Cannot delete payments"],
  ["Front office", "Look up families, answer questions and resend statements. Cannot change charges"],
  ["Class teacher", "Their own classes: marks, register and draft notices. Cleared or not only, never amounts"],
  ["Parent", "Their own children only"],
];

export default function SecurityPage() {
  return (
    <>
      <PageHero
        photo={{ name: "parent", alt: "A mother checking her phone at the school gate" }}
        eyebrow="Security and privacy"
        title={
          <>
            How we look after families’ information
          </>
        }
        intro="Schools trust us with what they tell families: notices, children’s results, private documents and fee statements. Each family sees only their own children, nothing reaches parents without approval, and we never hold the money at all."
        aside={
          <Reveal className="rounded-2xl bg-navy-800 p-8 ring-1 ring-cream-50/10">
            <p className="mb-8 text-sm font-semibold text-gold-300">How money moves</p>
            <MoneyFlow />
          </Reveal>
        }
      />

      <section className="py-24 sm:py-28">
        <Container>
          <SectionHeading eyebrow="Summary" title="The short version" />
          <div className="mt-14 rounded-2xl bg-navy-950 p-6 sm:p-10">
            <FeatureGrid items={securityPromises} tone="dark" />
          </div>
        </Container>
      </section>

      <section className="bg-cream-100 py-24 sm:py-28">
        <Container className="grid gap-14 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHeading eyebrow="Children’s data" title="What we store about children" intro="Under the Kenya Data Protection Act, 2019, your school is the data controller and Shulife is the data processor. We handle children’s data only for the school, in the child’s best interests." />
            <Reveal className="mt-8">
              <Checklist
                items={[
                  "Learners: name, admission number, grade and stream, boarding or route, and family",
                  "If the school uses academics: marks, bands, teachers’ comments and attendance, visible only to the learner’s own parents and the staff who need them",
                  "Uploaded results sheets are kept privately; each parent sees only their own child’s row",
                  "No photos, health records, national IDs or assessment numbers",
                  "No messages to learners, ever",
                  "No learner or guardian details in our product analytics",
                  "Guardian phone numbers are protected for matching and shown masked in lists",
                  "Consent and WhatsApp opt-ins are recorded with time and channel",
                ]}
              />
            </Reveal>
          </div>
          <Reveal delay={100} className="rounded-2xl bg-cream-50 p-8 ring-1 ring-navy-900/5 sm:p-10">
            <Eyebrow>Who sees what</Eyebrow>
            <h3 className="font-display text-3xl text-navy-900">Everyone sees only what they need.</h3>
            <ul className="mt-8 divide-y divide-navy-900/10">
              {roles.map(([r, d]) => (
                <li key={r} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                  <span className="font-semibold text-navy-900">{r}</span>
                  <span className="text-ink-600">{d}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-ink-600">Support staff can only view a school’s account with the school’s consent, for a limited time, and every visit is logged.</p>
          </Reveal>
        </Container>
      </section>

      <section className="py-24 sm:py-28">
        <Container>
          <SectionHeading eyebrow="Under the hood" title="Technical safeguards" />
          <div className="mt-14">
            <FeatureGrid items={practices} cols={3} />
          </div>
        </Container>
      </section>

      <section className="bg-cream-100 py-24 sm:py-28">
        <Container className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <SectionHeading eyebrow="WhatsApp safety" title="WhatsApp only answers registered numbers" intro="The WhatsApp assistant only answers phone numbers registered as guardians of a family. Anyone else is politely asked to contact the school — and no information is shared." />
          <Reveal className="space-y-4">
            <PlaceholderNote>
              {site.odpcRegNo ? (
                <>Shulife is registered with the Office of the Data Protection Commissioner · {site.odpcRegNo}.</>
              ) : (
                <>Our registration with the Office of the Data Protection Commissioner (ODPC) will be published here before launch.</>
              )}
            </PlaceholderNote>
            <div className="flex flex-wrap gap-3">
              <Button href="/legal/privacy/" variant="outline">
                Privacy notice
              </Button>
              <Button href="/legal/dpa/" variant="outline">
                Data processing agreement
              </Button>
            </div>
          </Reveal>
        </Container>
      </section>

      <CtaBand title="Questions about your data?" body="We’re happy to walk your board or your accountant through how Shulife protects your school and your families." />
    </>
  );
}
