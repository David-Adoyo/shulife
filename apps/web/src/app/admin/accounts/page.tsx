import type { Metadata } from "next";
import { formatDate, formatTime } from "@shulife/core";
import { AdminShell } from "@/components/admin-shell";
import { Card, Kpi, PageTitle } from "@/components/app/ui";
import { requireAdmin } from "@/lib/admin";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ROLES } from "@/lib/session";

export const metadata: Metadata = { title: "Accounts · Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

type Access = { kind: "admin" | "staff" | "parent"; label: string; school?: string };

const roleName = (r: string) => ROLES.find((x) => x.id === r)?.label ?? r.replace(/_/g, " ");
const when = (s?: string | null) => (s ? `${formatDate(new Date(s))} ${formatTime(new Date(s))}` : "Never");

export default async function Accounts({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const me = await requireAdmin();
  const { type } = await searchParams;
  const sb = supabaseAdmin();
  if (!sb) {
    return (
      <AdminShell current="/admin/accounts/">
        <PageTitle title="Accounts" sub="Connect Supabase to see sign-in accounts." />
      </AdminShell>
    );
  }

  // Every sign-in account (staff, parents, Shulife admins), newest first.
  const users = [];
  for (let page = 1; page <= 20; page++) {
    const { data } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    users.push(...(data?.users ?? []));
    if (!data || data.users.length < 1000) break;
  }
  const [orgs, members, parents, admins, invites] = await Promise.all([
    sb.from("organisations").select("id, name"),
    sb.from("memberships").select("user_id, org_id, role"),
    sb.from("parent_links").select("user_id, org_id, status"),
    sb.from("shulife_admins").select("user_id"),
    sb.from("staff_invitations").select("email, org_id, role, created_at, expires_at").is("accepted_at", null).is("revoked_at", null),
  ]);
  const orgName = new Map((orgs.data ?? []).map((o) => [o.id as string, o.name as string]));
  const adminIds = new Set((admins.data ?? []).map((a) => a.user_id as string));
  const access = new Map<string, Access[]>();
  const add = (id: string, a: Access) => access.set(id, [...(access.get(id) ?? []), a]);
  for (const id of adminIds) add(id, { kind: "admin", label: "Shulife admin" });
  for (const m of members.data ?? []) add(m.user_id, { kind: "staff", label: roleName(m.role), school: orgName.get(m.org_id) });
  for (const p of parents.data ?? []) if (p.status === "approved" || p.status === "pending") add(p.user_id, { kind: "parent", label: p.status === "pending" ? "Parent (waiting for approval)" : "Parent", school: orgName.get(p.org_id) });

  const rows = users
    .map((u) => {
      const a = access.get(u.id) ?? [];
      const mfa = (u.factors ?? []).some((f) => f.status === "verified");
      return {
        id: u.id,
        email: u.email ?? "(no email)",
        name: (u.user_metadata?.full_name as string | undefined) ?? "",
        access: a,
        kinds: new Set(a.map((x) => x.kind)),
        mfa,
        status: u.last_sign_in_at ? "Active" : u.invited_at ? "Invited, not signed in yet" : "Created",
        lastSignIn: u.last_sign_in_at,
        created: u.created_at,
      };
    })
    .sort((x, y) => (y.created ?? "").localeCompare(x.created ?? ""));
  const count = (k: Access["kind"]) => rows.filter((r) => r.kinds.has(k)).length;
  const noAccess = rows.filter((r) => r.access.length === 0).length;
  const shown = type ? rows.filter((r) => (type === "none" ? r.access.length === 0 : r.kinds.has(type as Access["kind"]))) : rows;
  const filters = [
    ["", "All", rows.length],
    ["admin", "Shulife admins", count("admin")],
    ["staff", "School staff", count("staff")],
    ["parent", "Parents", count("parent")],
    ["none", "No access", noAccess],
  ] as const;

  return (
    <AdminShell current="/admin/accounts/" email={me?.email}>
      <PageTitle title="Accounts" sub="Everyone who can sign in to Shulife, across all schools" />
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Kpi label="Accounts" value={rows.length} />
        <Kpi label="School staff" value={count("staff")} />
        <Kpi label="Parents" value={count("parent")} />
        <Kpi label="Pending staff invitations" value={invites.data?.length ?? 0} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map(([k, l, n]) => (
          <a key={k} href={k ? `?type=${k}` : "?"} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${(type ?? "") === k ? "bg-navy-900 text-cream-50" : "bg-white text-navy-900 ring-1 ring-cream-200"}`}>
            {l} <span className="opacity-60">{n}</span>
          </a>
        ))}
      </div>
      <Card className="overflow-x-auto !p-0">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="bg-cream-100 text-xs text-ink-600">
            <tr>
              {["Account", "Access", "Two-step", "Status", "Last sign-in"].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-ink-600">No accounts here yet.</td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-cream-200 align-top">
                <td className="px-4 py-3">
                  <p className="font-semibold text-navy-900">{r.name || r.email}</p>
                  {r.name && <p className="text-ink-600">{r.email}</p>}
                </td>
                <td className="px-4 py-3">
                  {r.access.length === 0 ? (
                    <span className="text-ink-600">No school or admin access</span>
                  ) : (
                    <ul className="space-y-0.5">
                      {r.access.map((a, i) => (
                        <li key={i}>
                          <b className="font-semibold text-navy-900">{a.label}</b>
                          {a.school && <span className="text-ink-600"> · {a.school}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td className="px-4 py-3">{r.mfa ? <span className="font-semibold text-paid">On</span> : <span className="text-ink-600">Off</span>}</td>
                <td className="px-4 py-3">{r.status}</td>
                <td className="px-4 py-3 text-ink-600">{when(r.lastSignIn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {(invites.data?.length ?? 0) > 0 && (
        <Card title="Staff invitations not yet accepted" className="mt-6">
          <ul className="divide-y divide-cream-200 text-sm">
            {invites.data!.map((i) => (
              <li key={`${i.org_id}-${i.email}-${i.role}`} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>
                  <b className="text-navy-900">{i.email}</b> · {roleName(i.role)} · {orgName.get(i.org_id) ?? "Unknown school"}
                </span>
                <span className="text-ink-600">Sent {when(i.created_at)} · expires {formatDate(new Date(i.expires_at))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </AdminShell>
  );
}
