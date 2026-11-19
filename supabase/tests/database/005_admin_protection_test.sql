begin;select plan(4);
select has_function('public','complete_organization_invitation',array['uuid','uuid','text','text','public.membership_role'],'protected invitation completion RPC exists');
select function_privs_are('public','complete_organization_invitation',array['uuid','uuid','text','text','public.membership_role'],'authenticated',array['EXECUTE'],'authenticated may execute guarded RPC');
select function_privs_are('public','complete_organization_invitation',array['uuid','uuid','text','text','public.membership_role'],'anon',array[]::text[],'anonymous cannot execute guarded RPC');
select ok(position('invited_user=auth.uid()' in pg_get_functiondef('public.complete_organization_invitation(uuid,uuid,text,text,public.membership_role)'::regprocedure))>0,'RPC contains self-invite protection');
select * from finish();rollback;
