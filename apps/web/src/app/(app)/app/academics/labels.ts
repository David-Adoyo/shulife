/** Labels for academic screens. */
export const KIND_LABEL: Record<string, string> = { exam: "Exam", cat: "Continuous assessment (CAT)", assignment: "Assignment", project: "Project", report: "End-of-term report" };
export const ASSESSMENT_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  draft: { label: "Draft", cls: "bg-cream-100 text-ink-600", help: "Marks can be entered and changed. Parents can’t see anything." },
  submitted: { label: "Submitted", cls: "bg-gold-200 text-navy-900", help: "Waiting for the director or head teacher to check and approve. Parents can’t see anything." },
  approved: { label: "Approved", cls: "bg-navy-100 text-navy-900", help: "Checked and approved, not yet published. Parents can’t see anything." },
  published: { label: "Published", cls: "bg-paid/10 text-paid", help: "Parents can see their own child’s results." },
  withdrawn: { label: "Withdrawn", cls: "bg-due/10 text-due", help: "Taken down. Parents can no longer see these results." },
};
