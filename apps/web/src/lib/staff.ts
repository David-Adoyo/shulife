import { withDb } from "@/lib/db";
import { ROLES } from "@/lib/session";

/** Display names for the people recorded as actors (signed-in staff, or the demo's fixed role ids). */
export async function staffNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  ROLES.forEach((r, i) => names.set(`00000000-0000-4000-a000-0000000001${String(i + 1).padStart(2, "0")}`, `${r.who.split(" · ")[0]} (${r.label.toLowerCase()})`));
  const rest = [...new Set(ids.filter((x): x is string => Boolean(x) && !names.has(x!)))];
  if (rest.length) {
    const rows = await withDb((c) => c.query(`select id, coalesce(nullif(full_name, ''), email) as name from profiles where id = any($1::uuid[])`, [rest]).then((r) => r.rows)).catch(() => null);
    for (const r of rows ?? []) names.set(r.id, r.name);
  }
  return names;
}
