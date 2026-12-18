# Shulife audit against Masterplan v3

Date: 17 December 2026. Scope: the repository on branch `claude/kind-pascal-e3gucs`, the live deployment (Vercel project `shulife`, Supabase project `tvlowbpfdsdlijbepxeu`) and `Shulife_Final_Masterplan_v3.md`.

This is an evolution of the existing application, not a rebuild. The stack (Next.js 15 App Router, TypeScript, Supabase Postgres with RLS, npm workspaces) is sound and stays.

## 1. What exists and works today

| Area | What's built | Evidence |
|---|---|---|
| Platform | Multi-school (`org_id` on every row), multi-campus, per-request school resolution, school switcher, Shulife admin console that creates schools and invites directors | Local end-to-end setup test (24 checks), live deploy |
| Identity | Supabase Auth for staff: email + password, TOTP required for director/head/bursar, invitations, password reset | Live sign-in tested |
| Roles | director, head, bursar, front office, class teacher (+ sponsor, transport in schema); permissions in app (`can.*`) mirrored by Postgres RLS | `packages/db/test/rls.test.sql` (all pass) |
| School setup | Six-step saved wizard: details and Paybills, classes and term, fee grid, learner import (families by shared phone, opening balances), term invoicing, callback URLs and go-live | `/setup/` |
| Finance | Integer-cent append-only ledger, immutable payments and receipts, idempotent M-Pesa callbacks, admission-number/family-code/phone/name matching with review queue (auto only at ≥90 confidence and ≥15 margin), sibling allocation rules, manual cash/cheque receipts, statements and receipt PDFs with QR verification, payment plans, clearance, cash projection | 68 core unit tests, 4 Postgres tests, two-server load test (1,200 payments, none lost) |
| Data sync | Per-school copy in memory, change counter (`org_versions`) checked on each read, per-school advisory lock for writes | Load test |
| Parent access | Signed, expiring family link (no password) to a mobile page with balance, children, statement, receipts, plan; WhatsApp BALANCE/SALIO keyword replies for registered numbers | Demo + real school |
| Messaging jobs | Daily job: fee reminders (dry run until SMS/WhatsApp keys exist), 07:00 director email summary | `/api/jobs/reminders` |
| Email | Resend module, demo-booking alerts, branded Supabase Auth templates (switch-over waits for DNS) | `docs/RUNBOOK.md` |
| Mobile | Expo app for director and bursar (summary, review queue, cash receipts with offline queue) | `apps/mobile` |
| Security | RLS on 57+ tables, service key server-only, audit log table + triggers, secrets in Vercel as sensitive variables, old exposed key revoked | Supabase advisors clean |

## 2. Gaps against v3, by masterplan section

**Communication (§6–7) — the core of v3, and the biggest gap.** Tables for notices, events, consent and an enquiries inbox exist, but the app only shows fictional demo data from memory. Staff cannot publish a real notice, nothing is targeted or stored per family, there is no read/acknowledgement tracking, no calendar, and parents cannot send an enquiry.

**Parent experience (§5).** One long page. Problems found:
- The **"Pay now" button is misleading**: it shows "We'll send an M-Pesa prompt" but no prompt is sent (no live STK integration; STOP gate 4).
- Only the first child's statement is shown; there is no per-child view.
- Family balance mixes outstanding amounts and credit; credit isn't shown separately (§10.3).
- Every family sees the same demo notices; "Demo data" is printed in the footer for real schools.
- No navigation, no calendar, no enquiries, no document list.
- Parents have no account: access is a signed family link. This works and is kept, but v3 §5.1 asks for verified parent accounts linked child by child with school approval (see §4, decisions).

**Academics (§8)** — not built: subjects, assessments, results, report cards, attendance, publication workflow.

**Document Intelligence (§9)** — not built. The CSV learner importer and the payment matcher are reusable pieces (admission-number-first, fuzzy names as suggestions only).

**Finance (§10)** — largely done. Missing: maker-checker approval for adjustments/credit transfers/refunds (the `adjustments` table and its approval trigger exist; no UI), carry-forward of opening-balance credits onto invoices, parent-visible "awaiting review" status for their own unmatched payments, bank-statement import UI.

**Notifications (§11)** — in-app notification centre missing; SMS/WhatsApp adapters exist but are dry-run.

**Reports (§13)** — collection reports exist; communication and academic reports missing.

**Roles (§3)** — no Academic/Teacher-with-subjects, no Finance approver distinct from bursar, no Communications role distinct from front office. Restricted contacts (§3.7) not modelled.

## 3. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Misleading "Pay now" on the parent page | High (trust, §10.10) | Remove now; show Paybill instructions only until a live STK integration is approved |
| Parent link is a bearer token: anyone holding it sees the family | Medium | Links expire (30 days), are signed, and show only that family. Next: parent accounts with OTP (needs SMS provider: STOP gate 9 for testing) |
| Demo notices/events shown to real families | Medium | Show only data stored for the family's school |
| In-memory per-school copy on each server | Low–medium | Version check per read; fine to thousands of learners; revisit beyond that |
| Supabase auth email limited to a few per hour until shulife.co.ke DNS | Medium (onboarding) | Add DNS records; script ready |
| No backups/restore drill documented for Supabase | Medium | Phase 7 item; Supabase daily backups exist on paid plans only |

## 4. Decisions that need the owner (STOP gates)

1. **Parent accounts** (§5.1, STOP gate 8): introduce phone/email-verified parent accounts with school-approved child links, alongside the existing links. Recommended, after an SMS provider is chosen.
2. **SMS/WhatsApp provider and sending to real parents** (STOP gate 9): communications are built in-app first; nothing is sent by SMS/WhatsApp until approved.
3. **OCR / AI extraction provider** for scanned PDFs (STOP gate 10): Document Intelligence starts with Excel/CSV and text-based files processed on our own servers.
4. **Live M-Pesa STK push** (STOP gate 4): needs the school's Daraja credentials.
5. **Pricing and module packaging** (§17, STOP gate 13): unchanged; no prices published.

## 5. Delivery plan

Each increment keeps every existing journey working and is tested before the next starts.

| # | Increment | Masterplan | Acceptance |
|---|---|---|---|
| 1 | **Communication centre and Family Hub** — notices with audience, priority, schedule, expiry, acknowledgement/response; per-family recipient records with read and acknowledged times; calendar and events with RSVP; parent enquiries routed to staff; parent hub with Home, Updates, Calendar, Children, Fees, Enquiries in EN/SW; remove the fake Pay button; per-child statements with credit shown separately | §5, §6, §7, §10.3, §10.10 | A family sees only notices addressed to it; reading ≠ delivery; acknowledgements recorded per family; staff see counts per notice; enquiries round-trip |
| 2 | **Academics** — subjects, assessments per term, marks entry and CSV import, draft → approved → published, withdrawal; parent view of published results only; attendance (opt-in) | §8 | Drafts never visible to parents (tested by URL manipulation) |
| 3 | **Document Intelligence** — Excel/CSV/text-PDF/DOCX ingestion, admission-number-first matching, fuzzy suggestions, exception queue, corrections with history, approval, per-learner generated records, distribution and revocation, full audit | §9 | No parent can reach the source file or another learner's row |
| 4 | **Finance controls** — maker-checker adjustments, credit carry-forward/transfer/refund requests, parent "payment under review" status, bank statement import | §10.6–10.9 | Nobody approves their own request; balances reconcile to ledger |
| 5 | **Parent accounts and notifications** — verified parent sign-in, child linking with school approval, in-app notification centre, SMS/WhatsApp/email delivery with status (after approvals) | §5.1, §11 | STOP gates 8–9 approved first |
| 6 | **Reports, roles, hardening** — communication/academic reports, finer roles (communications, finance approver, academic), restricted contacts, backups, monitoring | §3, §13, §15, Phase 7 | Role matrix tests |

Progress against this plan is recorded at the end of this file.

## 6. Progress log

- 17 Dec 2026 — Audit written. Increment 1 started.
- 17 Dec 2026 — **Increment 1 delivered** (communication centre and Family Hub):
  - Migration 0010: notice lifecycle (draft, awaiting approval, published, scheduled, archived, withdrawn), priority, type, acknowledgement and question; `notice_recipients` (one row per family, with opened/acknowledged/answer times); events with time, place, audience and RSVP (`event_recipients`); enquiries with subject, category and status. Audiences are resolved to families when published and stored.
  - Staff: Notices (audience picker with live family count, confirmation for whole-school/urgent, drafts, scheduling, expiry, class-teacher notices need someone else's approval, archive and withdraw with reason), notice page with per-family opened/acknowledged/answer, Calendar, Enquiries queue with replies. Notices and events are audited.
  - Parents: Family Hub with Home (needs your attention, children, fees summary, coming up, latest), Updates (open, acknowledge, answer), Calendar (RSVP), Fees (per-child balances, credit shown separately, how to pay, per-child statements with line types, receipts), Ask the school. English and Kiswahili.
  - Removed the misleading "Pay now" button (no M-Pesa prompt was ever sent).
  - Fixed: a new school's opening balances were left off parents' statements (setup recorded them with the ledger kind reserved for term close).
  - Tests: 5 new database tests (targeting, drafts/scheduled/withdrawn hidden, self-approval refused, RSVP and enquiry privacy), 2 statement tests, browser test of the whole staff-to-parent loop including address tampering (19 of 20 checks; the 20th was a test timing issue, verified by hand), offline demo regression suite unchanged.
  - Not yet: SMS/WhatsApp/email alerts for notices (STOP gate 9), attachments, parent accounts (STOP gate 8), staff family timeline, communication reports.
- 18 Dec 2026 — **Increment 2 delivered** (academics and attendance, §8):
  - Migration 0011: subjects, school-defined grading bands (neutral EE/ME/AE/BE defaults until changed), assessments per term and grade/classes, per-learner results, an append-only change log, a daily attendance register, and per-school module switches (attendance is off until the school turns it on). Access: director, head and class teachers (own classes only); finance and front-office staff have no academic access.
  - Workflow: draft → submitted → approved → published, with withdraw and reopen (both need a reason). The approver can't be the person who submitted. Marks can only change in draft; every change to an existing mark is logged with old and new values.
  - Staff: Academics (subjects, grading bands, attendance switch; new assessment; marks grid; paste from Excel matched by admission number only, unmatched numbers listed back; status actions; history) and Attendance (class register by date, no future dates).
  - Parents: Learning tab in the Family Hub with each child's published results (marks, band, teacher's comment) and attendance, in English and Kiswahili.
  - Fixed: pasting from Excel (tab-separated) wasn't understood by the importer; the learner import had the same problem.
  - Tests: 4 database tests (drafts/submitted/approved/withdrawn never visible to parents, self-approval refused, teacher scope, maximum mark, corrections logged, append-only log, attendance rules) and a browser test of the whole teacher → head → parent loop including address tampering (all checks pass; one intermittent React hydration warning seen once and not reproduced).
  - Not yet: report-card PDFs, notifying parents when results are published, subject-teacher assignments (today class teachers mark all subjects for their class), timetable, academic reports.
- 18 Dec 2026 — **Increment 3 delivered** (Document Intelligence, §9):
  - Reading files: Excel (.xlsx), Word (.docx tables), PDFs with selectable text, and CSV/tab-separated text, up to 4 MB, all on Shulife's own servers (no third-party OCR or AI, STOP gate 10). Old .xls/.doc files and scanned PDFs are refused with a plain explanation. The Excel/Word reader uses `fflate` 0.8.3 rather than `exceljs`/`mammoth`, whose `unzipper` dependency has an open path-traversal advisory.
  - Matching (`@shulife/core` docmatch): header row and column roles detected; rows matched by admission number within the chosen grade/classes. A number belonging to a learner outside them, or whose name clearly disagrees, is a conflict; name-only matches are suggestions; the same learner on two rows marks both as duplicates; total/average rows are left out automatically.
  - Migration 0012: `document_jobs`, `document_sources` (the uploaded file: no grant or policy for signed-in users, server only), `document_rows` (original cells, corrections kept separately), `document_records` (one per learner per batch, the only thing families see, with first-opened time and withdrawal), `document_events` (append-only). The same file can't be uploaded twice while active.
  - Workflow: review (confirm, choose the learner, or leave out with a reason; correct values; re-map columns) → sent for approval (every row decided) → approved by a director or head who didn't upload or send it → each family sees their own child's record in the Learning tab. Whole batches or single records can be withdrawn with a reason; undistributed uploads can be discarded, which deletes the file.
  - Access: director and head see all batches; class teachers upload and review only for their own classes; bursar and front office have no access.
  - Tests: 9 matching unit tests, 5 extraction tests, 3 database tests (exceptions held, scope and duplicate rules, second-person approval, only own row reaches each family, corrections, withdrawal, discard deletes the file, append-only history), 4 access-rule checks, and a browser test of teacher upload → head approval → parents, including address tampering and a forged link (25 of 25 checks).
  - Not yet: scanned PDFs and photos (needs OCR, STOP gate 10), downloadable per-learner PDFs, notifying families when a record arrives (STOP gate 9), retention period for uploaded files.

### Increment 4: finance controls (§10.6–10.9) — 2026-12-18

- **Maker-checker requests** (`finance_requests`, migration 0013): waivers, extra charges, applying family credit, refunds, payment reversals and moving a payment to another family. Bursar, head or director can ask; only the director or head can approve, and never their own request (database check). Approval re-checks the balance or credit at that moment. Rejecting needs a note. Every step goes to the append-only `finance_events`.
- **Posting stays append-only:** waivers and reversals are new ledger lines tied to the request (`request_id`); a moved payment's allocations are reversed, it returns to the review queue with its original receipt number, and the learned phone link is dropped.
- **Refunds:** approval takes the amount off the family's credit; the bursar then records the bank or M-Pesa reference when the school pays it. Shulife moves no money.
- **Parents — "Paid but it isn't showing?":** a parent gives the M-Pesa or bank code; if the payment is already theirs it says so with the receipt, otherwise it shows "Under review" and staff see what Shulife found (in review, on another family, reversed, not found). The parent is never told which family a payment went to. Staff close a claim with a note the parent sees.
- **Bank statement import** (`/app/payments/import/`): Excel or CSV from online banking; finds the header row under the bank's title lines, reads day-first dates and "45,000.00" amounts, skips debits, zero credits and lines already imported, previews which family each line matches, then ingests through the same matching as M-Pesa.
- **Checks:** db 28/28 + RLS, core 80, demo 12; browser test of the whole loop 21/21; documents, academics and offline regressions pass; Family Hub 19/20 (the known calendar timing check).
- **Not done:** approval limits by amount, a second approver for large refunds, a printable adjustments register, and bank reconciliation of cash deposits against statements.

### Increment 5: parent sign-in (§5.1, §3.7, §15.3) — 2026-12-19

Owner decisions (STOP gate 8): parents verify an **email address** for now (SMS later); a parent is linked **automatically when their verified email is already on the school's guardian record** (each school can switch this off), otherwise staff approve; the **older private family links keep working** until each school turns them off.

- **Sign-in** (`/family/sign-in/`): a one-time email link, no password. The reply never says whether an address is known. Parent accounts are created server-side because public sign-up stays closed (staff are invited).
- **My children** (`/family/`): approved families with each child's name and class; open the Family Hub through a session link that only works while that parent is signed in and still approved, so removing access takes effect immediately. Requests show as "Waiting for the school"; rejections and removals show the school's note. English and Kiswahili.
- **Add a child:** school, admission number, child's first name, relationship. Wrong and right guesses get the same answer; 10 attempts a day and 5 open requests per parent.
- **Staff — Parent access** (`/app/parents/`): requests with what the parent typed, the learner it matches, every child the approval would open, and the contacts on record to call back. Director, head or front office approve or reject (reason required, shown to the parent) and can remove access (reason kept). Unmatched requests can be approved by entering the right admission number. Settings (director): automatic linking, and whether old private links still work.
- **Guardian emails:** now saved from the class-list import's "Parent email" column and editable on each family's page.
- **Records:** `parent_links` (state machine enforced in the database: a closed request can't reopen; approved access can only be revoked), append-only `parent_link_events`, and `parent_link_attempts`. RLS: parents read only their own links; the office reads its school's; nobody writes directly.
- **Checks:** db 34/34 + RLS (parent cases added); browser test 20/20 (auto-link, no cross-family access, forged session links refused, approval and rejection, revocation closes an open hub at once, links switch off and on); finance 22/22, documents 25/25, academics 23/23, offline all pass; Family Hub 19/20 (known calendar timing check).
- **Depends on:** Supabase's built-in mailer sends at most 2 emails an hour for the whole project. Real use needs the shulife.co.ke DNS records so sign-in emails go through Resend.
