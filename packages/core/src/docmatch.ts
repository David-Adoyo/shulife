import { normaliseAdmission } from "./reference";
import { nameSimilarity } from "./similarity";

/**
 * Document Intelligence (masterplan v3 §9): read a table taken from a school document,
 * work out which columns identify the learner, and match each row to the learner register.
 *
 * Matching order (§9.4):
 *  1. Exact admission number, which must belong to a learner in the selected grade/classes.
 *     A number that belongs to someone outside them, or whose name clearly disagrees, is a
 *     conflict for a person to resolve, never an automatic match.
 *  2. Learner name within the selected grade/classes: suggestions only (probable/ambiguous).
 *  3. Everything else is unmatched. Two rows pointing at one learner are both duplicates.
 * Only "exact" needs no review; every other status must be resolved or excluded by staff.
 */

export type ColumnRole = "admission" | "name" | "firstName" | "lastName" | "class" | "index" | "field";

const ROLE_PATTERNS: [ColumnRole, RegExp][] = [
  ["admission", /^(adm|admn|adm\.?\s*no\.?|admission(\s*(no\.?|number|num))?|reg(istration)?\.?\s*no\.?|upi|assessment\s*no\.?)$/i],
  ["firstName", /^(first\s*name|given\s*name|forename|other\s*names?)$/i],
  ["lastName", /^(surname|last\s*name|family\s*name)$/i],
  ["name", /^(name|names|full\s*names?|learner|learners?'?\s*names?|student|students?'?\s*names?|pupil|pupils?'?\s*names?|name\s*of\s*(learner|student|pupil))$/i],
  ["class", /^(class|stream|grade|form|grade\s*\/\s*class|class\s*\/\s*stream)$/i],
  ["index", /^(no\.?|#|s\/?n|sno|sr\.?\s*no\.?|serial|count)$/i],
];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Find the header row (within the first 15 rows) and each column's role. */
export function detectColumns(table: string[][]): { headerRow: number; headers: string[]; roles: ColumnRole[] } {
  const roleOf = (h: string): ColumnRole => ROLE_PATTERNS.find(([, re]) => re.test(clean(h)))?.[0] ?? "field";
  let headerRow = table.findIndex((r, i) => i < 15 && r.some((c) => { const role = roleOf(c); return role === "admission" || role === "name" || role === "lastName"; }));
  if (headerRow < 0) headerRow = Math.max(0, table.findIndex((r) => r.filter((c) => clean(c)).length >= 2));
  const width = Math.max(...table.map((r) => r.length), 0);
  const headers = Array.from({ length: width }, (_, i) => clean(table[headerRow]?.[i] ?? "") || `Column ${i + 1}`);
  const roles = headers.map(roleOf);
  return { headerRow, headers, roles };
}

export type DocRow = { rowNo: number; cells: string[]; admission: string | null; name: string | null; summary: boolean };

/** Data rows below the header, with the identifying values pulled out. Summary rows (Total, Mean…) are flagged. */
export function readRows(table: string[][], cols: { headerRow: number; roles: ColumnRole[] }): DocRow[] {
  const idx = (role: ColumnRole) => cols.roles.indexOf(role);
  const out: DocRow[] = [];
  table.forEach((r, i) => {
    if (i <= cols.headerRow) return;
    const cells = cols.roles.map((_, c) => clean(r[c] ?? ""));
    if (!cells.some(Boolean)) return;
    const adm = idx("admission") >= 0 ? cells[idx("admission")] : "";
    const name = idx("name") >= 0 ? cells[idx("name")] : [idx("firstName") >= 0 ? cells[idx("firstName")] : "", idx("lastName") >= 0 ? cells[idx("lastName")] : ""].filter(Boolean).join(" ");
    const head = cells.slice(0, 3).join(" ").toLowerCase();
    // A label such as "Class mean" often sits in the admission column, so only a value with a digit counts as a number.
    const summary = !/\d/.test(adm) && /\b(total|totals|mean|average|class mean|grand total|sum)\b/.test(head);
    out.push({ rowNo: i + 1, cells, admission: adm && !summary ? normaliseAdmission(adm) || null : null, name: summary ? null : name || null, summary });
  });
  return out;
}

export type RegisterLearner = { id: string; admission: string; firstName: string; lastName: string; gradeCode: string; streamId: string; label: string };
export type MatchStatus = "exact" | "probable" | "ambiguous" | "unmatched" | "duplicate" | "conflict" | "excluded";
export type RowMatch = { status: MatchStatus; learnerId: string | null; method: string; confidence: number; candidates: { learnerId: string; score: number; why: string }[]; note: string | null };

export const NEEDS_REVIEW: MatchStatus[] = ["probable", "ambiguous", "unmatched", "duplicate", "conflict"];

/**
 * Match rows to learners. `scope` is the grade and classes the document was uploaded for;
 * an empty stream list means every class in the grade.
 */
export function matchRows(rows: DocRow[], register: RegisterLearner[], scope: { gradeCode: string; streamIds: string[] }): RowMatch[] {
  const inScope = (l: RegisterLearner) => l.gradeCode === scope.gradeCode && (!scope.streamIds.length || scope.streamIds.includes(l.streamId));
  const byAdm = new Map<string, RegisterLearner[]>();
  for (const l of register) {
    const k = normaliseAdmission(l.admission);
    byAdm.set(k, [...(byAdm.get(k) ?? []), l]);
  }
  const scoped = register.filter(inScope);
  const full = (l: RegisterLearner) => `${l.firstName} ${l.lastName}`;

  const res: RowMatch[] = rows.map((r) => {
    if (r.summary) return { status: "excluded", learnerId: null, method: "summary_row", confidence: 1, candidates: [], note: "Looks like a total or average row" };
    let note: string | null = null;
    if (r.admission) {
      const hits = byAdm.get(r.admission) ?? [];
      const mine = hits.filter(inScope);
      if (mine.length === 1) {
        const l = mine[0];
        const sim = r.name ? nameSimilarity(r.name, full(l)) : 1;
        if (sim < 0.6)
          return { status: "conflict", learnerId: null, method: "admission_name_conflict", confidence: 0.4, candidates: [{ learnerId: l.id, score: sim, why: `Adm ${l.admission} is ${full(l)}` }], note: `The name “${r.name}” doesn’t match the register for adm ${l.admission}` };
        return { status: "exact", learnerId: l.id, method: "admission_number", confidence: 1, candidates: [], note: null };
      }
      if (hits.length) {
        return { status: "conflict", learnerId: null, method: "admission_out_of_scope", confidence: 0.3, candidates: hits.map((l) => ({ learnerId: l.id, score: 0, why: l.label })), note: `Adm ${r.admission} belongs to a learner outside the selected class (${hits.map((l) => l.label).join(", ")})` };
      }
      note = `Adm ${r.admission} isn’t in the register`;
    }
    if (!r.name) return { status: "unmatched", learnerId: null, method: "none", confidence: 0, candidates: [], note: note ?? "No admission number or name on this row" };
    const ranked = scoped.map((l) => ({ l, score: nameSimilarity(r.name!, full(l)) })).sort((a, b) => b.score - a.score);
    const [top, second] = ranked;
    const candidates = ranked.filter((x) => x.score >= 0.75).slice(0, 3).map((x) => ({ learnerId: x.l.id, score: Math.round(x.score * 100) / 100, why: `${full(x.l)} · ${x.l.label}` }));
    if (top && top.score >= 0.9 && (!second || top.score - second.score >= 0.08))
      return { status: "probable", learnerId: top.l.id, method: "name", confidence: Math.round(top.score * 100) / 100, candidates, note: note ?? "Matched on name only: please confirm" };
    if (candidates.length) return { status: "ambiguous", learnerId: null, method: "name", confidence: candidates[0].score, candidates, note: note ?? "Several learners have similar names" };
    return { status: "unmatched", learnerId: null, method: "none", confidence: 0, candidates: [], note: note ?? "No learner in the selected class matches this name" };
  });

  // The same learner on two rows: neither row is trusted until a person decides.
  const count = new Map<string, number>();
  for (const m of res) if (m.learnerId) count.set(m.learnerId, (count.get(m.learnerId) ?? 0) + 1);
  return res.map((m) => (m.learnerId && (count.get(m.learnerId) ?? 0) > 1 ? { ...m, status: "duplicate" as const, candidates: m.candidates.length ? m.candidates : [{ learnerId: m.learnerId, score: m.confidence, why: "Same learner as another row" }], learnerId: null, note: "This learner appears on more than one row" } : m));
}
