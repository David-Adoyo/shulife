import type pg from "pg";

/**
 * Closing a term and opening the next (§7.11). Unpaid fees are not moved: they stay on
 * their own lines as arrears, are shown as "balance brought forward" on statements and
 * are paid first. Family credit stays as credit and is applied when the new term is invoiced.
 * Enrolments (stream, boarding, route) and optional items carry over; at the start of a
 * new school year learners can move up a grade, and those in the school's top grade graduate.
 */
type Db = pg.PoolClient | pg.Client;

async function tx<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    const r = await fn();
    await db.query("commit");
    return r;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

export type NextTermInput = { year: number; number: number; opens: string; closes: string; due: string; promote: boolean; upliftPct: number };
export type NextTermResult = { termId: string; name: string; enrolled: number; promoted: number; graduated: number; feeRows: number };

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
/** Uplifted amount, rounded to the nearest KSh 10. */
export const uplift = (cents: number, pct: number) => (pct ? Math.round((cents * (1 + pct / 100)) / 1000) * 1000 : cents);

export async function currentTerm(db: Db, org: string) {
  const t = (await db.query(`select t.*, y.name as year_name from terms t join academic_years y on y.id = t.academic_year_id where t.org_id = $1 and t.status = 'open' order by t.opens_on desc limit 1`, [org])).rows[0];
  return t ? { id: t.id as string, name: t.name as string, number: Number(t.number), year: Number(t.year_name), opens: iso(t.opens_on), closes: iso(t.closes_on), due: iso(t.fee_due_on) } : null;
}

/** The term that normally follows: 1 → 2 → 3 → term 1 of next year. */
export function suggestNext(cur: { year: number; number: number }) {
  return cur.number >= 3 ? { year: cur.year + 1, number: 1 } : { year: cur.year, number: cur.number + 1 };
}

export async function startNextTerm(db: Db, org: string, actor: string, d: NextTermInput): Promise<NextTermResult> {
  if (!(d.number >= 1 && d.number <= 3)) throw new Error("Choose term 1, 2 or 3");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.opens) || !/^\d{4}-\d{2}-\d{2}$/.test(d.closes) || !/^\d{4}-\d{2}-\d{2}$/.test(d.due)) throw new Error("Enter all three dates");
  if (d.closes <= d.opens) throw new Error("The term must close after it opens");
  if (d.due < d.opens || d.due > d.closes) throw new Error("The fee due date must fall within the term");
  if (!(d.upliftPct >= 0 && d.upliftPct <= 50)) throw new Error("The fee increase must be between 0% and 50%");
  return tx(db, async () => {
    const cur = await currentTerm(db, org);
    if (!cur) throw new Error("There is no open term to close");
    if (d.year < cur.year || (d.year === cur.year && d.number <= cur.number)) throw new Error(`The next term must come after ${cur.name}`);
    if (d.opens <= cur.opens) throw new Error(`The next term must open after ${cur.name} opened`);
    if (d.promote && d.year === cur.year) throw new Error("Learners move up a grade only at the start of a new school year");

    let year = (await db.query(`select id from academic_years where org_id = $1 and name = $2`, [org, String(d.year)])).rows[0]?.id;
    if (!year) year = (await db.query(`insert into academic_years (org_id, name, starts_on, ends_on, created_by) values ($1,$2,$3,$4,$5) returning id`, [org, String(d.year), `${d.year}-01-01`, `${d.year}-12-31`, actor])).rows[0].id;
    if ((await db.query(`select 1 from terms where org_id = $1 and academic_year_id = $2 and number = $3`, [org, year, d.number])).rowCount) throw new Error(`Term ${d.number} ${d.year} already exists`);
    const name = `Term ${d.number} ${d.year}`;
    await db.query(`update terms set status = 'closed' where id = $1`, [cur.id]);
    const termId = (await db.query(`insert into terms (org_id, academic_year_id, name, number, opens_on, closes_on, fee_due_on, status, created_by) values ($1,$2,$3,$4,$5,$6,$7,'open',$8) returning id`, [org, year, name, d.number, d.opens, d.closes, d.due, actor])).rows[0].id as string;

    // Grades in the school's own order: the last one graduates.
    const grades = (await db.query(`select id, code from grades where org_id = $1 order by sort_order`, [org])).rows as { id: string; code: string }[];
    const nextGrade = new Map(grades.map((g, i) => [g.id, grades[i + 1]?.id ?? null]));
    const streams = (await db.query(`select id, campus_id, grade_id, name from streams where org_id = $1 and archived_at is null`, [org])).rows as { id: string; campus_id: string; grade_id: string; name: string }[];
    const streamFor = async (campus: string, grade: string, streamName: string | null) => {
      if (!streamName) return null;
      const hit = streams.find((x) => x.campus_id === campus && x.grade_id === grade && x.name === streamName);
      if (hit) return hit.id;
      const id = (await db.query(`insert into streams (org_id, campus_id, grade_id, name, created_by) values ($1,$2,$3,$4,$5) returning id`, [org, campus, grade, streamName, actor])).rows[0].id as string;
      streams.push({ id, campus_id: campus, grade_id: grade, name: streamName });
      return id;
    };

    const enrolled = (await db.query(
      `select e.learner_id, e.grade_id, e.boarding, e.route_id, l.campus_id, s.name as stream_name from enrolments e
         join learners l on l.id = e.learner_id left join streams s on s.id = e.stream_id
        where e.term_id = $1 and l.status = 'active' and l.archived_at is null`,
      [cur.id],
    )).rows;
    let count = 0, promoted = 0, graduated = 0;
    for (const e of enrolled) {
      let grade = e.grade_id as string;
      if (d.promote) {
        const up = nextGrade.get(grade);
        if (!up) {
          await db.query(`update learners set status = 'graduated', left_on = $2 where id = $1`, [e.learner_id, cur.closes]);
          graduated++;
          continue;
        }
        grade = up;
        promoted++;
      }
      const stream = await streamFor(e.campus_id, grade, e.stream_name);
      await db.query(`insert into enrolments (org_id, learner_id, term_id, grade_id, stream_id, boarding, route_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [org, e.learner_id, termId, grade, stream, e.boarding, e.route_id, actor]);
      count++;
    }
    await db.query(
      `insert into optional_subscriptions (org_id, learner_id, term_id, fee_item_id)
       select os.org_id, os.learner_id, $2, os.fee_item_id from optional_subscriptions os join enrolments e on e.learner_id = os.learner_id and e.term_id = $2
        where os.term_id = $1 on conflict do nothing`,
      [cur.id, termId],
    );

    // The fee structure carries over as a draft, with the increase applied, for the school to check.
    let feeRows = 0;
    for (const fs of (await db.query(`select id, campus_id from fee_structures where term_id = $1`, [cur.id])).rows) {
      const sid = (await db.query(`insert into fee_structures (org_id, campus_id, term_id, status, created_by) values ($1,$2,$3,'draft',$4) returning id`, [org, fs.campus_id, termId, actor])).rows[0].id;
      for (const r of (await db.query(`select grade_id, fee_item_id, day_cents, boarder_cents from fee_structure_rows where structure_id = $1`, [fs.id])).rows) {
        await db.query(`insert into fee_structure_rows (org_id, structure_id, grade_id, fee_item_id, day_cents, boarder_cents) values ($1,$2,$3,$4,$5,$6)`, [org, sid, r.grade_id, r.fee_item_id, uplift(Number(r.day_cents), d.upliftPct), uplift(Number(r.boarder_cents), d.upliftPct)]);
        feeRows++;
      }
    }
    if (d.upliftPct) await db.query(`update transport_routes set amount_cents = round(amount_cents * (1 + $2::numeric / 100) / 1000) * 1000 where org_id = $1 and archived_at is null`, [org, d.upliftPct]);

    await db.query(`insert into audit_log (org_id, actor, action, entity, entity_id, detail) values ($1,$2,'term.start_next','terms',$3,$4)`, [org, actor, termId, JSON.stringify({ closed: cur.name, opened: name, promote: d.promote, upliftPct: d.upliftPct, enrolled: count, promoted, graduated })]);
    return { termId, name, enrolled: count, promoted, graduated, feeRows };
  });
}

