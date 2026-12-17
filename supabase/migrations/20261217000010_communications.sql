-- Communication centre (masterplan v3 §6–7): notices with a lifecycle and per-family
-- recipient records, calendar events with RSVP, and parent enquiries routed to staff.
-- Recipients are a snapshot taken when a notice or event is published, so a family's
-- view never changes because the audience rules or class lists changed later.

-- ---------- Notices ----------
alter table notices
  add column status text not null default 'published'
    check (status in ('draft', 'awaiting_approval', 'published', 'archived', 'withdrawn')),
  add column priority text not null default 'routine' check (priority in ('routine', 'important', 'urgent')),
  add column category text not null default 'general'
    check (category in ('general', 'academic', 'finance', 'event', 'emergency', 'closure')),
  add column requires_ack boolean not null default false,
  add column response_prompt text,               -- optional question parents can answer
  add column audience_label text,
  add column expires_at timestamptz,
  add column published_at timestamptz,
  add column published_by uuid,
  add column updated_at timestamptz not null default now();

create table notice_recipients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  notice_id uuid not null references notices(id),
  family_id uuid not null references families(id),
  learner_ids uuid[] not null default '{}',      -- which of the family's children it concerns
  read_at timestamptz,                           -- the parent opened the notice in Shulife
  acknowledged_at timestamptz,
  response text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (notice_id, family_id)
);
create index on notice_recipients (org_id, family_id);

-- ---------- Calendar events ----------
alter table events drop constraint if exists events_kind_check;
alter table events add constraint events_kind_check
  check (kind in ('exam', 'trip', 'report_collection', 'term_end', 'other', 'meeting', 'sports', 'holiday', 'closure', 'fee_deadline', 'academic', 'event'));
alter table events
  add column description text,
  add column location text,
  add column starts_at timestamptz,
  add column ends_at timestamptz,
  add column all_day boolean not null default true,
  add column status text not null default 'published' check (status in ('draft', 'published', 'cancelled')),
  add column rsvp boolean not null default false,
  add column audience_label text,
  add column published_at timestamptz,
  add column updated_at timestamptz not null default now();

create table event_recipients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  event_id uuid not null references events(id),
  family_id uuid not null references families(id),
  response text check (response in ('yes', 'no', 'maybe')),
  note text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, family_id)
);
create index on event_recipients (org_id, family_id);

-- ---------- Enquiries ----------
alter table inbox_threads drop constraint if exists inbox_threads_tag_check;
alter table inbox_threads add constraint inbox_threads_tag_check check (tag in ('fees', 'transport', 'general', 'academic', 'other'));
alter table inbox_threads drop constraint if exists inbox_threads_status_check;
alter table inbox_threads add constraint inbox_threads_status_check check (status in ('open', 'answered', 'closed'));
alter table inbox_threads
  add column subject text,
  add column last_message_at timestamptz not null default now(),
  add column closed_at timestamptz;
alter table inbox_messages add column author_name text;
create index on inbox_threads (org_id, status, last_message_at desc);
create index on inbox_threads (org_id, family_id);

-- ---------- Access ----------
-- Parents have no database accounts yet: the website serves them through the service
-- connection after checking their signed family link. Staff read through RLS.
alter table notice_recipients enable row level security;
alter table notice_recipients force row level security;
alter table event_recipients enable row level security;
alter table event_recipients force row level security;
revoke all on notice_recipients, event_recipients from anon;
grant select on notice_recipients, event_recipients to authenticated;
grant all on notice_recipients, event_recipients to service_role;
create policy staff_read on notice_recipients for select to authenticated using (app.office(org_id));
create policy staff_read on event_recipients for select to authenticated using (app.is_staff(org_id));

create trigger touch before update on notices for each row execute function app.touch();
create trigger touch before update on events for each row execute function app.touch();
-- Publication and edits of notices and events are audited (§15.5).
create trigger audit after insert or update on notices for each row execute function app.audit();
create trigger audit after insert or update on events for each row execute function app.audit();
