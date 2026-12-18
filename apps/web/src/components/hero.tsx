"use client";

import { useState } from "react";
import { Button } from "./ui";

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
    <section id="top" className="pt-2">
      <div className="mx-auto w-full max-w-[1520px] px-3 sm:px-6">
        <div className="relative min-h-[620px] overflow-hidden rounded-[22px] bg-navy-900 sm:min-h-[700px] sm:rounded-[30px] lg:min-h-[min(820px,calc(100svh-90px))]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={a.image}
            src={`${a.image}-800.webp`}
            srcSet={`${a.image}-800.webp 800w, ${a.image}-${who === "schools" ? 1536 : 1024}.webp ${who === "schools" ? 1536 : 1024}w`}
            sizes="100vw"
            alt={a.alt}
            className={`absolute inset-0 size-full object-cover ${who === "parents" ? "object-[60%_30%]" : "object-[50%_45%]"}`}
            fetchPriority="high"
          />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-navy-950/85 via-navy-950/40 to-navy-950/0" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy-950/70 via-transparent to-navy-950/20" />

          <div className="on-photo relative flex min-h-[inherit] flex-col px-6 pb-24 pt-6 sm:px-12 sm:pt-8 lg:px-16 lg:pb-28">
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

            <div key={who} className="mt-auto max-w-2xl pt-24">
              <p className="mb-5 font-mono text-[0.75rem] uppercase tracking-[0.06em] text-gold-200">
                {who === "schools" ? "School fees, without the paperwork" : "For parents and guardians"}
              </p>
              <h1 className="font-display text-[2.5rem] font-medium leading-[1.04] text-gold-200 sm:text-6xl lg:text-[4.6rem]">{a.title}</h1>
              <p className="mt-6 max-w-[36rem] text-lg leading-relaxed text-gold-200/90 sm:text-xl">{a.body}</p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button href={a.primary.href}>{a.primary.label}</Button>
                <Button href={a.secondary.href} variant="outline">
                  {a.secondary.label}
                </Button>
              </div>
            </div>
          </div>

          <span aria-hidden className="absolute bottom-0 right-0 flex size-[72px] items-center justify-center rounded-tl-[22px] bg-cream-50 sm:size-[104px] sm:rounded-tl-[30px]">
            <span className="size-[56px] rounded-full bg-gold-200 sm:size-[84px]" />
          </span>
        </div>
      </div>
    </section>
  );
}

export function Ring({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-gold-400)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
    </svg>
  );
}

export function SplitBar({ className = "" }: { className?: string }) {
  const parts = [
    { name: "Amani", pct: 40, cls: "bg-navy-900" },
    { name: "Zawadi", pct: 35, cls: "bg-gold-400" },
    { name: "Baraka", pct: 25, cls: "bg-navy-600" },
  ];
  return (
    <div className={className}>
      <div className="flex h-2.5 overflow-hidden rounded-full">
        {parts.map((p) => (
          <span key={p.name} className={p.cls} style={{ width: `${p.pct}%` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[0.7rem] font-medium text-ink-600">
        {parts.map((p) => (
          <span key={p.name} className="inline-flex items-center gap-1">
            <span className={`size-2 rounded-full ${p.cls}`} />
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}
