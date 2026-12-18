import type { ReactNode } from "react";

type BtnProps = {
  href: string;
  children: ReactNode;
  variant?: "gold" | "navy" | "outline" | "outline-cream" | "link";
  className?: string;
  arrow?: boolean;
};

const variants = {
  gold: "bg-gold-200 text-navy-950 hover:bg-gold-300",
  navy: "bg-navy-900 text-cream-50 hover:bg-navy-800",
  outline: "border border-navy-900/25 bg-cream-50 text-navy-900 hover:border-navy-900",
  "outline-cream": "border border-gold-200/60 text-gold-200 hover:bg-gold-200 hover:text-navy-950",
  link: "",
};

const dots = {
  gold: "bg-navy-900",
  navy: "bg-gold-200",
  outline: "bg-navy-900",
  "outline-cream": "bg-current",
  link: "",
};

/** Pill button with a leading dot. `arrow` is kept for older call sites: every button gets the dot. */
export function Button({ href, children, variant = "gold", className = "" }: BtnProps) {
  if (variant === "link") return <DotLink href={href} className={className}>{children}</DotLink>;
  return (
    <a
      href={href}
      data-variant={variant}
      className={`group inline-flex min-h-12 items-center justify-center gap-3 rounded-full px-6 text-[0.975rem] font-semibold transition duration-200 ${variants[variant]} ${className}`}
    >
      <span aria-hidden className={`size-2 rounded-full transition-transform duration-200 group-hover:scale-150 ${dots[variant]}`} />
      {children}
    </a>
  );
}

/** "● LINK TEXT": a dot followed by a small underlined uppercase label. */
export function DotLink({ href, children, className = "", tone = "navy" }: { href: string; children: ReactNode; className?: string; tone?: "navy" | "gold" }) {
  return (
    <a href={href} className={`group inline-flex items-center gap-4 ${tone === "gold" ? "text-gold-200" : "text-navy-900"} ${className}`}>
      <span aria-hidden className="size-3 shrink-0 rounded-full bg-current transition-transform duration-200 group-hover:scale-125" />
      <span className="font-mono text-[0.8rem] uppercase tracking-[0.04em] underline decoration-1 underline-offset-[5px] group-hover:decoration-2">{children}</span>
    </a>
  );
}

export function Eyebrow({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "cream" }) {
  return <p className={`mb-4 font-mono text-[0.75rem] uppercase tracking-[0.06em] ${tone === "gold" ? "text-gold-700" : "text-gold-200"}`}>{children}</p>;
}

export function Money({ amount, className = "" }: { amount: number; className?: string }) {
  return (
    <span className={`tabular whitespace-nowrap ${className}`}>
      <span className="mr-1 text-[0.7em] font-medium opacity-60">KSh</span>
      {Math.round(amount).toLocaleString("en-KE")}
    </span>
  );
}

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-12 ${className}`}>{children}</div>;
}

/** Wide rounded panel, inset from the page edge (the big cards of the layout). */
export function Panel({ children, className = "", outer = "" }: { children: ReactNode; className?: string; outer?: string }) {
  return (
    <div className={`mx-auto w-full max-w-[1520px] px-3 sm:px-6 ${outer}`}>
      <div className={`relative overflow-hidden rounded-[22px] sm:rounded-[30px] ${className}`}>{children}</div>
    </div>
  );
}

/** Two-column intro: large heading on the left, short text and a dot link on the right. */
export function Intro({
  title,
  children,
  link,
  eyebrow,
  tone = "light",
  className = "",
}: {
  title: ReactNode;
  children?: ReactNode;
  link?: { href: string; label: string };
  eyebrow?: string;
  tone?: "light" | "dark";
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <div className={`grid gap-8 lg:grid-cols-2 lg:gap-16 ${className}`}>
      <div>
        {eyebrow && <Eyebrow tone={dark ? "cream" : "gold"}>{eyebrow}</Eyebrow>}
        <h2 className={`font-display text-[2.2rem] leading-[1.08] sm:text-5xl ${dark ? "text-cream-50" : "text-navy-900"}`}>{title}</h2>
      </div>
      {(children || link) && (
        <div className="lg:pt-2">
          {children && <div className={`max-w-xl text-lg leading-relaxed ${dark ? "text-cream-100/80" : "text-ink-600"}`}>{children}</div>}
          {link && <DotLink href={link.href} tone={dark ? "gold" : "navy"} className="mt-6">{link.label}</DotLink>}
        </div>
      )}
    </div>
  );
}
