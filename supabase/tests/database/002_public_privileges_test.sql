begin;
select plan(5);
select function_privs_are('public','validate_public_qr',array['text'],'anon',array['EXECUTE'],'anonymous can validate QR only through RPC');
select function_privs_are('public','submit_public_maintenance_request',array['text','text','public.request_category','text','text'],'anon',array['EXECUTE'],'anonymous can submit through RPC');
select table_privs_are('public','assets','anon',array[]::text[],'anonymous has no direct asset privileges');
select table_privs_are('public','work_requests','anon',array[]::text[],'anonymous has no direct request table privileges');
select table_privs_are('public','audit_logs','anon',array[]::text[],'anonymous has no audit privileges');
select * from finish();rollback;
