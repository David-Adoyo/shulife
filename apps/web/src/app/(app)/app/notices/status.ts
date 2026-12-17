/** Notice status labels and colours for staff screens. */
export const STATUS: Record<string, [string, string]> = {
  draft: ["Draft", "bg-cream-100 text-ink-600"],
  awaiting_approval: ["Awaiting approval", "bg-gold-200 text-navy-900"],
  published: ["Published", "bg-paid/10 text-paid"],
  scheduled: ["Scheduled", "bg-navy-100 text-navy-900"],
  archived: ["Archived", "bg-cream-100 text-ink-600"],
  withdrawn: ["Withdrawn", "bg-due/10 text-due"],
};

/** A published notice whose time hasn't come yet shows as scheduled. */
export const shownStatus = (n: { status: string; publishedAt: string | null }) => (n.status === "published" && n.publishedAt && Date.parse(n.publishedAt) > Date.now() ? "scheduled" : n.status);
