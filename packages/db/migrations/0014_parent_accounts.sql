-- Parent accounts (masterplan v3 §3.6–3.7, §5.1, §15.3). A parent signs in with a verified
-- email address and is linked to a family only when the school's rules allow it:
--   • automatically, when the verified email is already on the school's record for a guardian
--     of that family (each school can switch this off), or
--   • when a school staff member approves a request naming one of the family's learners.
-- Registration alone never grants access. Every link change is recorded.

alter table organisations
  add column parent_auto_link boolean not null default true,   -- link when the verified email is on record
  add column family_links_enabled boolean not null default true; -- the older private family links

create table parent_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  family_id uuid references families(id),          -- null until staff identify the family
  guardian_id uuid references guardians(id),       -- the school's guardian record, when known
  learner_id uuid references learners(id),         -- the learner the parent named
  -- What the parent typed, kept for staff to check (never shown back to the parent).
  given_admission text, given_first_name text, given_relationship text, given_phone text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked', 'cancelled')),
  method text check (method in ('email_on_record', 'staff_approved')),
  requested_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text,
  revoked_by uuid, revoked_at timestamptz, revoke_reason text,
  updated_at timestamptz not null default now(),
  check (status <> 'approved' or (family_id is not null and method is not null)),
  check (status not in ('rejected', 'revoked') or coalesce(decision_note, revoke_reason) is not null)
);
create index on parent_links (org_id, status, requested_at desc);
create index on parent_links (user_id);
-- One live link (pending or approved) per parent per family, and one open unidentified request at a time per school.
create unique index parent_links_one_live on parent_links (user_id, family_id) where status in ('pending', 'approved') and family_id is not null;

create table parent_link_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  link_id uuid not null references parent_links(id),
  actor uuid,
  action text not null check (action in ('requested', 'auto_linked', 'approved', 'rejected', 'revoked', 'cancelled')),
  note text,
  at timestamptz not null default now()
);
create index on parent_link_events (link_id, at);

-- Failed or attempted lookups, so guessing admission numbers is slowed down.
create table parent_link_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid references organisations(id),
  matched boolean not null,
  at timestamptz not null default now()
);
create index on parent_link_attempts (user_id, at desc);

alter table parent_links enable row level security;
alter table parent_links force row level security;
alter table parent_link_events enable row level security;
alter table parent_link_events force row level security;
alter table parent_link_attempts enable row level security;
alter table parent_link_attempts force row level security;
grant all on parent_links, parent_link_events, parent_link_attempts to service_role;
grant select on parent_links, parent_link_events to authenticated;
-- A parent sees their own links; the school office sees its school's.
create policy parent_links_read on parent_links for select to authenticated using (user_id = auth.uid() or app.office(org_id));
create policy parent_link_events_read on parent_link_events for select to authenticated using (app.office(org_id));
-- parent_link_attempts: service role only.

create trigger touch before update on parent_links for each row execute function app.touch();
create trigger audit after insert or update on parent_links for each row execute function app.audit();
create trigger append_only before update or delete on parent_link_events for each row execute function app.forbid_change();

-- A decided link can only move on to revoked (approved) — never back to pending or approved.
create or replace function app.parent_link_final() returns trigger language plpgsql set search_path = public, app as $$
begin
  if old.status in ('rejected', 'revoked', 'cancelled') then
    raise exception 'This access request is closed';
  end if;
  if old.status = 'approved' and new.status <> 'revoked' then
    raise exception 'Approved access can only be revoked';
  end if;
  if new.user_id <> old.user_id or new.org_id <> old.org_id then
    raise exception 'A link cannot be moved to another parent or school';
  end if;
  if old.status = 'approved' and new.family_id is distinct from old.family_id then
    raise exception 'An approved link cannot change family';
  end if;
  return new;
end $$;
create trigger parent_link_final before update on parent_links for each row execute function app.parent_link_final();
