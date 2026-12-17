"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cancelEvent, createEvent, createNotice, publishNotice, resolveFamilies, setEnquiryStatus, setNoticeStatus, staffReply, type Audience, type NoticeInput } from "@shulife/db";
import { school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";

/**
 * Staff actions for the communication centre. Every action re-checks the signed-in
 * staff member's role on the server; the UI hiding a button is never the only control.
 */
const DEV_ACTOR = "00000000-0000-4000-a000-000000000001";
const text = (f: FormData, k: string, max = 5000) => String(f.get(k) ?? "").trim().slice(0, max);

async function staff() {
  const session = await getSession();
  const s = await school(session.orgId);
  return { session, s, actor: session.userId ?? DEV_ACTOR };
}

/** Read the audience fields shared by the notice and event forms. */
function audienceFrom(f: FormData): Audience {
  const kind = text(f, "audience");
  const ids = f.getAll("ids").map(String).filter(Boolean);
  switch (kind) {
    case "campus":
    case "grade":
    case "stream":
    case "route":
    case "families":
      return { kind, ids };
    case "boarding":
      return { kind, ids: ids.filter((x): x is "day" | "boarder" => x === "day" || x === "boarder") };
    default:
      return { kind: "whole_school" };
  }
}

const fail = (path: string, message: string): never => redirect(`${path}?error=${encodeURIComponent(message)}`);

/* ---------- Notices ---------- */

export async function saveNoticeAction(f: FormData) {
  const { session, s, actor } = await staff();
  if (!can.sendNotice(session.role)) fail("/app/notices/", "You can’t send notices.");
  const teacher = session.role === "class_teacher";
  const intentRaw = text(f, "intent");
  const intent = intentRaw === "draft" ? "draft" : teacher ? "submit" : "publish";
  const audience = audienceFrom(f);
  const title = text(f, "title", 140);
  const bodyEn = text(f, "bodyEn");
  if (title.length < 3) fail("/app/notices/", "Give the notice a title.");
  if (bodyEn.length < 3) fail("/app/notices/", "Write the notice in English.");
  if (audience.kind !== "whole_school" && !audience.ids.length) fail("/app/notices/", "Choose who the notice is for.");
  const broad = audience.kind === "whole_school" || text(f, "priority") === "urgent";
  if (intent === "publish" && broad && f.get("confirm") !== "on") fail("/app/notices/", "Tick the box to confirm a whole-school or urgent notice.");
  const scheduled = text(f, "scheduledFor");
  const expires = text(f, "expiresAt");
  const input: NoticeInput = {
    title,
    bodyEn,
    bodySw: text(f, "bodySw") || null,
    audience,
    priority: (["routine", "important", "urgent"].includes(text(f, "priority")) ? text(f, "priority") : "routine") as NoticeInput["priority"],
    category: (["general", "academic", "finance", "event", "emergency", "closure"].includes(text(f, "category")) ? text(f, "category") : "general") as NoticeInput["category"],
    requiresAck: f.get("requiresAck") === "on",
    responsePrompt: text(f, "responsePrompt", 200) || null,
    scheduledFor: scheduled ? new Date(`${scheduled}:00+03:00`).toISOString() : null,
    expiresAt: expires ? new Date(`${expires}T23:59:00+03:00`).toISOString() : null,
  };
  if (input.category === "emergency" && !can.approveNotice(session.role)) fail("/app/notices/", "Only the director or head teacher can send emergency notices.");
  let id = "";
  try {
    id = (await withDb((c) => createNotice(c, s, actor, input, intent, teacher ? session.streamIds : undefined)))!.id;
  } catch (e) {
    fail("/app/notices/", (e as Error).message);
  }
  revalidatePath("/app/notices/");
  redirect(`/app/notices/${id}/`);
}

export async function publishNoticeAction(f: FormData) {
  const { session, s, actor } = await staff();
  const id = text(f, "id");
  if (!can.approveNotice(session.role) && session.role !== "front_office") fail(`/app/notices/${id}/`, "You can’t publish notices.");
  try {
    await withDb((c) => publishNotice(c, s, actor, id));
  } catch (e) {
    fail(`/app/notices/${id}/`, (e as Error).message);
  }
  revalidatePath("/app/notices/");
  redirect(`/app/notices/${id}/`);
}

export async function changeNoticeAction(f: FormData) {
  const { session, s, actor } = await staff();
  const id = text(f, "id");
  const status = text(f, "status") === "withdrawn" ? "withdrawn" : "archived";
  if (!can.approveNotice(session.role) && session.role !== "front_office") fail(`/app/notices/${id}/`, "You can’t change published notices.");
  const reason = text(f, "reason", 300);
  if (status === "withdrawn" && reason.length < 3) fail(`/app/notices/${id}/`, "Say why the notice is being withdrawn.");
  try {
    await withDb((c) => setNoticeStatus(c, s.org.id, actor, id, status, reason));
  } catch (e) {
    fail(`/app/notices/${id}/`, (e as Error).message);
  }
  revalidatePath("/app/notices/");
  redirect(`/app/notices/${id}/`);
}

/* ---------- Calendar ---------- */

export async function saveEventAction(f: FormData) {
  const { session, s, actor } = await staff();
  if (!can.manageEvents(session.role)) fail("/app/calendar/", "You can’t add events.");
  const title = text(f, "title", 140);
  const date = text(f, "date");
  const audience = audienceFrom(f);
  if (title.length < 3) fail("/app/calendar/", "Give the event a name.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("/app/calendar/", "Choose the date.");
  if (audience.kind !== "whole_school" && !audience.ids.length) fail("/app/calendar/", "Choose who the event is for.");
  const kinds = ["event", "meeting", "exam", "academic", "sports", "trip", "holiday", "closure", "fee_deadline", "other"];
  try {
    await withDb((c) =>
      createEvent(c, s, actor, {
        title,
        description: text(f, "description") || null,
        kind: kinds.includes(text(f, "kind")) ? text(f, "kind") : "event",
        date,
        startTime: /^\d{2}:\d{2}$/.test(text(f, "start")) ? text(f, "start") : null,
        endTime: /^\d{2}:\d{2}$/.test(text(f, "end")) ? text(f, "end") : null,
        location: text(f, "location", 200) || null,
        audience,
        rsvp: f.get("rsvp") === "on",
        deadline: /^\d{4}-\d{2}-\d{2}$/.test(text(f, "deadline")) ? text(f, "deadline") : null,
      }),
    );
  } catch (e) {
    fail("/app/calendar/", (e as Error).message);
  }
  revalidatePath("/app/calendar/");
  redirect("/app/calendar/?saved=1");
}

export async function cancelEventAction(f: FormData) {
  const { session, s, actor } = await staff();
  if (!can.manageEvents(session.role)) fail("/app/calendar/", "You can’t change events.");
  try {
    await withDb((c) => cancelEvent(c, s.org.id, actor, text(f, "id")));
  } catch (e) {
    fail("/app/calendar/", (e as Error).message);
  }
  revalidatePath("/app/calendar/");
  redirect("/app/calendar/");
}

/* ---------- Enquiries ---------- */

export async function replyEnquiryAction(f: FormData) {
  const { session, s, actor } = await staff();
  const id = text(f, "id");
  if (!can.enquiries(session.role)) fail("/app/", "You can’t answer enquiries.");
  const body = text(f, "body", 4000);
  if (body.length < 2) fail(`/app/enquiries/${id}/`, "Write a reply.");
  try {
    await withDb((c) => staffReply(c, s.org.id, actor, session.name, id, body, f.get("close") === "on"));
  } catch (e) {
    fail(`/app/enquiries/${id}/`, (e as Error).message);
  }
  revalidatePath("/app/enquiries/");
  redirect(`/app/enquiries/${id}/`);
}

export async function enquiryStatusAction(f: FormData) {
  const { session, s } = await staff();
  const id = text(f, "id");
  if (!can.enquiries(session.role)) fail("/app/", "You can’t change enquiries.");
  await withDb((c) => setEnquiryStatus(c, s.org.id, id, text(f, "status") === "open" ? "open" : "closed"));
  revalidatePath("/app/enquiries/");
  redirect(`/app/enquiries/${id}/`);
}
