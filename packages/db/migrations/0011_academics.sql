-- Academics (masterplan v3 §8): subjects, grading bands, assessments with a
-- draft → submitted → approved → published workflow, per-learner results with a change
-- log, and an optional attendance register. Parents only ever see published results.

alter table organisations add column modules jsonb not null default '{}'::jsonb; -- {"attendance": true}

create table subjects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  code text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  name text not null,
  grade_codes text[] not null default '{}',   -- empty = all grades
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(), created_by uuid,
  unique (org_id, code)
);

-- Grade bands as a share of the maximum mark. School-configurable; no curriculum hard-coded.
create table grading_bands (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  label text not null,               -- e.g. EE, ME, AE, BE  or  A, B, C
  description text,                  -- e.g. Exceeding expectations
  min_pct numeric(5,2) not null check (min_pct between 0 and 100),
  created_at timestamptz not null default now(),
  unique (org_id, label)
);

create table assessments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  term_id uuid not null references terms(id),
  name text not null,
  kind text not null default 'exam' check (kind in ('exam', 'cat', 'assignment', 'project', 'report')),
  grade_code text not null,
  stream_ids uuid[] not null default '{}',     -- empty = every stream of the grade
  subject_ids uuid[] not null,
  max_marks numeric(6,2) not null default 100 check (max_marks > 0),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'withdrawn')),
  submitted_by uuid, submitted_at timestamptz,
  approved_by uuid, approved_at timestamptz,
  published_by uuid, published_at timestamptz,
  withdrawn_by uuid, withdrawn_at timestamptz, withdrawn_reason text,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now()
);
create index on assessments (org_id, term_id);

create table assessment_results (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  assessment_id uuid not null references assessments(id),
  learner_id uuid not null references learners(id),
  subject_id uuid not null references subjects(id),
  marks numeric(6,2) check (marks >= 0),
  absent boolean not null default false,
  comment text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (assessment_id, learner_id, subject_id)
);
create index on assessment_results (org_id, learner_id);

-- Every change to a mark after it was first entered (§8.2 corrections are auditable).
create table academic_changes (
  id bigserial primary key,
  org_id uuid not null references organisations(id),
  assessment_id uuid not null references assessments(id),
  learner_id uuid, subject_id uuid,
  action text not null,              -- mark.changed, status.submitted, status.published, status.withdrawn, …
  before jsonb, after jsonb, reason text,
  actor uuid,
  at timestamptz not null default now()
);
create index on academic_changes (org_id, assessment_id, at);

create table attendance_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  learner_id uuid not null references learners(id),
  stream_id uuid references streams(id),
  on_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text,
  recorded_by uuid,
  recorded_at timestamptz not null default now(),
  unique (learner_id, on_date)
);
create index on attendance_records (org_id, stream_id, on_date);

-- ---------- Access ----------
do $$
declare t text;
begin
  foreach t in array array['subjects', 'grading_bands', 'assessments', 'assessment_results', 'academic_changes', 'attendance_records'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant all on %I to service_role', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
end $$;
-- Reference data: every staff member. Results, attendance and the change log: office roles
-- and class teachers for their own classes. Parents are served by the website after it
-- checks their family link, and only see published results.
create policy staff_read on subjects for select to authenticated using (app.is_staff(org_id));
create policy staff_read on grading_bands for select to authenticated using (app.is_staff(org_id));
create policy staff_read on assessments for select to authenticated using (app.is_staff(org_id));
create policy staff_read on assessment_results for select to authenticated using (
  app.has_role(org_id, '{director,head}') or exists (
    select 1 from enrolments e join memberships m on m.org_id = assessment_results.org_id and m.user_id = auth.uid() and m.archived_at is null
    where e.learner_id = assessment_results.learner_id and e.stream_id = any(m.stream_ids)));
create policy staff_read on attendance_records for select to authenticated using (
  app.has_role(org_id, '{director,head,front_office}') or exists (
    select 1 from memberships m where m.org_id = attendance_records.org_id and m.user_id = auth.uid() and m.archived_at is null and attendance_records.stream_id = any(m.stream_ids)));
create policy staff_read on academic_changes for select to authenticated using (app.has_role(org_id, '{director,head}'));

create trigger touch before update on assessments for each row execute function app.touch();
create trigger audit after insert or update on assessments for each row execute function app.audit();
-- The change log is append-only.
create trigger append_only before update or delete on academic_changes for each row execute function app.forbid_change();
