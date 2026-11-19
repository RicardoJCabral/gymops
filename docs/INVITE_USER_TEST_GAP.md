# Invite-user regression and test gap

The initial automated suite did not exercise the hosted `invite-user` Edge Function. Unit tests covered domain schemas, Playwright covered login/navigation/public QR privacy, and pgTAP was designed for a local Supabase stack but could not run on the current workstation because Docker is unavailable. None of those tests invoked Supabase Auth Admin `inviteUserByEmail` or verified the multi-step side effects across `auth.users`, `profiles`, `memberships`, and `audit_logs`.

This fix makes invitation idempotent: retries reuse an existing Auth user, upsert the profile, create or reactivate/update organization membership, and audit the membership id. It also returns the real Edge Function error to the UI.

Required future CI integration test: deploy `invite-user` into an isolated Supabase test project/local CI stack, invite a disposable technician, retry the same invite, assert exactly one auth user and one membership, then remove the fixture.
