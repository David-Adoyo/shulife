import type { Metadata } from "next";
import { DemoForm } from "@/components/demo-form";
import { Icon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { FullHero, HeroText, Photo } from "@/components/shared";
import { Button, Container } from "@/components/ui";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Book a demo",
  description: "See Shulife set up with your own classes, notices and fee structure. Tell us about your school and we’ll arrange a free 30-minute demo.",
};

const expect = [
  ["First call", "We ask how your school talks to parents today, how results and notices reach home, and how fees are collected.", Icon.Phone],
  ["The demo", "We set Shulife up with your grades, a sample notice, your grading bands and your fee items, so you see your own school.", Icon.Chart],
  ["After that", "If you want to go ahead, we can do the set-up for you. If not, that’s the end of it.", Icon.Check],
] as const;

export default function BookDemoPage() {
  return (
    <>
      <FullHero image={<Photo name="garden" alt="A teacher and pupils planting seedlings in the school garden" priority sizes="100vw" className="absolute inset-0 size-full" />}>
        <HeroText
          h1
          eyebrow="Book a demo"
          title={<>See Shulife with your own school in 30 minutes</>}
          intro="Notices, the calendar, results, learner documents and fees, set up with your own classes. It’s free. Leave your number and we’ll ring you to find a time."
          actions={
            <Button href="#form" arrow>
              Request a call
            </Button>
          }
        />
      </FullHero>
      <section id="form" className="scroll-mt-24 relative overflow-hidden bg-navy-900 text-cream-50">
        <Container className="relative grid gap-14 py-16 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-24">
          <Reveal>
            <h2 className="font-display text-4xl leading-[1.08] sm:text-5xl">What happens next</h2>
            <ol className="mt-10 space-y-5">
              {expect.map(([t, d, I]) => (
                <li key={t} className="flex gap-4">
                  <I className="mt-0.5 size-5 shrink-0 text-gold-300" />
                  <div>
                    <p className="font-semibold">{t}</p>
                    <p className="text-cream-100/70">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>
          <Reveal delay={100}>
            <DemoForm />
            {site.bookingUrl && (
              <div className="mt-6 text-center">
                <Button href={site.bookingUrl} variant="outline-cream" arrow>
                  Or pick a time in our calendar
                </Button>
              </div>
            )}
          </Reveal>
        </Container>
      </section>
    </>
  );
}
