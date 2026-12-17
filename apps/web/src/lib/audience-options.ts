import "server-only";
import { gradeName } from "@shulife/core";
import type { School } from "@shulife/demo";
import type { LearnerKey, Opt } from "@/components/app/audience-picker";
import type { Session } from "./session";

/** Options for the audience picker. A class teacher only sees their own classes. */
export function audienceOptions(s: School, session: Session) {
  const teacher = session.role === "class_teacher";
  const campusName = (id: string) => (s.campuses.length > 1 ? ` · ${s.campuses.find((c) => c.id === id)?.name ?? ""}` : "");
  const streams = s.streams.filter((st) => !teacher || session.streamIds.includes(st.id));
  const learners = s.learners.filter((l) => l.status === "active" && (!teacher || session.streamIds.includes(l.streamId)));
  return {
    classOnly: teacher,
    campuses: s.campuses.map((c): Opt => ({ value: c.id, label: c.name })),
    grades: s.grades.map((g): Opt => ({ value: g, label: gradeName(g) })),
    streams: streams.map((st): Opt => ({ value: st.id, label: `${gradeName(st.gradeCode)} ${st.name}${campusName(st.campusId)}` })),
    routes: s.routes.map((r): Opt => ({ value: r.id, label: r.name })),
    learners: learners.map((l): LearnerKey => [l.familyId, l.campusId, l.gradeCode, l.streamId, l.routeId, l.boarding]),
  };
}
