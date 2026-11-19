# Mandatory validation after every deployment

Run after every code or database deployment:

```powershell
npm run validate
npm run db:status
npm run test:e2e -- --project=chromium
```

For Edge Function changes also run:

```powershell
npx supabase functions deploy invite-user --remote
npx supabase functions list
```

Then manually smoke-test the changed critical workflow. For user invitations: sign in as Organization Admin, invite a disposable Technician, verify Team & Access shows the active membership, and assign the Technician to a Work Order.

Database/RLS tests run in GitHub Actions because the workstation has no Docker. Confirm the `GymOps database and RLS tests` workflow is green after push.
