import type { Metadata } from "next";
import { formatDate, formatTime } from "@shulife/core";
import { AdminShell } from "@/components/admin-shell";
import { Card, PageTitle } from "@/components/app/ui";
import { requireAdmin } from "@/lib/admin";
import { getPool, withDb } from "@/lib/db";

export const metadata: Metadata = { title: "Activity log · Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  at: string;
  org_id: string | null;
  school: string | null;
  actor: string | null;
  who: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  detail: Record<string, unknown> | null;
};

const groups = [
  ["", "Everything"],
  ["school", "Schools and setup"],
  ["staff", "Staff and access"],
  ["parent", "Parents"],
  ["payment", "Payments"],
  ["approval", "Approvals"],
  ["notice", "Notices"],
  ["academic", "Academics"],
  ["document", "Documents"],
  ["term", "Terms"],
] as const;

const verbs: Record<string, string> = { insert: "Added", update: "Changed", delete: "Removed" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Readable label: "notice.published" → "Notice published"; a row trigger's "insert" on enrolments → "Added enrolments". */
function label(r: Row) {
  const v = verbs[r.action.toLowerCase()];
  const text = v ? `${v} ${r.entity.replace(/_/g, " ")}` : r.action.replace(/[._]/g, " ");
  return text.replace(/^\w/, (c) => c.toUpperCase());
}

function summary(d: Row["detail"]) {
  if (!d) return "";
  return Object.entries(d)
    .filter(([k, v]) => v != null && typeof v !== "object" && k !== "id" && !k.endsWith("_id") && !k.endsWith("_at") && !UUID.test(String(v)))
    .slice(0, 4)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v).slice(0, 60)}`)
    .join(" · ");
}

export default async function Activity({ searchParams }: { searchParams: Promise<{ school?: string; group?: string; before?: string }> }) {
  const me = await requireAdmin();
  const { school, group, before } = await searchParams;
  const data = getPool()
    ? await withDb(async (c) => {
        const schools = (await c.query(`select id, name from organisations order by name`)).rows as { id: string; name: string }[];
        const where: string[] = [];
        const args: unknown[] = [];
        const param = (v: unknown) => `$${args.push(v)}`;
        if (school) where.push(`a.org_id = ${param(school)}`);
        if (group) where.push(`(a.action ilike ${param(`${group}%`)} or a.entity ilike ${param(`%${group}%`)})`);
        if (before && /^\d+$/.test(before)) where.push(`a.id < ${param(before)}`);
        const rows = (
          await c.query(
            `select a.id::text, a.at, a.org_id, o.name as school, a.actor, coalesce(p.full_name, p.email) as who,
                    a.action, a.entity, a.entity_id, a.detail
               from audit_log a
               left join organisations o on o.id = a.org_id
               left join profiles p on p.id = a.actor
              ${where.length ? `where ${where.join(" and ")}` : ""}
              order by a.id desc
              limit 100`,
            args,
          )
        ).rows as Row[];
        const total = Number((await c.query(`select count(*) from audit_log`)).rows[0].count);
        return { schools, rows, total };
      })
    : null;
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ school, group, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };

  return (
    <AdminShell current="/admin/activity/" email={me?.email}>
      <PageTitle
        title="Activity log"
        sub={data ? `Every recorded action across all schools · ${data.total.toLocaleString("en-KE")} in total` : "Connect the database to see the activity log."}
      />
      {data && (
        <>
          <form className="mb-4 flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-navy-900">School</span>
              <select name="school" defaultValue={school ?? ""} className="h-10 rounded-xl border border-cream-200 bg-white px-3">
                <option value="">All schools</option>
                {data.schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-navy-900">Type</span>
              <select name="group" defaultValue={group ?? ""} className="h-10 rounded-xl border border-cream-200 bg-white px-3">
                {groups.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button className="h-10 rounded-full bg-navy-900 px-5 text-sm font-semibold text-cream-50">Show</button>
          </form>
          <Card className="overflow-x-auto !p-0">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="bg-cream-100 text-xs text-ink-600">
                <tr>
                  {["When", "School", "Who", "What", "Details"].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-ink-600">
                      Nothing recorded yet. Actions appear here as soon as a school is added and starts using Shulife.
                    </td>
                  </tr>
                )}
                {data.rows.map((r) => (
                  <tr key={r.id} className="border-t border-cream-200 align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-600">
                      {formatDate(new Date(r.at))} {formatTime(new Date(r.at))}
                    </td>
                    <td className="px-4 py-3">{r.school ?? <span className="text-ink-600">Platform</span>}</td>
                    <td className="px-4 py-3">{r.who ?? <span className="text-ink-600">{r.actor ? "Staff member" : "System"}</span>}</td>
                    <td className="px-4 py-3 font-semibold text-navy-900">{label(r)}</td>
                    <td className="px-4 py-3 text-ink-600">{summary(r.detail)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {data.rows.length === 100 && (
            <a href={q({ before: data.rows[99].id })} className="mt-4 inline-block font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">
              Older entries
            </a>
          )}
        </>
      )}
    </AdminShell>
  );
}
