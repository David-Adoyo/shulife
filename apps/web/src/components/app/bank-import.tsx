"use client";

import { useActionState } from "react";
import { importBankStatement, previewBankImport, type BankPreview } from "@/app/(app)/app/payments/import/actions";

const LABELS = { date: "Date", reference: "Bank reference", credit: "Money in", description: "Narrative / account", payer: "Payer name" } as const;
const ksh = (c: number) => `KSh ${(c / 100).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

export function BankImport({ campuses, defaultCampus }: { campuses: { id: string; name: string }[]; defaultCampus: string }) {
  const [state, action, pending] = useActionState<BankPreview | null, FormData>(previewBankImport, null);
  const auto = state?.rows?.filter((r) => r.outcome === "auto").length ?? 0;
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-3">
        <label className="block text-sm font-semibold text-navy-900" htmlFor="file">
          The statement from your bank
        </label>
        <input id="file" type="file" name="file" accept=".csv,.xlsx,.txt,.pdf" className="block w-full max-w-full text-sm" />
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-600">Or paste it</summary>
          <textarea name="text" rows={7} className="mt-2 w-full rounded-lg border border-cream-200 p-3 font-mono text-xs" placeholder="Date,Narrative,Reference,Money out,Money in" />
        </details>
        {state?.header && state.header.length > 0 && (
          <fieldset className="grid gap-3 rounded-xl border border-cream-200 p-4 sm:grid-cols-3">
            <legend className="px-1 text-sm font-semibold text-navy-900">Columns</legend>
            {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((f) => (
              <label key={f} className="text-sm">
                <span className="block text-ink-600">{LABELS[f]}</span>
                <select name={`col_${f}`} defaultValue={String(state.mapping?.[f] ?? -1)} key={`${f}-${state.mapping?.[f]}`} className="mt-1 w-full rounded-lg border border-cream-200 bg-white px-2 py-1.5">
                  <option value="-1">{f === "payer" || f === "description" ? "Not in this file" : "Choose…"}</option>
                  {state.header!.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        )}
        <button disabled={pending} className="rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-cream-50 disabled:opacity-60">
          {pending ? "Reading…" : state?.rows ? "Check again" : "Check the statement"}
        </button>
        <p className="text-xs text-ink-600">Nothing is saved until you press Import. Money paid out, and lines already imported, are skipped.</p>
      </form>

      <div aria-live="polite">
        {state?.error && <p className="rounded-xl bg-due/10 p-4 text-sm text-due">{state.error}</p>}
        {state?.rows && (
          <div className="space-y-4">
            <p className="rounded-xl bg-cream-100 p-4 text-sm text-navy-900">
              <b>{state.rows.length}</b> payments in. <b>{auto}</b> match a family and will be receipted; <b>{state.rows.length - auto}</b> go to the review queue.
              {state.duplicates && state.duplicates.length > 0 && <> {state.duplicates.length} already imported, skipped.</>}
            </p>
            {state.errors && state.errors.length > 0 && (
              <ul className="space-y-1 text-sm text-partial">
                {state.errors.map((e, i) => (
                  <li key={i}>
                    Line {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
            {state.rows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs text-ink-600">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Reference</th>
                      <th className="py-2 pr-3 font-medium">Narrative</th>
                      <th className="py-2 pr-3 text-right font-medium">Amount</th>
                      <th className="py-2 font-medium">Goes to</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.rows.map((r) => (
                      <tr key={r.ref} className="border-t border-cream-200">
                        <td className="py-2 pr-3 whitespace-nowrap">{day(r.date)}</td>
                        <td className="py-2 pr-3 font-mono text-xs">{r.ref}</td>
                        <td className="py-2 pr-3">{r.description ?? "—"}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">{ksh(r.amount)}</td>
                        <td className="py-2">{r.family ?? <span className="text-partial">Review queue</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {state.rows.length > 0 && (
              <form action={importBankStatement} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="compact" value={state.compact} />
                {campuses.length > 1 && (
                  <label className="text-sm">
                    <span className="block text-ink-600">Account belongs to</span>
                    <select name="campusId" defaultValue={defaultCampus} className="mt-1 rounded-lg border border-cream-200 bg-white px-2 py-1.5">
                      {campuses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {campuses.length === 1 && <input type="hidden" name="campusId" value={campuses[0].id} />}
                <button className="rounded-full bg-paid px-5 py-2.5 text-sm font-semibold text-white">Import {state.rows.length} payments</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
