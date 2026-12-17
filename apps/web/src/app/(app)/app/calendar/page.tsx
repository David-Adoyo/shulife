import { redirect } from "next/navigation";
import { formatDate, formatTime } from "@shulife/core";
import { listEvents, type EventRow } from "@shulife/db";
import { AudiencePicker } from "@/components/app/audience-picker";
import { Card, PageTitle } from "@/components/app/ui";
import { audienceOptions } from "@/lib/audience-options";
import { getPool, school, withDb } from "@/lib/db";
import { can, getSession } from "@/lib/session";
import { cancelEventAction, saveEventAction } from "../comms-actions";
import { KIND_LABEL } from "@/lib/comms-labels";

export const metadata = { title: "Calendar" };

const input = "mt-1 block w-full rounded-lg border border-cream-200 bg-white px-3 py-2.5 text-[0.95rem]";
const label = "block text-sm font-semibold text-navy-900";

export default async function Calendar({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  if (!getPool()) redirect("/app/notices/");
  const session = await getSession();
  const s = await school(session.orgId);
  const { error, saved } = await searchParams;
  const events = (await withDb((c) => listEvents(c, s.org.id))) ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((e) => e.date < today);
  const manage = can.manageEvents(session.role);

  return (
    <>
      <PageTitle title="Calendar" sub="School dates, meetings and deadlines, shown to the families they concern (times in Nairobi time)" />
      {error && <p role="alert" className="mb-4 rounded-lg bg-due/10 p-3 text-sm text-due">{error}</p>}
      {saved && <p role="status" className="mb-4 rounded-lg bg-paid/10 p-3 text-sm text-navy-900">Event added to families’ calendars.</p>}
      <div className={`grid grid-cols-1 gap-5 ${manage ? "xl:grid-cols-[1fr_1.1fr]" : ""}`}>
        {manage && (
          <Card title="Add to the calendar">
            <form action={saveEventAction} className="space-y-4">
              <label className={label}>
                Name
                <input name="title" required maxLength={140} className={input} placeholder="e.g. Grade 4 parents’ meeting" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>
                  Type
                  <select name="kind" className={input} defaultValue="event">
                    {["event", "meeting", "exam", "academic", "sports", "trip", "holiday", "closure", "fee_deadline", "other"].map((k) => (
                      <option key={k} value={k}>{KIND_LABEL[k]}</option>
                    ))}
                  </select>
                </label>
                <label className={label}>
                  Date
                  <input name="date" type="date" required className={input} />
                </label>
                <label className={label}>
                  Starts <span className="font-normal text-ink-600">blank = all day</span>
                  <input name="start" type="time" className={input} />
                </label>
                <label className={label}>
                  Ends
                  <input name="end" type="time" className={input} />
                </label>
              </div>
              <label className={label}>
                Where
                <input name="location" maxLength={200} className={input} placeholder="e.g. Main hall, or a meeting link" />
              </label>
              <label className={label}>
                Details <span className="font-normal text-ink-600">optional</span>
                <textarea name="description" rows={3} className={input} />
              </label>
              <AudiencePicker {...audienceOptions(s, session)} />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <input type="checkbox" name="rsvp" /> Ask parents if they’re coming
                </label>
                <label className={label}>
                  Reply by <span className="font-normal text-ink-600">optional</span>
                  <input name="deadline" type="date" className={input} />
                </label>
              </div>
              <button className="h-11 rounded-full bg-navy-900 px-6 text-sm font-semibold text-cream-50">Add to calendar</button>
            </form>
          </Card>
        )}
        <div className="space-y-5">
          <Card title={`Coming up (${upcoming.length})`}>
            {upcoming.length ? <EventList events={upcoming} manage={manage} /> : <p className="text-sm text-ink-600">Nothing on the calendar yet.</p>}
          </Card>
          {past.length > 0 && (
            <Card title="Past">
              <EventList events={past.slice(0, 20)} manage={false} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function EventList({ events, manage }: { events: EventRow[]; manage: boolean }) {
  return (
    <ul className="divide-y divide-cream-200">
      {events.map((e) => (
        <li key={e.id} className="flex gap-4 py-3">
          <div className="w-14 shrink-0 rounded-lg bg-cream-100 py-1.5 text-center">
            <p className="text-xs font-semibold uppercase text-ink-600">{new Date(`${e.date}T12:00:00+03:00`).toLocaleDateString("en-GB", { month: "short", timeZone: "Africa/Nairobi" })}</p>
            <p className="font-display text-xl text-navy-900">{Number(e.date.slice(8, 10))}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className={`font-semibold ${e.status === "cancelled" ? "text-ink-400 line-through" : "text-navy-900"}`}>{e.title}</p>
            <p className="text-xs text-ink-600">
              {KIND_LABEL[e.kind] ?? e.kind} · {e.allDay || !e.startsAt ? "All day" : `${formatTime(new Date(e.startsAt))}${e.endsAt ? `–${formatTime(new Date(e.endsAt))}` : ""}`}
              {e.location ? ` · ${e.location}` : ""} · {e.audienceLabel}
            </p>
            {e.rsvp && (
              <p className="mt-1 text-xs text-navy-900">
                {e.yes} coming · {e.no} not coming · {e.maybe} maybe · {e.invited - e.yes - e.no - e.maybe} no reply{e.deadline ? ` · reply by ${formatDate(new Date(e.deadline))}` : ""}
              </p>
            )}
          </div>
          {manage && e.status !== "cancelled" && (
            <form action={cancelEventAction}>
              <input type="hidden" name="id" value={e.id} />
              <button className="text-xs font-semibold text-due underline">Cancel</button>
            </form>
          )}
          {e.status === "cancelled" && <span className="text-xs font-semibold text-due">Cancelled</span>}
        </li>
      ))}
    </ul>
  );
}
