/** Event type labels in English and Kiswahili, shared by staff and parent screens. */
export const EVENT_KINDS: Record<string, { en: string; sw: string }> = {
  event: { en: "School event", sw: "Tukio la shule" },
  meeting: { en: "Parents’ meeting", sw: "Mkutano wa wazazi" },
  exam: { en: "Exams", sw: "Mitihani" },
  academic: { en: "Academic date", sw: "Tarehe ya masomo" },
  sports: { en: "Sports", sw: "Michezo" },
  trip: { en: "Trip", sw: "Safari" },
  holiday: { en: "Holiday", sw: "Likizo" },
  closure: { en: "School closed", sw: "Shule imefungwa" },
  fee_deadline: { en: "Fee deadline", sw: "Mwisho wa kulipa karo" },
  report_collection: { en: "Report collection", sw: "Kuchukua ripoti" },
  term_end: { en: "Term ends", sw: "Muhula unaisha" },
  other: { en: "Other", sw: "Mengineyo" },
};
export const KIND_LABEL: Record<string, string> = Object.fromEntries(Object.entries(EVENT_KINDS).map(([k, v]) => [k, v.en]));

/** Enquiry categories (inbox_threads.tag). */
export const ENQUIRY_TAGS: Record<string, { en: string; sw: string }> = {
  fees: { en: "Fees and payments", sw: "Karo na malipo" },
  academic: { en: "Academic", sw: "Masomo" },
  transport: { en: "Transport", sw: "Usafiri" },
  general: { en: "General", sw: "Jumla" },
  other: { en: "Other", sw: "Mengineyo" },
};
export const ENQUIRY_STATUS: Record<string, { en: string; sw: string; cls: string }> = {
  open: { en: "Waiting for the school", sw: "Inasubiri shule", cls: "bg-gold-200 text-navy-900" },
  answered: { en: "Answered", sw: "Imejibiwa", cls: "bg-paid/10 text-paid" },
  closed: { en: "Closed", sw: "Imefungwa", cls: "bg-cream-100 text-ink-600" },
};
