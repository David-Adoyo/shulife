-- Finance controls (masterplan v3 §10.6–10.9). Sensitive money changes are requested by one
-- person and approved by another before anything is posted. Nothing here moves money: a
-- refund is approved in Shulife and paid out through the school's own bank or M-Pesa process.

create table finance_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  kind text not null check (kind in (
    'waiver',        -- reduce what a learner owes (bursary, discount, correction)
    'charge',        -- add a charge to a learner's current invoice
    'credit_apply',  -- use a family's credit against what its children owe
    'refund',        -- pay a family's credit back (outside Shulife)
    'reversal',      -- a payment that never arrived or bounced: cancel it
    'reallocate'     -- a payment matched to the wrong family: undo and send back for review
  )),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'paid')),
  family_id uuid references families(id),
  learner_id uuid references learners(id),
  payment_id uuid references payments(id),
  invoice_line_id uuid references invoice_lines(id),
  fee_item_id uuid references fee_items(id),
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null check (length(trim(reason)) >= 3),
  evidence text,
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text,
  paid_ref text, paid_by uuid, paid_at timestamptz,
  posted jsonb,                                   -- what approval wrote, for traceability
  updated_at timestamptz not null default now(),
  check (decided_by is null or decided_by <> requested_by),   -- nobody approves their own request
  check (kind not in ('reversal', 'reallocate') or payment_id is not null),
  check (kind not in ('waiver', 'charge') or learner_id is not null),
  check (kind not in ('credit_apply', 'refund') or family_id is not null)
);
create index on finance_requests (org_id, status, requested_at desc);
create unique index finance_requests_one_open_per_payment on finance_requests (payment_id) where status = 'pending';

-- Ledger entries posted by an approved request point back to it.
alter table ledger_entries add column request_id uuid references finance_requests(id);
alter table allocations add column request_id uuid references finance_requests(id);

create table finance_events (
  id bigserial primary key,
  org_id uuid not null references organisations(id),
  request_id uuid not null references finance_requests(id),
  action text not null,   -- requested, approved, rejected, cancelled, paid
  note text,
  actor uuid,
  at timestamptz not null default now()
);
create index on finance_events (org_id, request_id);

-- "I've paid but it isn't showing" (§10.6, §10.10). A parent gives the transaction code; staff
-- see the claim next to the payment. The parent never learns anything about another family.
create table payment_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id),
  family_id uuid not null references families(id),
  provider_ref text not null check (provider_ref ~ '^[A-Z0-9]{6,20}$'),
  amount_cents bigint not null check (amount_cents > 0),
  paid_on date,
  note text,
  status text not null default 'open' check (status in ('open', 'matched', 'closed')),
  payment_id uuid references payments(id),
  staff_note text,
  resolved_by uuid, resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, family_id, provider_ref)
);
create index on payment_claims (org_id, status);

-- ---------- Access ----------
do $$
declare t text;
begin
  foreach t in array array['finance_requests', 'finance_events', 'payment_claims'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('grant select on %I to authenticated', t);
    execute format('create policy finance_read on %I for select to authenticated using (app.has_role(org_id, ''{director,head,bursar}''))', t);
  end loop;
end $$;

create trigger touch before update on finance_requests for each row execute function app.touch();
create trigger touch before update on payment_claims for each row execute function app.touch();
create trigger audit after insert or update on finance_requests for each row execute function app.audit();
create trigger audit after insert or update on payment_claims for each row execute function app.audit();
create trigger append_only before update or delete on finance_events for each row execute function app.forbid_change();
-- A decided request can't be changed again, except recording that an approved refund was paid.
create or replace function app.finance_request_final() returns trigger language plpgsql set search_path = public, app as $$
begin
  if tg_op = 'DELETE' then raise exception 'finance requests are never deleted' using errcode = 'P0001'; end if;
  if old.status in ('rejected', 'cancelled', 'paid') or (old.status = 'approved' and not (old.kind = 'refund' and new.status = 'paid')) then
    raise exception 'this request has already been decided' using errcode = 'P0001';
  end if;
  if new.amount_cents <> old.amount_cents or new.kind <> old.kind or new.requested_by <> old.requested_by then
    raise exception 'a request''s amount, type and requester are fixed' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger final before update or delete on finance_requests for each row execute function app.finance_request_final();
