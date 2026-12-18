import type { ReactNode } from "react";
import { site } from "@/lib/site";
import { PlaceholderNote } from "./shared";
import { Container, Eyebrow } from "./ui";

const legalNav = [
  ["Terms of service", "/legal/terms/"],
  ["Privacy notice", "/legal/privacy/"],
  ["Data processing agreement", "/legal/dpa/"],
] as const;

export type LegalSection = { h: string; body: ReactNode };

/* Published as a draft while the final text is reviewed by a lawyer ({{LEGAL_TEXT}}). */
export function LegalPage({
  title,
  intro,
  current,
  updated,
  sections,
}: {
  title: string;
  intro: string;
  current: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <section className="py-16 lg:py-24">
      <Container className="grid gap-12 lg:grid-cols-[16rem_1fr] lg:gap-20">
        <nav aria-label="Legal" className="lg:sticky lg:top-28 lg:self-start">
          <p className="mb-4 text-sm font-semibold text-gold-700">Legal</p>
          <ul className="space-y-1">
            {legalNav.map(([l, h]) => (
              <li key={h}>
                <a
                  href={h}
                  aria-current={h === current ? "page" : undefined}
                  className={`block rounded-xl px-4 py-3 font-semibold transition ${h === current ? "bg-navy-900 text-cream-50" : "text-navy-900 hover:bg-cream-100"}`}
                >
                  {l}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-8 px-4 text-sm font-semibold text-navy-900">Contents</p>
          <ol className="mt-2 hidden space-y-1 px-4 text-sm text-ink-600 lg:block">
            {sections.map((s, i) => (
              <li key={s.h}>
                <a href={`#s${i + 1}`} className="hover:text-navy-900">
                  {i + 1}. {s.h}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="legal max-w-3xl">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="font-display text-5xl font-semibold leading-tight tracking-tight text-navy-900 sm:text-6xl">{title}</h1>
          <p className="mt-6 text-xl leading-relaxed text-ink-600">{intro}</p>
          <p className="mt-4 text-sm text-ink-400">Draft version, last updated {updated}</p>
          <div className="mt-8">
            <PlaceholderNote>
              <b>This is a draft.</b> It describes how Shulife works today and is being reviewed by our lawyers, so the wording may change before it is final. If anything here matters for your board or auditors, write to{" "}
              <a href={`mailto:${site.supportEmail}`} className="font-semibold underline decoration-gold-500 decoration-2 underline-offset-4">
                {site.supportEmail}
              </a>
              .
            </PlaceholderNote>
          </div>
          {sections.map((s, i) => (
            <section key={s.h} id={`s${i + 1}`} className="scroll-mt-28">
              <h2 className="mt-14 font-display text-2xl font-semibold text-navy-900 sm:text-3xl">
                {i + 1}. {s.h}
              </h2>
              <div className="mt-4 space-y-4 text-lg leading-relaxed text-ink-600 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2 [&_b]:text-navy-900">
                {s.body}
              </div>
            </section>
          ))}
        </article>
      </Container>
    </section>
  );
}
