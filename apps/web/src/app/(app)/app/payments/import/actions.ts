"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { guessBankColumns, matchPayment, parseBankRows, parseCsv, type BankMapping } from "@shulife/core";
import { directory, ingest, type Payment } from "@shulife/demo";
import { extractTable, persistIngest } from "@shulife/db";
import { can, getSession } from "@/lib/session";
import { school, withDb, writeStep } from "@/lib/db";

const FIELDS = ["date", "reference", "description", "credit", "payer"] as const;
type Field = (typeof FIELDS)[number];

export type BankPreview = {
  error?: string;
  header?: string[];
  mapping?: Record<Field, number>;
  /** Only the mapped columns, so the confirm step re-reads exactly what was previewed. */
  compact?: string;
  rows?: { ref: string; date: string; amount: number; description: string | null; payer: string | null; outcome: "auto" | "review"; family: string | null }[];
  duplicates?: string[];
  errors?: { row: number; message: string }[];
  ignored?: number;
};

function readMapping(form: FormData, guess: Record<Field, number> | null): BankMapping | null {
  const pick = (f: Field) => {
    const v = form.get(`col_${f}`);
    if (v !== null && v !== "") return Number(v);
    return guess ? guess[f] : -1;
  };
  const m = { date: pick("date"), reference: pick("reference"), description: pick("description"), credit: pick("credit"), payer: pick("payer") };
  if (m.date < 0 || m.reference < 0 || m.credit < 0) return null;
  return { ...m, payer: m.payer >= 0 ? m.payer : undefined, description: m.description >= 0 ? m.description : m.reference };
}

export async function previewBankImport(_: BankPreview | null, form: FormData): Promise<BankPreview> {
  const session = await getSession();
  if (!can.manualReceipt(session.role)) return { error: "Only the director or bursar can import bank statements." };
  let table: string[][];
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    const x = await extractTable(file.name, new Uint8Array(await file.arrayBuffer()));
    if (!x.ok) return { error: x.error };
    table = x.table;
  } else {
    const text = String(form.get("text") ?? "").trim();
    if (!text) return { error: "Paste the statement, or choose the file your bank gave you." };
    table = parseCsv(text);
  }
  const g = guessBankColumns(table);
  const headerRow = Number(form.get("headerRow") ?? "") || g?.headerRow || 0;
  const header = table[headerRow] ?? [];
  const mapping = readMapping(form, g && { date: g.date, reference: g.reference, description: g.description, credit: g.credit, payer: g.payer });
  const shownMapping = (m: BankMapping | null) => ({ date: m?.date ?? -1, reference: m?.reference ?? -1, description: m?.description ?? -1, credit: m?.credit ?? -1, payer: m?.payer ?? -1 });
  if (!mapping) return { header, mapping: shownMapping(null), error: "Choose which columns hold the date, the bank reference and the money paid in." };

  const s = await school();
  const existing = new Set(s.payments.map((p) => p.providerRef));
  const parsed = parseBankRows(table, { ...mapping, headerRow }, existing);
  const dir = directory(s);
  const rows = parsed.payments.slice(0, 500).map((p) => {
    const r = matchPayment({ billRef: p.billRef, phoneHash: null, payerName: p.payerName, amount: p.amount }, dir, { autoThreshold: 90, minMargin: 15, familyPrefix: s.org.familyPrefix });
    const fam = r.decision === "auto" && r.best ? s.families.find((f) => f.id === r.best!.familyId) : null;
    return { ref: p.providerRef, date: p.paidAt, amount: p.amount, description: p.billRef, payer: p.payerName, outcome: fam ? ("auto" as const) : ("review" as const), family: fam ? `${fam.displayName} · ${fam.code}` : null };
  });
  const body = table.slice(headerRow + 1);
  const col = (r: string[], i: number | undefined) => (i === undefined || i < 0 ? "" : (r[i] ?? ""));
  const compact = JSON.stringify(body.map((r) => [col(r, mapping.date), col(r, mapping.reference), col(r, mapping.description), col(r, mapping.credit), col(r, mapping.payer)]));
  return {
    header,
    mapping: shownMapping(mapping),
    compact,
    rows,
    duplicates: parsed.duplicates,
    errors: parsed.errors.slice(0, 50),
    ignored: body.length - parsed.payments.length - parsed.duplicates.length - parsed.errors.length,
  };
}

export async function importBankStatement(form: FormData) {
  const session = await getSession();
  if (!can.manualReceipt(session.role)) throw new Error("Not allowed");
  let body: string[][];
  try {
    body = JSON.parse(String(form.get("compact") ?? "[]"));
    if (!Array.isArray(body) || body.length > 5000 || !body.every((r) => Array.isArray(r) && r.length === 5 && r.every((c) => typeof c === "string"))) throw new Error();
  } catch {
    redirect("/app/payments/import/?error=read");
  }
  const campusId = String(form.get("campusId") ?? "");
  const result = await writeStep(async (s) => {
    const campus = s.campuses.find((c) => c.id === campusId) ?? s.campuses.find((c) => c.id === session.campusId) ?? s.campuses[0];
    const term = s.terms.find((t) => t.status === "open");
    if (!term) throw new Error("There is no open term to record payments against.");
    const table = [["date", "ref", "desc", "credit", "payer"], ...body];
    const parsed = parseBankRows(table, { date: 0, reference: 1, description: 2, credit: 3, payer: 4 }, new Set(s.payments.map((p) => p.providerRef)));
    let auto = 0, review = 0, dup = parsed.duplicates.length;
    for (const n of parsed.payments) {
      const p: Payment = { id: crypto.randomUUID(), providerRef: n.providerRef, campusId: campus.id, amount: n.amount, billRef: n.billRef, phoneLast3: null, phoneHash: null, payerName: n.payerName, paidAt: n.paidAt, channel: "bank_import", matchStatus: "unmatched", matchKind: "—", confidence: null, familyId: null, learnerId: null, rule: null, split: [], credit: 0, receiptNo: null, verifyCode: null, termId: term.id, suggestions: [], receivedBy: session.name };
      const before = s.ledger.length;
      const r = ingest(s, p);
      const entries = s.ledger.slice(before);
      if (r === "duplicate") { dup++; continue; }
      const saved = await withDb((db) => persistIngest(db, s, p, entries));
      if (saved === "duplicate") { dup++; continue; }
      if (r === "auto") auto++; else review++;
    }
    return { auto, review, dup };
  });
  revalidatePath("/app", "layout");
  redirect(`/app/payments/?channel=bank_import&imported=${result.auto}&review=${result.review}&dup=${result.dup}`);
}
