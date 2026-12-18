-- Document Intelligence (masterplan v3 §9). A school uploads a results sheet or class list
-- (Excel, PDF with text, Word or CSV). Shulife reads the table, matches each row to a learner
-- by admission number first, and holds the batch for review. Nothing reaches a family until
-- every exception is resolved and someone other than the uploader approves it. Each learner
-- then gets their own record; the original file and other learners' rows are never shown to
-- parents. Extraction runs on our own servers: no third-party OCR or AI (STOP gate 10).

create table document_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  term_id uuid references terms(id),
  title text not null,
  kind text not null default 'results' check (kind in ('results', 'report', 'other')),
  grade_code text not null,
  stream_ids uuid[] not null default '{}',      -- empty = every class of the grade
  file_name text not null,
  file_type text not null,
  file_size int not null,
  sha256 text not null,
  method text not null,                         -- xlsx, docx-table, pdf-text, csv …
  confidence numeric(4,2) not null,
  warnings jsonb not null default '[]',
  extracted jsonb not null,                     -- the table as read, so columns can be re-mapped
  header_row int not null,
  headers text[] not null,
  roles text[] not null,
  status text not null default 'review' check (status in ('review', 'awaiting_approval', 'distributed', 'revoked', 'discarded')),
  uploaded_by uuid not null,
  submitted_by uuid, submitted_at timestamptz,
  approved_by uuid, approved_at timestamptz,
  revoked_by uuid, revoked_at timestamptz, revoked_reason text,
  discarded_by uuid, discarded_at timestamptz, discarded_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on document_jobs (org_id, created_at desc);
create unique index document_jobs_same_file on document_jobs (org_id, sha256) where status in ('review', 'awaiting_approval', 'distributed');

-- The original upload. No policy at all: only the server (service role) can read it.
create table document_sources (
  job_id uuid primary key references document_jobs(id),
  org_id uuid not null references organisations(id),
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table document_rows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  job_id uuid not null references document_jobs(id),
  row_no int not null,
  cells text[] not null,
  corrected jsonb not null default '{}',        -- {"3": "78"}: column index → corrected value
  admission text, name text,
  match_status text not null check (match_status in ('exact', 'probable', 'ambiguous', 'unmatched', 'duplicate', 'conflict', 'excluded')),
  method text not null,
  confidence numeric(4,2) not null,
  candidates jsonb not null default '[]',
  note text,
  learner_id uuid references learners(id),
  suggested_learner_id uuid references learners(id),   -- what matching proposed, kept for “undo”
  resolution text not null default 'pending' check (resolution in ('pending', 'auto', 'confirmed', 'assigned', 'excluded')),
  exclude_reason text,
  resolved_by uuid, resolved_at timestamptz,
  unique (job_id, row_no)
);
create index on document_rows (job_id);

-- One private record per learner per batch: the only thing a family ever sees.
create table document_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  job_id uuid not null references document_jobs(id),
  learner_id uuid not null references learners(id),
  row_id uuid not null references document_rows(id),
  fields jsonb not null,                        -- [{"label": "MAT", "value": "82"}]
  published_at timestamptz not null default now(),
  first_viewed_at timestamptz,
  revoked_at timestamptz, revoked_by uuid, revoked_reason text,
  unique (job_id, learner_id)
);
create index on document_records (org_id, learner_id);

create table document_events (
  id bigserial primary key,
  org_id uuid not null references organisations(id),
  job_id uuid not null references document_jobs(id),
  row_id uuid,
  action text not null,     -- uploaded, columns.mapped, row.confirmed, row.assigned, row.excluded, cell.corrected, submitted, approved, revoked, record.revoked, discarded
  before jsonb, after jsonb, reason text,
  actor uuid,
  at timestamptz not null default now()
);
create index on document_events (org_id, job_id, at);

-- ---------- Access ----------
do $$
declare t text;
begin
  foreach t in array array['document_jobs', 'document_sources', 'document_rows', 'document_records', 'document_events'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  foreach t in array array['document_jobs', 'document_rows', 'document_records', 'document_events'] loop
    execute format('grant select on %I to authenticated', t);
  end loop;
end $$;
-- Director and head see every batch; class teachers the batches for their own classes.
-- document_sources is deliberately left without a policy or grant.
create function app.can_see_document_job(job uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from document_jobs j where j.id = job and (
      app.has_role(j.org_id, '{director,head}') or exists (
        select 1 from memberships m where m.org_id = j.org_id and m.user_id = auth.uid() and m.archived_at is null and m.stream_ids && j.stream_ids)));
$$;
revoke all on function app.can_see_document_job(uuid) from public, anon;
grant execute on function app.can_see_document_job(uuid) to authenticated;
create policy staff_read on document_jobs for select to authenticated using (app.can_see_document_job(id));
create policy staff_read on document_rows for select to authenticated using (app.can_see_document_job(job_id));
create policy staff_read on document_records for select to authenticated using (app.can_see_document_job(job_id));
create policy staff_read on document_events for select to authenticated using (app.has_role(org_id, '{director,head}'));

create trigger touch before update on document_jobs for each row execute function app.touch();
create trigger audit after insert or update on document_jobs for each row execute function app.audit();
create trigger append_only before update or delete on document_events for each row execute function app.forbid_change();
