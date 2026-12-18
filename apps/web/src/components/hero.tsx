"use client";

import { useState } from "react";
import { Button } from "./ui";
import { FullHero, HeroText } from "./shared";

const audiences = {
  schools: {
    label: "For schools",
    title: <>Fee payments, matched to the right child automatically</>,
    body: "Parents keep paying into your Paybill the way they do now. Shulife reads each payment, finds the family, splits it between siblings and sends the receipt. Your bursar only sees the few it can’t place.",
    primary: { label: "Book a demo", href: "/book-demo/" },
    secondary: { label: "How it works", href: "/how-it-works/" },
    image: "/images/classroom",
    alt: "A teacher helping pupils with their exercise books",
  },
  parents: {
    label: "For parents",
    title: <>Your fee receipt, by SMS or WhatsApp</>,
    body: "Pay into your school’s Paybill with your child’s admission number as the account. You get a receipt straight away, and you can ask for your balance on WhatsApp whenever you need it. There’s nothing to download.",
    primary: { label: "How to pay", href: "/for-parents/#pay" },
    secondary: { label: "Check your balance", href: "/for-parents/#whatsapp" },
    image: "/images/parent",
    alt: "A mother checking her phone at the school gate while her two children hug her",
  },
} as const;

type Key = keyof typeof audiences;

export function Hero() {
  const [who, setWho] = useState<Key>("schools");
  const a = audiences[who];

  return (
    <FullHero
      image={
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={a.image}
          src={`${a.image}-800.webp`}
          srcSet={`${a.image}-800.webp 800w, ${a.image}-${who === "schools" ? 1536 : 1024}.webp ${who === "schools" ? 1536 : 1024}w`}
          sizes="100vw"
          alt={a.alt}
          className={`absolute inset-0 size-full object-cover ${who === "parents" ? "object-[60%_30%]" : "object-[50%_45%]"}`}
          fetchPriority="high"
        />
      }
      top={
        <div role="tablist" aria-label="Choose your view" className="inline-flex self-start rounded-full bg-navy-950/40 p-1 ring-1 ring-gold-200/25 backdrop-blur-sm">
          {(Object.keys(audiences) as Key[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={who === k}
              onClick={() => setWho(k)}
              className={`h-9 rounded-full px-4 text-sm font-medium transition-colors ${who === k ? "bg-gold-200 text-navy-950" : "text-gold-200 hover:text-cream-50"}`}
            >
              {audiences[k].label}
            </button>
          ))}
        </div>
      }
    >
      <div key={who}>
        <HeroText
          eyebrow={who === "schools" ? "School fees, without the paperwork" : "For parents and guardians"}
          title={a.title}
          intro={a.body}
          actions={
            <>
              <Button href={a.primary.href}>{a.primary.label}</Button>
              <Button href={a.secondary.href} variant="outline">
                {a.secondary.label}
              </Button>
            </>
          }
        />
      </div>
    </FullHero>
  );
}
