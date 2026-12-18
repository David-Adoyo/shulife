export const JOB_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  review: { label: "In review", cls: "bg-gold-500/20 text-navy-900", help: "Check every highlighted row, then send the batch for approval. Families see nothing yet." },
  awaiting_approval: { label: "Waiting for approval", cls: "bg-navy-900/10 text-navy-900", help: "The director or head teacher (not the person who uploaded it) approves, and each family then receives only their own child’s record." },
  distributed: { label: "Sent to families", cls: "bg-paid/15 text-navy-900", help: "Each family can see their own child’s record in the Family Hub. Withdraw it here if something was wrong." },
  revoked: { label: "Withdrawn", cls: "bg-due/10 text-due", help: "Families no longer see these records." },
  discarded: { label: "Discarded", cls: "bg-cream-200 text-ink-600", help: "This upload was thrown away before anything was sent. The file has been deleted." },
};
export const MATCH_LABEL: Record<string, { label: string; cls: string }> = {
  exact: { label: "Matched by admission number", cls: "bg-paid/15 text-navy-900" },
  probable: { label: "Name only: confirm", cls: "bg-gold-500/25 text-navy-900" },
  ambiguous: { label: "Several possible learners", cls: "bg-gold-500/25 text-navy-900" },
  unmatched: { label: "No learner found", cls: "bg-due/10 text-due" },
  duplicate: { label: "Same learner on two rows", cls: "bg-due/10 text-due" },
  conflict: { label: "Admission number and name disagree", cls: "bg-due/10 text-due" },
  excluded: { label: "Total or average row", cls: "bg-cream-200 text-ink-600" },
};
export const RESOLUTION_LABEL: Record<string, string> = { pending: "Needs a decision", auto: "Matched", confirmed: "Confirmed", assigned: "Learner chosen", excluded: "Left out" };
export const EVENT_LABEL: Record<string, string> = {
  uploaded: "Uploaded", "columns.mapped": "Columns changed", "row.confirmed": "Match confirmed", "row.assigned": "Learner chosen", "row.excluded": "Row left out", "row.reopened": "Decision undone",
  "cell.corrected": "Value corrected", submitted: "Sent for approval", returned: "Sent back to review", approved: "Approved and sent to families", revoked: "Withdrawn from families", "record.revoked": "One record withdrawn", discarded: "Discarded",
};
