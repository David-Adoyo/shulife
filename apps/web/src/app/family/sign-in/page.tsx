import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { getParent } from "@/lib/parent";
import { sendSignInLink } from "../actions";
import { F, type FLang } from "../strings";

export const metadata: Metadata = { title: "Parent sign-in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ParentSignIn({ searchParams }: { searchParams: Promise<{ lang?: string; sent?: string; error?: string }> }) {
  const q = await searchParams;
  const lang: FLang = q.lang === "sw" ? "sw" : "en";
  const t = F[lang];
  if (await getParent()) redirect(`/family/?lang=${lang}`);
  const err = q.error === "email" ? t.errEmail : q.error === "busy" ? t.errBusy : q.error === "link" ? t.errLink : q.error === "offline" ? t.errOffline : null;
  return (
    <main className="min-h-screen bg-cream-50 px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="flex items-center justify-between">
          <a href="/" aria-label="Shulife home">
            <Wordmark size="sm" />
          </a>
          <a href={`?lang=${lang === "sw" ? "en" : "sw"}`} className="text-sm font-semibold text-navy-900 underline">
            {t.lang}
          </a>
        </div>
        <h1 className="mt-12 text-3xl font-bold tracking-tight text-navy-900">{t.signInTitle}</h1>
        <p className="mt-3 text-ink-600">{t.signInBody}</p>
        {q.sent ? (
          <p role="status" className="mt-8 rounded-xl bg-paid/10 p-4 text-navy-900">
            {t.sent}
          </p>
        ) : (
          <form action={sendSignInLink} className="mt-8 space-y-3">
            <input type="hidden" name="lang" value={lang} />
            {err && <p className="rounded-lg bg-due/10 p-3 text-sm text-due">{err}</p>}
            <label className="block text-sm font-semibold text-navy-900">
              {t.email}
              <input name="email" type="email" required autoComplete="email" inputMode="email" className="mt-1 block h-12 w-full rounded-xl border border-cream-200 bg-white px-4 text-base font-normal" />
            </label>
            <button className="h-12 w-full rounded-full bg-navy-900 font-semibold text-cream-50">{t.sendLink}</button>
          </form>
        )}
        <p className="mt-8 text-sm text-ink-600">{t.stillLink}</p>
      </div>
    </main>
  );
}
