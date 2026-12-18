import type pg from "pg";

/**
 * Parent accounts (masterplan v3 §5.1, §3.7, §15.3).
 *
 * A parent signs in with a verified email address. Signing in alone gives access to nothing.
 * A parent is linked to a family only:
 *   • automatically, when the school allows it and the verified email is already on the
 *     school's record for one of that family's guardians; or
 *   • when school staff approve a request that names one of the family's learners.
 * Staff can revoke access at any time; a revoked link is never re-created automatically.
 * Lookups never tell the parent whether an admission number exists.
 */
type Db = pg.PoolClient | pg.Client;

export type LinkStatus = "pending" | "approved" | "rejected" | "revoked" | "cancelled";
export const MAX_ATTEMPTS_PER_DAY = 10;
export const MAX_PENDING = 5;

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
const event = (db: Db, org: string, link: string, actor: string | null, action: string, note?: string | null) =>
  db.query(`insert into parent_link_events (org_id, link_id, actor, action, note) values ($1,$2,$3,$4,$5)`, [org, link, actor, action, note ?? null]);
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export const normaliseAdmission = (s: string) => s.replace(/\s+/g, "").toUpperCase();
export const normaliseEmail = (s: string) => s.trim().toLowerCase();

/** Schools a parent can ask to join (live, real schools only). */
export async function schoolsForParents(db: Db): Promise<{ id: string; name: string }[]> {
  const { rows } = await db.query(`select id, name from organisations where not is_demo and live_at is not null and status = 'active' order by name`);
  return rows;
}

/**
 * On sign-in: link the parent to every family where their verified email is on the school's
 * guardian record, in schools that allow it. Skips families where the school has revoked or
 * rejected this parent before, so a revocation sticks.
 */
export async function autoLinkByEmail(db: Db, userId: string, email: string): Promise<number> {
  const e = normaliseEmail(email);
  if (!e.includes("@")) return 0;
  const { rows } = await db.query(
    `select g.org_id, g.family_id, g.id as guardian_id from guardians g
       join organisations o on o.id = g.org_id
      where lower(trim(g.email)) = $1 and g.archived_at is null and o.parent_auto_link and o.status = 'active'
        and not exists (select 1 from parent_links pl where pl.user_id = $2 and pl.family_id = g.family_id and pl.status in ('approved', 'pending', 'revoked', 'rejected'))`,
    [e, userId],
  );
  let n = 0;
  for (const r of rows) {
    await tx(db, async () => {
      const ins = await db.query(
        `insert into parent_links (org_id, user_id, family_id, guardian_id, status, method, decided_at) values ($1,$2,$3,$4,'approved','email_on_record', now())
         on conflict do nothing returning id`,
        [r.org_id, userId, r.family_id, r.guardian_id],
      );
      if (ins.rows[0]) {
        await event(db, r.org_id, ins.rows[0].id, userId, "auto_linked", "Verified email matches the school's guardian record");
        n++;
      }
    });
  }
  return n;
}

export type LinkRequest = { orgId: string; admission: string; firstName: string; relationship: string; phone?: string | null };

/**
 * A parent asks for access to a learner. Always answers "pending" or "approved", never
 * "not found", so admission numbers can't be probed. Attempts are counted per day.
 */
export async function requestParentLink(db: Db, userId: string, email: string, r: LinkRequest): Promise<{ status: "approved" | "pending"; linkId: string }> {
  const adm = normaliseAdmission(r.admission);
  const first = norm(r.firstName);
  if (!/^[A-Z0-9/-]{1,20}$/.test(adm)) throw new Error("admission");
  if (first.length < 2 || first.length > 60) throw new Error("name");
  const rel = r.relationship.trim().slice(0, 40);
  if (!rel) throw new Error("relationship");
  const org = (await db.query(`select id, parent_auto_link from organisations where id = $1 and not is_demo and status = 'active'`, [r.orgId])).rows[0];
  if (!org) throw new Error("school");
  const attempts = (await db.query(`select count(*)::int n from parent_link_attempts where user_id = $1 and at > now() - interval '1 day'`, [userId])).rows[0].n;
  if (attempts >= MAX_ATTEMPTS_PER_DAY) throw new Error("too_many");
  const pending = (await db.query(`select count(*)::int n from parent_links where user_id = $1 and status = 'pending'`, [userId])).rows[0].n;
  if (pending >= MAX_PENDING) throw new Error("too_many");

  const { rows: cands } = await db.query(
    `select id, family_id, first_name from learners where org_id = $1 and upper(replace(admission_number, ' ', '')) = $2 and status = 'active' and archived_at is null`,
    [org.id, adm],
  );
  const learner = cands.find((l) => norm(l.first_name).split(/\s+/)[0] === first.split(/\s+/)[0]) ?? null;
  await db.query(`insert into parent_link_attempts (user_id, org_id, matched) values ($1,$2,$3)`, [userId, org.id, Boolean(learner)]);

  return tx(db, async () => {
    if (learner) {
      const live = (await db.query(`select id, status from parent_links where user_id = $1 and family_id = $2 and status in ('pending', 'approved')`, [userId, learner.family_id])).rows[0];
      if (live) return { status: live.status, linkId: live.id };
      const closed = (await db.query(`select 1 from parent_links where user_id = $1 and family_id = $2 and status in ('revoked', 'rejected')`, [userId, learner.family_id])).rows[0];
      const guardian = org.parent_auto_link && !closed
        ? (await db.query(`select id from guardians where family_id = $1 and archived_at is null and lower(trim(email)) = $2 limit 1`, [learner.family_id, normaliseEmail(email)])).rows[0]
        : null;
      if (guardian) {
        const ins = await db.query(
          `insert into parent_links (org_id, user_id, family_id, guardian_id, learner_id, given_admission, given_first_name, given_relationship, given_phone, status, method, decided_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'approved','email_on_record',now()) returning id`,
          [org.id, userId, learner.family_id, guardian.id, learner.id, adm, r.firstName.trim().slice(0, 60), rel, r.phone?.trim().slice(0, 20) || null],
        );
        await event(db, org.id, ins.rows[0].id, userId, "auto_linked", "Verified email matches the school's guardian record");
        return { status: "approved" as const, linkId: ins.rows[0].id };
      }
    }
    const ins = await db.query(
      `insert into parent_links (org_id, user_id, family_id, learner_id, given_admission, given_first_name, given_relationship, given_phone)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [org.id, userId, learner?.family_id ?? null, learner?.id ?? null, adm, r.firstName.trim().slice(0, 60), rel, r.phone?.trim().slice(0, 20) || null],
    );
    await event(db, org.id, ins.rows[0].id, userId, "requested");
    return { status: "pending" as const, linkId: ins.rows[0].id };
  });
}

export type ParentLinkView = {
  id: string; orgId: string; schoolName: string; status: LinkStatus; familyId: string | null; familyName: string | null;
  children: { id: string; name: string; grade: string | null }[];
  givenAdmission: string | null; givenFirstName: string | null; note: string | null; requestedAt: string; decidedAt: string | null;
};

/** What the signed-in parent sees on their home page. Only approved links show children. */
export async function parentLinks(db: Db, userId: string): Promise<ParentLinkView[]> {
  const { rows } = await db.query(
    `select pl.*, o.name as school_name, f.display_name as family_name from parent_links pl
       join organisations o on o.id = pl.org_id left join families f on f.id = pl.family_id
      where pl.user_id = $1 and pl.status <> 'cancelled' order by pl.requested_at desc limit 50`,
    [userId],
  );
  const approved = rows.filter((r) => r.status === "approved").map((r) => r.family_id);
  const kids = approved.length
    ? (await db.query(
        `select l.id, l.family_id, l.first_name || ' ' || l.last_name as name, g.display_name as grade from learners l
           left join enrolments e on e.learner_id = l.id and e.term_id = (select t.id from terms t where t.org_id = l.org_id and t.status = 'open' order by t.opens_on desc limit 1) left join streams s on s.id = e.stream_id left join grades g on g.id = s.grade_id
          where l.family_id = any($1) and l.status = 'active' and l.archived_at is null order by l.first_name`,
        [approved],
      )).rows
    : [];
  return rows.map((r) => ({
    id: r.id, orgId: r.org_id, schoolName: r.school_name, status: r.status,
    familyId: r.status === "approved" ? r.family_id : null,
    familyName: r.status === "approved" ? r.family_name : null,
    children: r.status === "approved" ? kids.filter((k) => k.family_id === r.family_id).map((k) => ({ id: k.id, name: k.name, grade: k.grade })) : [],
    givenAdmission: r.given_admission, givenFirstName: r.given_first_name,
    note: r.status === "rejected" ? r.decision_note : r.status === "revoked" ? r.revoke_reason : null,
    requestedAt: iso(r.requested_at)!, decidedAt: iso(r.decided_at ?? r.revoked_at),
  }));
}

/** The one check every parent page makes: does this signed-in parent have approved access to this family? */
export async function parentCanSeeFamily(db: Db, userId: string, familyId: string): Promise<boolean> {
  const { rows } = await db.query(`select 1 from parent_links where user_id = $1 and family_id = $2 and status = 'approved' limit 1`, [userId, familyId]);
  return rows.length > 0;
}

export async function cancelParentLink(db: Db, userId: string, linkId: string) {
  await tx(db, async () => {
    const r = (await db.query(`update parent_links set status = 'cancelled' where id = $1 and user_id = $2 and status = 'pending' returning org_id`, [linkId, userId])).rows[0];
    if (!r) throw new Error("This request can't be withdrawn.");
    await event(db, r.org_id, linkId, userId, "cancelled");
  });
}

/* ---------- Staff ---------- */

export type StaffLinkView = {
  id: string; status: LinkStatus; method: string | null; email: string | null;
  familyId: string | null; familyName: string | null; familyCode: string | null;
  learner: { id: string; name: string; admission: string } | null;
  familyLearners: { id: string; name: string; admission: string }[];
  guardianEmails: string[]; guardianPhones: string[];
  given: { admission: string | null; firstName: string | null; relationship: string | null; phone: string | null };
  requestedAt: string; decidedAt: string | null; decidedBy: string | null; note: string | null;
};

export async function listParentLinks(db: Db, orgId: string, statuses: LinkStatus[]): Promise<StaffLinkView[]> {
  const { rows } = await db.query(
    `select pl.*, coalesce(p.email, u.email) as email, f.display_name as family_name, f.code as family_code,
            l.first_name || ' ' || l.last_name as learner_name, l.admission_number
       from parent_links pl left join profiles p on p.id = pl.user_id left join auth.users u on u.id = pl.user_id
       left join families f on f.id = pl.family_id left join learners l on l.id = pl.learner_id
      where pl.org_id = $1 and pl.status = any($2) order by pl.requested_at desc limit 300`,
    [orgId, statuses],
  );
  const fams = [...new Set(rows.map((r) => r.family_id).filter(Boolean))];
  const [kids, guards] = fams.length
    ? await Promise.all([
        db.query(`select id, family_id, first_name || ' ' || last_name as name, admission_number from learners where family_id = any($1) and status = 'active' and archived_at is null order by first_name`, [fams]),
        db.query(`select family_id, email, phone_e164 from guardians where family_id = any($1) and archived_at is null`, [fams]),
      ]).then(([a, b]) => [a.rows, b.rows])
    : [[], []];
  const mask = (p: string | null) => (p ? `07•• ••• ${p.slice(-3)}` : null);
  return rows.map((r) => ({
    id: r.id, status: r.status, method: r.method, email: r.email,
    familyId: r.family_id, familyName: r.family_name, familyCode: r.family_code,
    learner: r.learner_id ? { id: r.learner_id, name: r.learner_name, admission: r.admission_number } : null,
    familyLearners: kids.filter((k) => k.family_id === r.family_id).map((k) => ({ id: k.id, name: k.name, admission: k.admission_number })),
    guardianEmails: guards.filter((g) => g.family_id === r.family_id && g.email).map((g) => g.email),
    guardianPhones: guards.filter((g) => g.family_id === r.family_id).map((g) => mask(g.phone_e164)).filter(Boolean) as string[],
    given: { admission: r.given_admission, firstName: r.given_first_name, relationship: r.given_relationship, phone: r.given_phone },
    requestedAt: iso(r.requested_at)!, decidedAt: iso(r.decided_at ?? r.revoked_at), decidedBy: r.decided_by ?? r.revoked_by, note: r.decision_note ?? r.revoke_reason,
  }));
}

export async function pendingParentLinkCount(db: Db, orgId: string): Promise<number> {
  return (await db.query(`select count(*)::int n from parent_links where org_id = $1 and status = 'pending'`, [orgId])).rows[0].n;
}

/**
 * Staff approve or reject. Approving a request whose learner wasn't found needs the staff
 * member to name the learner by admission number; access is then to that learner's family.
 */
export async function decideParentLink(db: Db, orgId: string, actor: string, linkId: string, d: { decision: "approve" | "reject"; note?: string | null; admission?: string | null }) {
  await tx(db, async () => {
    const r = (await db.query(`select * from parent_links where id = $1 and org_id = $2 for update`, [linkId, orgId])).rows[0];
    if (!r) throw new Error("Request not found.");
    if (r.status !== "pending") throw new Error("This request has already been decided.");
    if (d.decision === "reject") {
      const note = d.note?.trim();
      if (!note || note.length < 3) throw new Error("Say why, so the parent knows what to do next.");
      await db.query(`update parent_links set status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3 where id = $1`, [linkId, actor, note.slice(0, 300)]);
      await event(db, orgId, linkId, actor, "rejected", note);
      return;
    }
    let family = r.family_id as string | null;
    let learner = r.learner_id as string | null;
    if (d.admission?.trim()) {
      const l = (await db.query(`select id, family_id from learners where org_id = $1 and upper(replace(admission_number, ' ', '')) = $2 and status = 'active' and archived_at is null`, [orgId, normaliseAdmission(d.admission)])).rows;
      if (l.length !== 1) throw new Error("No single active learner has that admission number.");
      family = l[0].family_id;
      learner = l[0].id;
    }
    if (!family) throw new Error("Enter the learner's admission number to approve.");
    const dup = (await db.query(`select 1 from parent_links where user_id = $1 and family_id = $2 and status = 'approved'`, [r.user_id, family])).rows[0];
    if (dup) throw new Error("This parent already has access to that family.");
    await db.query(
      `update parent_links set status = 'approved', method = 'staff_approved', family_id = $2, learner_id = $3, decided_by = $4, decided_at = now(), decision_note = $5 where id = $1`,
      [linkId, family, learner, actor, d.note?.trim().slice(0, 300) || null],
    );
    await event(db, orgId, linkId, actor, "approved", d.note ?? null);
  });
}

export async function revokeParentLink(db: Db, orgId: string, actor: string, linkId: string, reason: string) {
  const why = reason.trim();
  if (why.length < 3) throw new Error("Give a reason for removing access.");
  await tx(db, async () => {
    const r = (await db.query(`update parent_links set status = 'revoked', revoked_by = $3, revoked_at = now(), revoke_reason = $4 where id = $1 and org_id = $2 and status = 'approved' returning id`, [linkId, orgId, actor, why.slice(0, 300)])).rows[0];
    if (!r) throw new Error("Only approved access can be removed.");
    await event(db, orgId, linkId, actor, "revoked", why);
  });
}

export async function parentSettings(db: Db, orgId: string) {
  const r = (await db.query(`select parent_auto_link, family_links_enabled from organisations where id = $1`, [orgId])).rows[0];
  return { autoLink: Boolean(r?.parent_auto_link), familyLinks: r ? Boolean(r.family_links_enabled) : true };
}
export async function setParentSettings(db: Db, orgId: string, s: { autoLink: boolean; familyLinks: boolean }) {
  await db.query(`update organisations set parent_auto_link = $2, family_links_enabled = $3 where id = $1`, [orgId, s.autoLink, s.familyLinks]);
}
/** For the Family Hub: may the old private family link still be used for this family's school? */
export async function familyLinksEnabled(db: Db, familyId: string): Promise<boolean> {
  const r = (await db.query(`select o.family_links_enabled from families f join organisations o on o.id = f.org_id where f.id = $1`, [familyId])).rows[0];
  return r ? Boolean(r.family_links_enabled) : true;
}

/* ---------- Guardian emails (what auto-linking matches against) ---------- */

export async function guardianContacts(db: Db, orgId: string, familyId: string): Promise<Map<string, string | null>> {
  const { rows } = await db.query(`select id, email from guardians where org_id = $1 and family_id = $2 and archived_at is null`, [orgId, familyId]);
  return new Map(rows.map((r) => [r.id as string, (r.email as string | null) ?? null]));
}

export async function setGuardianEmail(db: Db, orgId: string, guardianId: string, email: string | null) {
  const e = email ? normaliseEmail(email) : null;
  if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("That doesn’t look like an email address.");
  const r = await db.query(`update guardians set email = $3 where id = $2 and org_id = $1 and archived_at is null`, [orgId, guardianId, e]);
  if (!r.rowCount) throw new Error("Guardian not found.");
}

export async function familyParentAccounts(db: Db, orgId: string, familyId: string): Promise<number> {
  return (await db.query(`select count(*)::int n from parent_links where org_id = $1 and family_id = $2 and status = 'approved'`, [orgId, familyId])).rows[0].n;
}
