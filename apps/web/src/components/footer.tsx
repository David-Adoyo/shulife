import { site } from "@/lib/site";
import { Mark, Wordmark } from "./brand";

const columns = [
  { title: "Schools", links: [["How it works", "/how-it-works/"], ["Features", "/features/"], ["For directors", "/for-directors/"], ["For bursars", "/for-bursars/"], ["Pricing", "/pricing/"]] },
  { title: "Parents", links: [["How to pay", "/for-parents/#pay"], ["Balance on WhatsApp", "/for-parents/#whatsapp"], ["Payment plans", "/for-parents/#plans"], ["Msaada kwa Kiswahili", "/for-parents/?lang=sw"]] },
  { title: "Company", links: [["About", "/about/"], ["Security", "/security/"], ["Resources", "/resources/"], ["Book a demo", "/book-demo/"]] },
  { title: "Help", links: [["Help centre", "/help/"], ["Contact", "/help/#contact"], ["Log in", "/login/"]] },
];

export function Footer() {
  const contacts = [
    site.supportPhone && { label: site.supportPhone, href: `tel:${site.supportPhone}` },
    site.supportEmail && { label: site.supportEmail, href: `mailto:${site.supportEmail}` },
    site.supportWhatsapp && { label: `WhatsApp ${site.supportWhatsapp}`, href: `https://wa.me/${site.supportWhatsapp.replace(/\D/g, "")}` },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <footer className="mt-24 bg-gold-200 text-navy-950 sm:mt-32">
      <div className="mx-auto w-full max-w-[1520px] px-5 py-14 sm:px-10 sm:py-16 lg:px-16">
        <div className="grid gap-12 lg:grid-cols-[1fr_3fr_auto]">
          <div>
            <a href="/" aria-label="Shulife home" className="inline-block">
              <Mark className="h-14 w-auto" />
            </a>
            {contacts.length > 0 && (
              <ul className="mt-8 space-y-2 text-sm">
                {contacts.map((c) => (
                  <li key={c.href}>
                    <a href={c.href} className="hover:underline">
                      {c.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            {columns.map((c) => (
              <div key={c.title}>
                <p className="text-[0.95rem] font-bold">{c.title}</p>
                <ul className="mt-5 space-y-2.5">
                  {c.links.map(([label, href]) => (
                    <li key={label}>
                      <a href={href} className="text-[0.95rem] text-navy-900 underline-offset-4 hover:underline">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="lg:text-right">
            <Wordmark size="lg" />
          </div>
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-navy-900/15 pt-8 text-sm">
          <p className="font-mono text-[0.75rem] uppercase tracking-[0.06em]">Kenya · English | Kiswahili</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li><a href="/legal/privacy/" className="hover:underline">Privacy</a></li>
            <li><a href="/legal/terms/" className="hover:underline">Terms</a></li>
            <li><a href="/legal/dpa/" className="hover:underline">Data processing</a></li>
            <li><a href="/security/" className="hover:underline">Security</a></li>
          </ul>
        </div>
        <div className="mt-6 flex flex-wrap justify-between gap-4 text-xs text-navy-900/70">
          <p>© {new Date().getFullYear()} Shulife</p>
          {site.odpcRegNo && <p>Registered with the ODPC · {site.odpcRegNo}</p>}
        </div>
      </div>
    </footer>
  );
}
