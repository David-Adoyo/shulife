-- Removes the demo school ("Mlima Academy", is_demo = true) and everything belonging to it.
-- Every school-owned table has an org_id column, so this finds them from the catalogue and
-- stays correct as tables are added. History tables are append-only, so their triggers are
-- switched off for this transaction only. Run as the postgres user.
begin;
set local session_replication_role = replica;
do $$
declare
  demo uuid := (select id from organisations where is_demo order by created_at limit 1);
  t text;
begin
  if demo is null then raise notice 'No demo school found'; return; end if;
  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'org_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('delete from public.%I where org_id = $1', t) using demo;
  end loop;
  delete from organisations where id = demo;
  raise notice 'Demo school removed';
end $$;
commit;
