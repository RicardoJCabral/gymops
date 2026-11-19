begin;select plan(5);
select has_function('public','update_organization_user_profile',array['uuid','text','public.membership_role','public.record_status'],'secure profile edit RPC exists');
select function_privs_are('public','update_organization_user_profile',array['uuid','text','public.membership_role','public.record_status'],'authenticated',array['EXECUTE'],'authenticated may execute guarded edit RPC');
select function_privs_are('public','update_organization_user_profile',array['uuid','text','public.membership_role','public.record_status'],'anon',array[]::text[],'anonymous cannot edit users');
select ok(position('user.profile_updated' in pg_get_functiondef('public.update_organization_user_profile(uuid,text,public.membership_role,public.record_status)'::regprocedure))>0,'profile changes are audited');
select ok(position('Organization Admin role changes require' in pg_get_functiondef('public.update_organization_user_profile(uuid,text,public.membership_role,public.record_status)'::regprocedure))>0,'admin demotion is blocked');
select * from finish();rollback;
