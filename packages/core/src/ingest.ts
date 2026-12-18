import { kes, type Cents } from "./money";
import { parseCsv } from "./importer";
import { fromNairobi } from "./time";

/**
 * Payment ingestion (§7.2). Every source becomes the same normalised payment,
 * then flows through matching → allocation → receipt. Idempotent on
 * (org_id, provider_ref): a duplicate callback is acknowledged and ignored.
 */

export type Channel = "c2b" | "stk" | "ratiba" | "bank_import" | "cash" | "cheque" | "bank_slip";

export type NormalisedPayment = {
  providerRef: string;
  amount: Cents;
  billRef: string | null;
  msisdn: string | null; // plain or provider-hashed
  payerName: string | null;
  paidAt: string; // ISO instant
  channel: Channel;
  shortcode?: string;
};

/** Daraja C2B confirmation body. */
export type DarajaC2B = {
  TransactionType?: string;
  TransID: string;
  TransTime: string; // yyyyMMddHHmmss, Nairobi time
  TransAmount: string | number;
  BusinessShortCode: string;
  BillRefNumber?: string;
  InvoiceNumber?: string;
  OrgAccountBalance?: string;
  MSISDN?: string;
  FirstName?: string;
  MiddleName?: string;
  LastName?: string;
};

export function parseDarajaC2B(body: DarajaC2B): NormalisedPayment {
  if (!body?.TransID || !body.TransTime || body.TransAmount === undefined) throw new Error("Not a C2B confirmation");
  const t = body.TransTime;
  const paidAt = fromNairobi(+t.slice(0, 4), +t.slice(4, 6), +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12)).toISOString();
  const name = [body.FirstName, body.MiddleName, body.LastName].filter(Boolean).join(" ").trim() || null;
  return { providerRef: body.TransID, amount: kes(String(body.TransAmount)), billRef: body.BillRefNumber?.trim() || null, msisdn: body.MSISDN ?? null, payerName: name, paidAt, channel: "c2b", shortcode: body.BusinessShortCode };
}

/** The validation URL accepts all payments (§7.2) — never reject a parent's money. */
export const C2B_VALIDATION_RESPONSE = { ResultCode: 0, ResultDesc: "Accepted" } as const;
export const C2B_CONFIRMATION_RESPONSE = { ResultCode: 0, ResultDesc: "Success" } as const;

/** STK Push callback → normalised payment, or null when the parent cancelled / it failed. */
export function parseStkCallback(body: { Body?: { stkCallback?: { ResultCode: number; ResultDesc: string; CheckoutRequestID: string; CallbackMetadata?: { Item: { Name: string; Value?: string | number }[] } } } }) {
  const cb = body?.Body?.stkCallback;
  if (!cb) throw new Error("Not an STK callback");
  if (cb.ResultCode !== 0) return { checkoutRequestId: cb.CheckoutRequestID, ok: false as const, reason: cb.ResultDesc };
  const item = (n: string) => cb.CallbackMetadata?.Item.find((i) => i.Name === n)?.Value;
  const t = String(item("TransactionDate"));
  const paidAt = fromNairobi(+t.slice(0, 4), +t.slice(4, 6), +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12)).toISOString();
  return {
    checkoutRequestId: cb.CheckoutRequestID,
    ok: true as const,
    payment: { providerRef: String(item("MpesaReceiptNumber")), amount: kes(String(item("Amount"))), billRef: null, msisdn: String(item("PhoneNumber") ?? ""), payerName: null, paidAt, channel: "stk" as const },
  };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/**
 * Dates as Kenyan bank exports write them: 18/12/2026, 18-12-2026, 18 Dec 2026, 18-Dec-26 or
 * ISO. Day first, never month first. A date without a time is taken as noon in Nairobi.
 */
export function parseBankDate(raw: string): Date | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  let y: number, m: number, d: number;
  let hit = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[A-Za-z]*[\s/-](\d{2,4})/))) [d, m, y] = [Number(hit[1]), MONTHS.indexOf(hit[2].toLowerCase()) + 1, Number(hit[3])];
  else return null;
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const out = new Date(Date.UTC(y, m - 1, d, 9)); // 12:00 in Nairobi (UTC+3)
  return out.getUTCDate() === d ? out : null;
}

/** Guess which column is which in a bank statement, and where the header row is. */
export function guessBankColumns(rows: string[][]) {
  const find = (r: string[], re: RegExp) => r.findIndex((c) => re.test(c.trim()));
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const r = rows[i];
    const date = find(r, /^(value\s*)?date|^(transaction|trans|txn|posting|book(ing)?)\s*date/i);
    const credit = find(r, /^(credit|credits|cr|deposit|deposits|money\s*in|paid\s*in|amount\s*in|credit\s*amount)\b/i);
    if (date >= 0 && credit >= 0) {
      return {
        headerRow: i, date, credit,
        reference: find(r, /ref|transaction\s*(id|no|code)|tran\s*id|cheque|receipt/i),
        description: find(r, /desc|narrat|detail|particular|remark|memo|account\s*ref|bill\s*ref/i),
        payer: find(r, /payer|depositor|sender|from|customer\s*name|^name$/i),
      };
    }
  }
  return null;
}

export type BankMapping = { date: number; reference: number; description: number; credit: number; payer?: number; headerRow?: number };

/** Generic bank statement import with a column mapping; dedupes by bank reference. */
export function parseBankCsv(text: string, mapping: BankMapping, existingRefs: Set<string> = new Set()) {
  return parseBankRows(parseCsv(text), mapping, existingRefs);
}

/** The same, for a table already read from a spreadsheet. */
export function parseBankRows(table: string[][], mapping: BankMapping, existingRefs: Set<string> = new Set()) {
  const rows = table.slice(mapping.headerRow ?? 0);
  const out: NormalisedPayment[] = [];
  const duplicates: string[] = [];
  const errors: { row: number; message: string }[] = [];
  rows.slice(1).forEach((r, i) => {
    const ref = (r[mapping.reference] ?? "").trim();
    const creditRaw = (r[mapping.credit] ?? "").replace(/[^\d.]/g, "");
    if (!creditRaw || !(Number(creditRaw) > 0)) return; // debits, zero credits and blank lines are ignored
    if (!ref) {
      errors.push({ row: i + 2 + (mapping.headerRow ?? 0), message: "Missing bank reference" });
      return;
    }
    if (existingRefs.has(ref) || out.some((p) => p.providerRef === ref)) {
      duplicates.push(ref);
      return;
    }
    const date = parseBankDate(r[mapping.date] ?? "");
    if (!date) {
      errors.push({ row: i + 2 + (mapping.headerRow ?? 0), message: `Unreadable date “${r[mapping.date]}”` });
      return;
    }
    out.push({ providerRef: ref, amount: kes(creditRaw), billRef: (r[mapping.description] ?? "").trim() || null, msisdn: null, payerName: mapping.payer !== undefined ? (r[mapping.payer] ?? "").trim() || null : null, paidAt: date.toISOString(), channel: "bank_import" });
  });
  return { payments: out, duplicates, errors };
}

/**
 * Idempotent ingestion step. `seen` is backed by the unique (org_id, provider_ref)
 * index in Postgres; here it is any set-like store.
 */
export function ingestOnce<T extends { providerRef: string }>(p: T, seen: { has(ref: string): boolean; add(ref: string): unknown }): { status: "new"; payment: T } | { status: "duplicate" } {
  if (seen.has(p.providerRef)) return { status: "duplicate" };
  seen.add(p.providerRef);
  return { status: "new", payment: p };
}
