"use client";

import { useEffect, useRef, useState } from "react";

type Step = { t: string; d: string };

/* Step circles that fill with cream, one after another, as they scroll up the screen.
 * Circles on the same row fill in turn as the row rises, so the sequence also reads on wide screens. */
export function FillCircles({ steps, label }: { steps: Step[]; label: string }) {
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  const [filled, setFilled] = useState<boolean[]>(() => steps.map(() => false));

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const els = refs.current;
      const tops = els.map((el) => (el ? el.getBoundingClientRect().top : Infinity));
      const next = els.map((el, i) => {
        if (!el) return false;
        // Position of this circle within its row (circles sharing roughly the same top).
        const inRow = tops.slice(0, i).filter((t) => Math.abs(t - tops[i]) < 4).length;
        return tops[i] < vh * (0.8 - inRow * 0.1);
      });
      setFilled((prev) => (prev.every((v, i) => v === next[i]) ? prev : next));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <ol className="grid grid-cols-1 justify-items-center gap-3 px-5 pb-14 pt-14 sm:grid-cols-2 sm:px-10 sm:pb-20 lg:px-16 xl:grid-cols-4 xl:gap-4">
      {steps.map((s, i) => (
        <li
          key={s.t}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="relative isolate flex aspect-square w-full max-w-[340px] flex-col items-center justify-center overflow-hidden rounded-full px-[14%] text-center ring-1 ring-inset ring-navy-900/15 xl:max-w-none"
        >
          <span
            aria-hidden
            className="absolute inset-0 -z-10 bg-cream-50 transition-[clip-path] duration-700 ease-out motion-reduce:transition-none"
            style={{ clipPath: filled[i] ? "inset(0 0 0 0)" : "inset(100% 0 0 0)" }}
          />
          <span className={`${label} text-gold-700`}>Step {i + 1}</span>
          <h3 className="mt-3 font-display text-2xl leading-tight text-navy-900 xl:text-[1.75rem]">{s.t}</h3>
          <p className="mt-3 text-[0.95rem] leading-snug text-ink-600">{s.d}</p>
        </li>
      ))}
    </ol>
  );
}
