begin;
select plan(4);
select has_function('public','get_asset_detail',array['uuid'],'asset detail RPC exists');
select function_privs_are('public','get_asset_detail',array['uuid'],'authenticated',array['EXECUTE'],'authenticated can request accessible asset');
select ok(position('archived_at' in pg_get_functiondef('public.get_asset_detail(uuid)'::regprocedure))>0,'archived state is returned');
select ok(position('operational_status::text' in replace(pg_get_functiondef('public.get_asset_detail(uuid)'::regprocedure),' ',''))>0,'status return does not depend on a guessed enum type');
select * from finish();
rollback;
