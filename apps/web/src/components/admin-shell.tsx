import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { signOut } from "@/app/login/actions";

const tabs = [
  ["/admin/", "Schools"],
  ["/admin/accounts/", "Accounts"],
  ["/admin/activity/", "Activity log"],
] as const;

export function AdminShell({ current, email, children }: { current: string; email?: string | null; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-cream-50">
      <header className="bg-navy-950 text-cream-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <Wordmark tone="cream" size="sm" />
            <span className="rounded-full bg-gold-300 px-2 py-0.5 text-xs font-bold text-navy-950">Admin</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-cream-100/70">
            {email && <span>{email}</span>}
            <form action={signOut}>
              <button className="rounded-full border border-cream-50/20 px-3 py-1 font-semibold text-cream-50 hover:bg-cream-50/10">Sign out</button>
            </form>
          </div>
        </div>
        <nav aria-label="Admin" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
          {tabs.map(([href, label]) => (
            <a
              key={href}
              href={href}
              aria-current={href === current ? "page" : undefined}
              className={`whitespace-nowrap rounded-t-xl px-4 py-2.5 text-sm font-semibold ${href === current ? "bg-cream-50 text-navy-900" : "text-cream-100/80 hover:text-cream-50"}`}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
