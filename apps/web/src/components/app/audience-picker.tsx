"use client";

import { useMemo, useState } from "react";

export type Opt = { value: string; label: string };
/** One row per active learner the staff member may address: family, campus, grade, stream, route, boarding. */
export type LearnerKey = [string, string, string, string, string | null, "day" | "boarder"];

const KINDS = [
  ["whole_school", "Whole school"],
  ["campus", "Campus"],
  ["grade", "Grade"],
  ["stream", "Class"],
  ["route", "Bus route"],
  ["boarding", "Day / boarding"],
] as const;

/**
 * Audience fields for a notice or event, with a live count of the families it reaches
 * (§6.2: show the recipient estimate before publishing). The server works the real
 * recipient list out again when the notice is saved.
 */
export function AudiencePicker({ campuses, grades, streams, routes, learners, classOnly }: { campuses: Opt[]; grades: Opt[]; streams: Opt[]; routes: Opt[]; learners: LearnerKey[]; classOnly?: boolean }) {
  const kinds = KINDS.filter(([k]) => (classOnly ? k === "stream" : k !== "campus" || campuses.length > 1) && (k !== "route" || routes.length));
  const [kind, setKind] = useState<string>(classOnly ? "stream" : "whole_school");
  const [ids, setIds] = useState<string[]>([]);
  const options: Opt[] = kind === "campus" ? campuses : kind === "grade" ? grades : kind === "stream" ? streams : kind === "route" ? routes : kind === "boarding" ? [{ value: "day", label: "Day learners" }, { value: "boarder", label: "Boarders" }] : [];
  const families = useMemo(() => {
    if (kind !== "whole_school" && !ids.length) return 0;
    const col = { campus: 1, grade: 2, stream: 3, route: 4, boarding: 5 }[kind as "campus"];
    return new Set(learners.filter((l) => kind === "whole_school" || ids.includes(String(l[col]))).map((l) => l[0])).size;
  }, [kind, ids, learners]);

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold text-navy-900">Who is it for?</legend>
      <input type="hidden" name="audience" value={kind} />
      <div className="flex flex-wrap gap-2">
        {kinds.map(([k, l]) => (
          <button
            type="button"
            key={k}
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setIds([]);
            }}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${kind === k ? "bg-navy-900 text-cream-50" : "ring-1 ring-cream-200 text-navy-900"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {options.length > 0 && (
        <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-cream-200 p-2 sm:grid-cols-3">
          {options.map((o) => (
            <label key={o.value} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-cream-50">
              <input type="checkbox" name="ids" value={o.value} checked={ids.includes(o.value)} onChange={(e) => setIds(e.target.checked ? [...ids, o.value] : ids.filter((x) => x !== o.value))} />
              {o.label}
            </label>
          ))}
        </div>
      )}
      <p aria-live="polite" className={`rounded-lg px-3 py-2 text-sm ${families ? "bg-cream-100 text-navy-900" : "bg-due/10 text-due"}`}>
        {families ? (
          <>
            Reaches <b>{families}</b> {families === 1 ? "family" : "families"}.{classOnly ? " Only families in your classes." : ""}
          </>
        ) : (
          "Choose who it’s for."
        )}
      </p>
    </fieldset>
  );
}
