-- Term rollover: class teachers and transport staff see learners through the current
-- term's enrolments only, so last year's teacher no longer sees a promoted class.
create or replace function app.current_term(p_org uuid) returns uuid
language sql stable security definer set search_path = public, app as $$
  select id from terms where org_id = p_org and status = 'open' order by opens_on desc limit 1
$$;

create or replace function app.learner_visible(p_learner uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from learners l where l.id = p_learner and app.campus_ok(l.org_id, l.campus_id))
      or exists (
        select 1 from enrolments e join memberships m on m.org_id = e.org_id and m.user_id = auth.uid() and m.archived_at is null
        where e.learner_id = p_learner and e.term_id = app.current_term(e.org_id)
          and ((m.role = 'class_teacher' and e.stream_id = any (m.stream_ids))
            or (m.role = 'transport' and e.route_id = any (m.route_ids))))
$$;

drop policy if exists staff_read on assessment_results;
create policy staff_read on assessment_results for select to authenticated using (
  app.has_role(org_id, '{director,head}') or exists (
    select 1 from enrolments e join memberships m on m.org_id = assessment_results.org_id and m.user_id = auth.uid() and m.archived_at is null
    where e.learner_id = assessment_results.learner_id and e.term_id = app.current_term(e.org_id) and e.stream_id = any(m.stream_ids)));

-- Enrolments and optional items now change at rollover: keep every server's copy in sync.
do $$
declare t text;
begin
  foreach t in array array['enrolments','optional_subscriptions','fee_structures'] loop
    execute format('drop trigger if exists bump_version on public.%I', t);
    execute format('create trigger bump_version after insert or update or delete on public.%I for each row execute function app.bump_org_version()', t);
  end loop;
end $$;
