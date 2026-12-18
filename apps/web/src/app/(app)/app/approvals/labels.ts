export const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Waiting for approval", cls: "bg-gold-500/20 text-navy-900" },
  approved: { label: "Approved and posted", cls: "bg-paid/15 text-navy-900" },
  rejected: { label: "Rejected", cls: "bg-due/10 text-due" },
  cancelled: { label: "Withdrawn", cls: "bg-cream-200 text-ink-600" },
  paid: { label: "Refund paid", cls: "bg-paid/15 text-navy-900" },
};
export const EFFECT: Record<string, string> = {
  waiver: "Lowers what the learner owes. Posted as a waiver line on their statement.",
  charge: "Adds a charge to the learner’s current-term invoice.",
  credit_apply: "Uses the family’s credit to pay what its children owe.",
  refund: "Takes the amount off the family’s credit. The school then pays it back through its own bank or M-Pesa; Shulife moves no money.",
  reversal: "Cancels the payment: its allocations are reversed and the receipt shows as reversed.",
  reallocate: "Undoes the payment’s allocation and returns it to the review queue, keeping its receipt number, so it can be assigned to the right family.",
};
export const DONE: Record<string, string> = {
  requested: "Request sent for approval. Nothing has been posted yet.",
  approved: "Approved. The change is now on the statement.",
  rejected: "Rejected. Nothing was posted.",
  cancelled: "Request withdrawn.",
  paid: "Refund recorded as paid.",
  claim: "The family has been told.",
  email: "Email saved. A parent who signs in with it is linked to this family, if your school allows automatic linking.",
};
