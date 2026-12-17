import type pg from "pg";
import { gradeName } from "@shulife/core";
import type { School } from "@shulife/demo";

/**
 * Communication centre (masterplan v3 §6–7). Notices and events are addressed to an
 * audience; when they are published the audience is resolved to families and stored
 * (notice_recipients / event_recipients), so a family sees exactly what was sent to it.
 * Parents are served by the website after it has checked their signed family link;
 * every parent function takes the family id and scopes every query by school and family.
 */
type Db = pg.PoolClient | pg.Client;

export type Audience =
  | { kind: "whole_school" }
  | { kind: "campus"; ids: string[] }
  | { kind: "grade"; ids: string[] }
  | { kind: "stream"; ids: string[] }
  | { kind: "route"; ids: string[] }
  | { kind: "boarding"; ids: ("day" | "boarder")[] }
  | { kind: "families"; ids: string[] };

/** The families an audience reaches, with the children each notice concerns. Active learners only. */
export function resolveFamilies(s: School, a: Audience, limitToStreams?: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const l of s.learners) {
    if (l.status !== "active") continue;
    if (limitToStreams && !limitToStreams.includes(l.streamId)) continue;
    const hit =
      a.kind === "whole_school" ||
      (a.kind === "campus" && a.ids.includes(l.campusId)) ||
      (a.kind === "grade" && a.ids.includes(l.gradeCode)) ||
      (a.kind === "stream" && a.ids.includes(l.streamId)) ||
      (a.kind === "route" && !!l.routeId && a.ids.includes(l.routeId)) ||
      (a.kind === "boarding" && a.ids.includes(l.boarding)) ||
      (a.kind === "families" && a.ids.includes(l.familyId));
    if (hit) out.set(l.familyId, [...(out.get(l.familyId) ?? []), l.id]);
  }
  return out;
}

export function audienceLabel(s: School, a: Audience): string {
  const list = (xs: string[]) => (xs.length <= 3 ? xs.join(", ") : `${xs.slice(0, 3).join(", ")} and ${xs.length - 3} more`);
  switch (a.kind) {
    case "whole_school":
      return "Whole school";
    case "campus":
      return list(a.ids.map((id) => s.campuses.find((c) => c.id === id)?.name ?? "Campus"));
    case "grade":
      return list(a.ids.map(gradeName));
    case "stream":
      return list(a.ids.map((id) => { const st = s.streams.find((x) => x.id === id); return st ? `${gradeName(st.gradeCode)} ${st.name}` : "Class"; }));
    case "route":
      return `Bus: ${list(a.ids.map((id) => s.routes.find((r) => r.id === id)?.name ?? "Route"))}`;
    case "boarding":
      return a.ids.length === 2 ? "Day and boarding" : a.ids[0] === "boarder" ? "Boarders" : "Day learners";
    case "families":
      return a.ids.length === 1 ? (s.families.find((f) => f.id === a.ids[0])?.displayName ?? "One family") : `${a.ids.length} families`;
  }
}

async function snapshot(db: Db, org: string, table: "notice_recipients" | "event_recipients", col: "notice_id" | "event_id", id: string, families: Map<string, string[]>) {
  const rows = [...families.entries()];
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const params: unknown[] = [];
    const values = chunk.map(([fam, learners]) => {
      params.push(org, id, fam);
      if (table === "notice_recipients") params.push(learners);
      return table === "notice_recipients" ? `($${params.length - 3},$${params.length - 2},$${params.length - 1},$${params.length})` : `($${params.length - 2},$${params.length - 1},$${params.length})`;
    });
    const cols = table === "notice_recipients" ? `org_id, ${col}, family_id, learner_ids` : `org_id, ${col}, family_id`;
    await db.query(`insert into ${table} (${cols}) values ${values.join(",")} on conflict do nothing`, params);
  }
}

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
const audit = (db: Db, org: string, actor: string | null, action: string, entity: string, id: string, detail: unknown) =>
  db.query(`insert into audit_log (org_id, actor, action, entity, entity_id, detail) values ($1,$2,$3,$4,$5,$6)`, [org, actor, action, entity, id, JSON.stringify(detail)]);

/* ================= Notices ================= */

export type NoticeInput = {
  title: string;
  bodyEn: string;
  bodySw: string | null;
  audience: Audience;
  priority: "routine" | "important" | "urgent";
  category: "general" | "academic" | "finance" | "event" | "emergency" | "closure";
  requiresAck: boolean;
  responsePrompt: string | null;
  scheduledFor: string | null;
  expiresAt: string | null;
};
export type NoticeIntent = "draft" | "submit" | "publish";

/**
 * Create a notice. "draft" saves it; "submit" sends it for approval (class teachers);
 * "publish" resolves the audience and publishes it (or schedules it for `scheduledFor`).
 * `limitToStreams` restricts a class teacher's audience to their own classes.
 */
export async function createNotice(db: Db, s: School, actor: string, input: NoticeInput, intent: NoticeIntent, limitToStreams?: string[]) {
  const org = s.org.id;
  const families = resolveFamilies(s, input.audience, limitToStreams);
  if (intent !== "draft" && families.size === 0) throw new Error("This audience doesn’t include any families.");
  return tx(db, async () => {
    const status = intent === "draft" ? "draft" : intent === "submit" ? "awaiting_approval" : "published";
    const r = await db.query(
      `insert into notices (org_id, title, body_en, body_sw, audience, audience_label, channels, scheduled_for, expires_at, status, priority, category, requires_ack, response_prompt, emergency, created_by, published_at, published_by, sent_at, sent_by, approval_status)
       values ($1,$2,$3,$4,$5,$6,'{}',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$16,$17,$18) returning id`,
      [org, input.title, input.bodyEn, input.bodySw, JSON.stringify({ ...input.audience, streamsScope: limitToStreams ?? null }), audienceLabel(s, input.audience), input.scheduledFor, input.expiresAt, status, input.priority, input.category, input.requiresAck, input.responsePrompt, input.category === "emergency", actor, status === "published" ? (input.scheduledFor ?? new Date().toISOString()) : null, status === "published" ? actor : null, status === "awaiting_approval" ? "pending" : "approved"],
    );
    const id = r.rows[0].id as string;
    if (status === "published") await snapshot(db, org, "notice_recipients", "notice_id", id, families);
    await audit(db, org, actor, `notice.${status}`, "notices", id, { title: input.title, audience: audienceLabel(s, input.audience), families: families.size });
    return { id, families: families.size, status };
  });
}

/** Publish a draft, or approve a class teacher's notice. The approver can't be its author. */
export async function publishNotice(db: Db, s: School, actor: string, id: string) {
  const org = s.org.id;
  return tx(db, async () => {
    const n = (await db.query(`select * from notices where id = $1 and org_id = $2 for update`, [id, org])).rows[0];
    if (!n) throw new Error("Notice not found");
    if (n.status !== "draft" && n.status !== "awaiting_approval") throw new Error("Only drafts and notices awaiting approval can be published.");
    if (n.status === "awaiting_approval" && n.created_by === actor) throw new Error("Someone else must approve your notice.");
    const scope = (n.audience?.streamsScope as string[] | null) ?? undefined;
    const families = resolveFamilies(s, n.audience as Audience, scope ?? undefined);
    if (!families.size) throw new Error("This audience doesn’t include any families.");
    await db.query(`update notices set status = 'published', approval_status = 'approved', published_at = coalesce(scheduled_for, now()), published_by = $3, sent_at = coalesce(scheduled_for, now()), sent_by = $3 where id = $1 and org_id = $2`, [id, org, actor]);
    await snapshot(db, org, "notice_recipients", "notice_id", id, families);
    await audit(db, org, actor, "notice.published", "notices", id, { families: families.size, approvedFrom: n.status });
    return { families: families.size };
  });
}

/** Archive (still visible to parents as past) or withdraw (hidden from parents). */
export async function setNoticeStatus(db: Db, org: string, actor: string, id: string, status: "archived" | "withdrawn", reason: string) {
  const r = await db.query(`update notices set status = $3 where id = $1 and org_id = $2 and status in ('published', 'archived', 'draft', 'awaiting_approval') returning id`, [id, org, status]);
  if (!r.rowCount) throw new Error("Notice not found");
  await audit(db, org, actor, `notice.${status}`, "notices", id, { reason });
}

export type NoticeRow = {
  id: string; title: string; status: string; priority: string; category: string; audienceLabel: string; requiresAck: boolean;
  createdAt: string; publishedAt: string | null; scheduledFor: string | null; expiresAt: string | null;
  recipients: number; read: number; acknowledged: number; responded: number;
};

export async function listNotices(db: Db, org: string): Promise<NoticeRow[]> {
  const r = await db.query(
    `select n.id, n.title, n.status, n.priority, n.category, coalesce(n.audience_label, '') audience_label, n.requires_ack, n.created_at, n.published_at, n.scheduled_for, n.expires_at,
       count(r.id)::int recipients, count(r.read_at)::int read, count(r.acknowledged_at)::int acknowledged, count(r.responded_at)::int responded
     from notices n left join notice_recipients r on r.notice_id = n.id
     where n.org_id = $1 group by n.id order by coalesce(n.published_at, n.created_at) desc limit 200`,
    [org],
  );
  return r.rows.map((x) => ({ id: x.id, title: x.title, status: x.status, priority: x.priority, category: x.category, audienceLabel: x.audience_label, requiresAck: x.requires_ack, createdAt: iso(x.created_at)!, publishedAt: iso(x.published_at), scheduledFor: iso(x.scheduled_for), expiresAt: iso(x.expires_at), recipients: x.recipients, read: x.read, acknowledged: x.acknowledged, responded: x.responded }));
}

export async function noticeDetail(db: Db, org: string, id: string) {
  const n = (await db.query(`select * from notices where id = $1 and org_id = $2`, [id, org])).rows[0];
  if (!n) return null;
  const rows = (
    await db.query(
      `select r.family_id, f.display_name, f.code, r.read_at, r.acknowledged_at, r.response, r.responded_at from notice_recipients r join families f on f.id = r.family_id where r.notice_id = $1 and r.org_id = $2 order by f.display_name`,
      [id, org],
    )
  ).rows;
  return {
    id: n.id as string, title: n.title as string, bodyEn: n.body_en as string, bodySw: n.body_sw as string | null, status: n.status as string, priority: n.priority as string, category: n.category as string,
    audienceLabel: (n.audience_label ?? "") as string, requiresAck: n.requires_ack as boolean, responsePrompt: n.response_prompt as string | null, createdBy: n.created_by as string | null,
    publishedAt: iso(n.published_at), scheduledFor: iso(n.scheduled_for), expiresAt: iso(n.expires_at),
    recipients: rows.map((x) => ({ familyId: x.family_id as string, family: x.display_name as string, code: x.code as string, readAt: iso(x.read_at), acknowledgedAt: iso(x.acknowledged_at), response: x.response as string | null })),
  };
}

/* ---------- Parent side ---------- */

export type FamilyNotice = {
  id: string; title: string; bodyEn: string; bodySw: string | null; priority: string; category: string; publishedAt: string; expiresAt: string | null;
  requiresAck: boolean; responsePrompt: string | null; learnerIds: string[]; readAt: string | null; acknowledgedAt: string | null; response: string | null; past: boolean;
};

/** Notices published to this family (scheduled ones appear from their time; withdrawn ones never). */
export async function familyNotices(db: Db, org: string, familyId: string): Promise<FamilyNotice[]> {
  const r = await db.query(
    `select n.id, n.title, n.body_en, n.body_sw, n.priority, n.category, n.published_at, n.expires_at, n.requires_ack, n.response_prompt, n.status,
       r.learner_ids, r.read_at, r.acknowledged_at, r.response
     from notice_recipients r join notices n on n.id = r.notice_id
     where r.org_id = $1 and r.family_id = $2 and n.org_id = $1 and n.status in ('published', 'archived') and n.published_at <= now()
     order by n.published_at desc limit 200`,
    [org, familyId],
  );
  const now = Date.now();
  return r.rows.map((x) => ({
    id: x.id, title: x.title, bodyEn: x.body_en, bodySw: x.body_sw, priority: x.priority, category: x.category, publishedAt: iso(x.published_at)!, expiresAt: iso(x.expires_at),
    requiresAck: x.requires_ack, responsePrompt: x.response_prompt, learnerIds: x.learner_ids ?? [], readAt: iso(x.read_at), acknowledgedAt: iso(x.acknowledged_at), response: x.response,
    past: x.status === "archived" || (x.expires_at ? Date.parse(x.expires_at) < now : false),
  }));
}

export async function markNoticeRead(db: Db, org: string, familyId: string, noticeId: string) {
  await db.query(`update notice_recipients set read_at = coalesce(read_at, now()) where org_id = $1 and family_id = $2 and notice_id = $3`, [org, familyId, noticeId]);
}

/** A parent acknowledges a notice, optionally answering its question. Only for notices sent to them. */
export async function acknowledgeNotice(db: Db, org: string, familyId: string, noticeId: string, response: string | null) {
  const r = await db.query(
    `update notice_recipients r set read_at = coalesce(r.read_at, now()), acknowledged_at = coalesce(r.acknowledged_at, now()),
       response = coalesce($4, r.response), responded_at = case when $4::text is null then r.responded_at else now() end
     from notices n where n.id = r.notice_id and n.status = 'published' and r.org_id = $1 and r.family_id = $2 and r.notice_id = $3 returning r.id`,
    [org, familyId, noticeId, response],
  );
  if (!r.rowCount) throw new Error("This notice isn’t available.");
}

/* ================= Calendar ================= */

export type EventInput = {
  title: string; description: string | null; kind: string; date: string; startTime: string | null; endTime: string | null;
  location: string | null; audience: Audience; rsvp: boolean; deadline: string | null;
};

/** Nairobi local date and time → instant. */
const nairobi = (date: string, time: string | null) => (time ? new Date(`${date}T${time}:00+03:00`).toISOString() : null);

export async function createEvent(db: Db, s: School, actor: string, e: EventInput) {
  const org = s.org.id;
  const families = resolveFamilies(s, e.audience);
  if (!families.size) throw new Error("This audience doesn’t include any families.");
  return tx(db, async () => {
    const r = await db.query(
      `insert into events (org_id, name, kind, happens_on, deadline, description, location, starts_at, ends_at, all_day, rsvp, audience, audience_label, status, published_at, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'published',now(),$14) returning id`,
      [org, e.title, e.kind, e.date, e.deadline, e.description, e.location, nairobi(e.date, e.startTime), nairobi(e.date, e.endTime), !e.startTime, e.rsvp, JSON.stringify(e.audience), audienceLabel(s, e.audience), actor],
    );
    const id = r.rows[0].id as string;
    await snapshot(db, org, "event_recipients", "event_id", id, families);
    await audit(db, org, actor, "event.published", "events", id, { title: e.title, families: families.size });
    return { id, families: families.size };
  });
}

export async function cancelEvent(db: Db, org: string, actor: string, id: string) {
  const r = await db.query(`update events set status = 'cancelled' where id = $1 and org_id = $2 and status <> 'cancelled' returning id`, [id, org]);
  if (!r.rowCount) throw new Error("Event not found");
  await audit(db, org, actor, "event.cancelled", "events", id, {});
}

export type EventRow = {
  id: string; title: string; description: string | null; kind: string; date: string; startsAt: string | null; endsAt: string | null; allDay: boolean;
  location: string | null; status: string; rsvp: boolean; deadline: string | null; audienceLabel: string;
  invited: number; yes: number; no: number; maybe: number;
};

const eventRow = (x: Record<string, any>): EventRow => ({
  id: x.id, title: x.name, description: x.description, kind: x.kind, date: day(x.happens_on), startsAt: iso(x.starts_at), endsAt: iso(x.ends_at), allDay: x.all_day,
  location: x.location, status: x.status, rsvp: x.rsvp, deadline: x.deadline ? day(x.deadline) : null, audienceLabel: x.audience_label ?? "",
  invited: x.invited ?? 0, yes: x.yes ?? 0, no: x.no ?? 0, maybe: x.maybe ?? 0,
});

export async function listEvents(db: Db, org: string): Promise<EventRow[]> {
  const r = await db.query(
    `select e.*, count(r.id)::int invited, count(*) filter (where r.response = 'yes')::int yes, count(*) filter (where r.response = 'no')::int no, count(*) filter (where r.response = 'maybe')::int maybe
     from events e left join event_recipients r on r.event_id = e.id where e.org_id = $1 and e.status <> 'draft' group by e.id order by e.happens_on desc limit 300`,
    [org],
  );
  return r.rows.map(eventRow);
}

export type FamilyEvent = EventRow & { response: string | null };

export async function familyEvents(db: Db, org: string, familyId: string): Promise<FamilyEvent[]> {
  const r = await db.query(
    `select e.*, r.response from event_recipients r join events e on e.id = r.event_id where r.org_id = $1 and r.family_id = $2 and e.org_id = $1 and e.status in ('published', 'cancelled') order by e.happens_on, e.starts_at nulls first`,
    [org, familyId],
  );
  return r.rows.map((x) => ({ ...eventRow(x), response: x.response }));
}

export async function respondToEvent(db: Db, org: string, familyId: string, eventId: string, response: "yes" | "no" | "maybe") {
  const r = await db.query(
    `update event_recipients r set response = $4, responded_at = now() from events e where e.id = r.event_id and e.status = 'published' and e.rsvp and r.org_id = $1 and r.family_id = $2 and r.event_id = $3 returning r.id`,
    [org, familyId, eventId, response],
  );
  if (!r.rowCount) throw new Error("This event isn’t available.");
}

/* ================= Enquiries ================= */

export type Thread = { id: string; familyId: string; family: string; subject: string; tag: string; status: string; lastMessageAt: string; createdAt: string; messages: { id: string; direction: "in" | "out"; body: string; author: string | null; at: string }[] };

export async function openEnquiry(db: Db, org: string, familyId: string, author: string, tag: string, subject: string, body: string) {
  return tx(db, async () => {
    const t = await db.query(`insert into inbox_threads (org_id, family_id, tag, subject, status, last_message_at) values ($1,$2,$3,$4,'open',now()) returning id`, [org, familyId, tag, subject]);
    await db.query(`insert into inbox_messages (org_id, thread_id, direction, body, author_name) values ($1,$2,'in',$3,$4)`, [org, t.rows[0].id, body, author]);
    return t.rows[0].id as string;
  });
}

/** A parent adds to their own enquiry (re-opens it if it was answered or closed). */
export async function parentReply(db: Db, org: string, familyId: string, threadId: string, author: string, body: string) {
  return tx(db, async () => {
    const t = await db.query(`update inbox_threads set status = 'open', last_message_at = now(), closed_at = null where id = $1 and org_id = $2 and family_id = $3 returning id`, [threadId, org, familyId]);
    if (!t.rowCount) throw new Error("Enquiry not found");
    await db.query(`insert into inbox_messages (org_id, thread_id, direction, body, author_name) values ($1,$2,'in',$3,$4)`, [org, threadId, body, author]);
  });
}

export async function staffReply(db: Db, org: string, actor: string, actorName: string, threadId: string, body: string, close: boolean) {
  return tx(db, async () => {
    const t = await db.query(
      `update inbox_threads set status = $4, last_message_at = now(), first_response_at = coalesce(first_response_at, now()), assignee = coalesce(assignee, $3), closed_at = case when $4 = 'closed' then now() else null end
       where id = $1 and org_id = $2 returning id`,
      [threadId, org, actor, close ? "closed" : "answered"],
    );
    if (!t.rowCount) throw new Error("Enquiry not found");
    await db.query(`insert into inbox_messages (org_id, thread_id, direction, body, sent_by, author_name) values ($1,$2,'out',$3,$4,$5)`, [org, threadId, body, actor, actorName]);
  });
}

export async function setEnquiryStatus(db: Db, org: string, threadId: string, status: "open" | "closed") {
  await db.query(`update inbox_threads set status = $3, closed_at = case when $3 = 'closed' then now() else null end where id = $1 and org_id = $2`, [threadId, org, status]);
}

async function threads(db: Db, where: string, params: unknown[]): Promise<Thread[]> {
  const t = (await db.query(`select t.*, f.display_name from inbox_threads t left join families f on f.id = t.family_id where ${where} order by t.last_message_at desc limit 200`, params)).rows;
  if (!t.length) return [];
  const m = (await db.query(`select * from inbox_messages where thread_id = any($1) order by created_at`, [t.map((x) => x.id)])).rows;
  return t.map((x) => ({
    id: x.id, familyId: x.family_id, family: x.display_name ?? "", subject: x.subject ?? "Enquiry", tag: x.tag, status: x.status, lastMessageAt: iso(x.last_message_at)!, createdAt: iso(x.created_at)!,
    messages: m.filter((y) => y.thread_id === x.id).map((y) => ({ id: y.id, direction: y.direction, body: y.body, author: y.author_name, at: iso(y.created_at)! })),
  }));
}

export const listEnquiries = (db: Db, org: string) => threads(db, `t.org_id = $1`, [org]);
export const familyEnquiries = (db: Db, org: string, familyId: string) => threads(db, `t.org_id = $1 and t.family_id = $2`, [org, familyId]);
export const enquiry = async (db: Db, org: string, id: string) => (await threads(db, `t.org_id = $1 and t.id = $2`, [org, id]))[0] ?? null;

/* ================= Counts for dashboards ================= */

export async function commsCounts(db: Db, org: string) {
  const r = await db.query(
    `select (select count(*) from inbox_threads where org_id = $1 and status = 'open')::int open_enquiries,
            (select count(*) from notices where org_id = $1 and status = 'awaiting_approval')::int awaiting_approval,
            (select count(*) from events where org_id = $1 and status = 'published' and happens_on >= current_date)::int upcoming_events`,
    [org],
  );
  return { openEnquiries: r.rows[0].open_enquiries as number, awaitingApproval: r.rows[0].awaiting_approval as number, upcomingEvents: r.rows[0].upcoming_events as number };
}

/* ---------- helpers ---------- */
function iso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}
function day(d: Date | string): string {
  if (d instanceof Date) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return String(d).slice(0, 10);
}
