"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Wordmark } from "./brand";
import { Icon } from "./icons";

type Link = { label: string; href: string; note?: string };
type Menu = { id: string; label: string; heading: string; intro: string; columns: { title: string; links: Link[] }[]; footer: Link[] };

const menus: Menu[] = [
  {
    id: "platform",
    label: "Platform",
    heading: "One place for everything the school shares with families",
    intro: "Notices, dates, questions, results, attendance, documents and fees. Each family sees only their own children.",
    columns: [
      {
        title: "Talk to families",
        links: [
          { label: "Notices and announcements", href: "/features/#communication", note: "To a class, a route or the whole school" },
          { label: "Calendar and replies", href: "/features/#calendar", note: "Parents answer Yes, No or Maybe" },
          { label: "Questions from parents", href: "/features/#enquiries", note: "One queue, answered by staff" },
        ],
      },
      {
        title: "Learning",
        links: [
          { label: "Results and approvals", href: "/features/#academics", note: "Published only after the head approves" },
          { label: "Daily attendance", href: "/features/#attendance" },
          { label: "Private learner documents", href: "/features/#documents", note: "One sheet in, one row per family out" },
        ],
      },
      {
        title: "Fees",
        links: [
          { label: "M-Pesa and bank matching", href: "/features/#fees", note: "Including wrong account numbers" },
          { label: "Sibling splits and receipts", href: "/for-bursars/#siblings" },
          { label: "Approvals for money changes", href: "/features/#approvals" },
        ],
      },
    ],
    footer: [
      { label: "How it works", href: "/how-it-works/" },
      { label: "All features", href: "/features/" },
      { label: "Security", href: "/security/" },
    ],
  },
  {
    id: "roles",
    label: "Who it’s for",
    heading: "Built around the people in a school",
    intro: "Every role gets its own view, with only the information that role needs.",
    columns: [
      {
        title: "School leaders",
        links: [
          { label: "Directors and owners", href: "/for-directors/", note: "The whole school on one screen" },
          { label: "Head teachers", href: "/for-directors/#academics", note: "Approve notices and results" },
        ],
      },
      {
        title: "Staff",
        links: [
          { label: "Teachers", href: "/for-teachers/", note: "Marks, registers and class notices" },
          { label: "Bursars and accounts", href: "/for-bursars/", note: "Matching, statements, approvals" },
          { label: "Front office", href: "/features/#staff" },
        ],
      },
      {
        title: "Families",
        links: [
          { label: "Parents and guardians", href: "/for-parents/", note: "Everything for your children, one page" },
          { label: "Msaada kwa Kiswahili", href: "/for-parents/?lang=sw" },
        ],
      },
    ],
    footer: [
      { label: "Parent sign-in", href: "/family/sign-in/" },
      { label: "Parent questions", href: "/help/#parents" },
    ],
  },
];

const simpleLinks: Link[] = [
  { label: "Pricing", href: "/pricing/" },
  { label: "Resources", href: "/resources/" },
  { label: "Help", href: "/help/" },
];

const fullHeroPages = new Set(["/", "/about", "/book-demo", "/features", "/for-bursars", "/for-directors", "/for-parents", "/for-teachers", "/help", "/how-it-works", "/pricing", "/resources", "/security"]);

export function Header() {
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const path = (usePathname() || "/").replace(/\/+$/, "") || "/";
  const home = fullHeroPages.has(path);
  // On pages with a full-screen photo hero the bar sits over the photo until the page scrolls.
  const over = home && !scrolled && !open && !mobile;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobile ? "hidden" : "";
  }, [mobile]);

  const enter = (id: string) => {
    window.clearTimeout(closeTimer.current);
    setOpen(id);
  };
  const leave = () => {
    closeTimer.current = window.setTimeout(() => setOpen(null), 140);
  };

  const active = menus.find((m) => m.id === open);

  return (
    <header
      className={`${home ? "fixed inset-x-0" : "sticky"} top-0 z-50 transition-[background,box-shadow] duration-300 ${
        over ? "bg-transparent" : scrolled || open ? "bg-cream-50/95 shadow-[0_1px_0_rgb(20_32_74/0.08)] backdrop-blur-md" : "bg-cream-50"
      }`}
      onMouseLeave={leave}
    >
      <div className="mx-auto flex h-[72px] w-full max-w-[1520px] items-center gap-6 px-5 sm:px-8 lg:px-10">
        <a href="/" className="shrink-0" aria-label="Shulife home">
          <Wordmark size="md" tone={over ? "cream" : "navy"} className="max-sm:h-6" />
        </a>

        <nav aria-label="Main" className={`ml-auto hidden items-center gap-0.5 rounded-full p-1 lg:flex ${over ? "bg-navy-950/35 ring-1 ring-gold-200/20 backdrop-blur-md" : "bg-cream-100"}`}>
          {menus.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-expanded={open === m.id}
              aria-controls={`menu-${m.id}`}
              onMouseEnter={() => enter(m.id)}
              onClick={() => setOpen(open === m.id ? null : m.id)}
              className={`inline-flex h-10 items-center gap-1 rounded-full px-4 text-[0.92rem] font-medium transition-colors ${
                open === m.id ? "bg-navy-900 text-cream-50" : over ? "text-gold-200 hover:bg-gold-200/15" : "text-navy-900 hover:bg-cream-200"
              }`}
            >
              {m.label}
              <Icon.Chevron className={`size-4 transition-transform ${open === m.id ? "rotate-180" : ""}`} />
            </button>
          ))}
          {simpleLinks.map((l) => (
            <a
              key={l.label}
              href={l.href}
              onMouseEnter={() => setOpen(null)}
              className={`inline-flex h-10 items-center rounded-full px-4 text-[0.92rem] font-medium transition-colors ${over ? "text-gold-200 hover:bg-gold-200/15" : "text-navy-900 hover:bg-cream-200"}`}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <a href="/login/" className={`inline-flex h-12 items-center rounded-full px-4 text-[0.92rem] font-medium underline-offset-4 hover:underline ${over ? "text-gold-200" : "text-navy-900"}`}>
            Log in
          </a>
          <a
            href="/book-demo/"
            className="group inline-flex h-12 items-center gap-3 rounded-full bg-gold-200 px-5 text-[0.95rem] font-semibold text-navy-950 transition hover:bg-gold-300"
          >
            <span aria-hidden className="size-2 rounded-full bg-navy-900 transition-transform group-hover:scale-150" />
            Book a demo
          </a>
        </div>

        <button
          type="button"
          className={`ml-auto inline-flex size-11 items-center justify-center rounded-full lg:hidden ${over ? "bg-navy-950/35 text-gold-200 backdrop-blur-md" : "text-navy-900 hover:bg-navy-50"}`}
          aria-label={mobile ? "Close menu" : "Open menu"}
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <Icon.Close className="size-6" /> : <Icon.Menu className="size-6" />}
        </button>
      </div>

      {/* Desktop mega menu */}
      {active && (
        <div
          id={`menu-${active.id}`}
          className="absolute inset-x-0 top-full hidden border-t border-navy-900/5 bg-cream-50 shadow-[0_30px_60px_-20px_rgb(9_15_36/0.25)] lg:block"
          onMouseEnter={() => enter(active.id)}
        >
          <div className="mx-auto grid max-w-[1520px] grid-cols-[1.1fr_2.4fr] gap-12 px-10 py-10">
            <div className="rounded-[30px] bg-gold-200 p-8 text-navy-950">
              <p className="font-display text-3xl">{active.heading}</p>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-navy-900/80">{active.intro}</p>
              <div className="mt-6 flex flex-col gap-2">
                {active.footer.map((l) => (
                  <a key={l.label} href={l.href} onClick={() => setOpen(null)} className="group inline-flex items-center gap-3 font-mono text-[0.8rem] uppercase tracking-[0.04em] text-navy-950 underline underline-offset-[5px]">
                    <span aria-hidden className="size-2.5 rounded-full bg-navy-900 transition-transform group-hover:scale-125" />
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-8">
              {active.columns.map((c) => (
                <div key={c.title}>
                  <p className="mb-4 font-mono text-[0.75rem] uppercase tracking-[0.06em] text-gold-700">{c.title}</p>
                  <ul className="space-y-1">
                    {c.links.map((l) => (
                      <li key={l.label}>
                        <a href={l.href} onClick={() => setOpen(null)} className="block rounded-xl px-3 py-2.5 -mx-3 transition-colors hover:bg-cream-100">
                          <span className="block font-semibold text-navy-900">{l.label}</span>
                          {l.note && <span className="block text-sm text-ink-600">{l.note}</span>}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile menu */}
      {mobile && (
        <div className="fixed inset-x-0 bottom-0 top-[72px] overflow-y-auto bg-cream-50 px-5 pb-10 pt-2 sm:px-8 lg:hidden">
          {menus.map((m) => (
            <details key={m.id} className="group border-b border-navy-900/10">
              <summary className="flex h-16 cursor-pointer list-none items-center justify-between text-lg font-semibold text-navy-900">
                {m.label}
                <Icon.Chevron className="size-5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-6 pb-6">
                {m.columns.map((c) => (
                  <div key={c.title}>
                    <p className="mb-2 text-sm font-semibold text-gold-700">{c.title}</p>
                    {c.links.map((l) => (
                      <a key={l.label} href={l.href} onClick={() => setMobile(false)} className="block py-2 text-navy-900">
                        {l.label}
                      </a>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          ))}
          {simpleLinks.map((l) => (
            <a key={l.label} href={l.href} onClick={() => setMobile(false)} className="flex h-16 items-center border-b border-navy-900/10 text-lg font-semibold text-navy-900">
              {l.label}
            </a>
          ))}
          <div className="mt-8 grid gap-3">
            <a href="/book-demo/" onClick={() => setMobile(false)} className="inline-flex h-12 items-center justify-center gap-3 rounded-full bg-gold-200 font-semibold text-navy-950">
              <span aria-hidden className="size-2 rounded-full bg-navy-900" />
              Book a demo
            </a>
            <a href="/login/" onClick={() => setMobile(false)} className="inline-flex h-12 items-center justify-center rounded-full border border-navy-900/25 font-semibold text-navy-900">
              Log in
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
