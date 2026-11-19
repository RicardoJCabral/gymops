# GymOps automated testing

## Commands
- `npm run check`: TypeScript.
- `npm run test:unit`: Vitest unit tests.
- `npm run test:unit:coverage`: unit tests with thresholds.
- `npm run test:e2e`: Playwright web tests.
- `npm run test:db`: pgTAP tests; requires the local Supabase stack/Docker.
- `npm run validate`: TypeScript + unit tests. Safe on every development machine.
- `npm run validate:full`: TypeScript + unit + database + E2E. Requires Docker and Playwright browsers.

## GitHub secrets
Repository Settings > Secrets and variables > Actions:
- `EXPO_PUBLIC_SUPABASE_URL`: gymops-dev project URL.
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable key, never secret/service-role.
- `E2E_ADMIN_EMAIL`: dedicated test administrator, not the founder's personal account.
- `E2E_ADMIN_PASSWORD`: strong dedicated test password.

Never add `SUPABASE_SERVICE_ROLE_KEY` to Expo, Playwright or repository variables.

## Database tests
`npm run test:db` targets a local Supabase stack and rolls tests back. It must not test destructive scenarios against gymops-dev. Install Docker Desktop before local database tests.

## Post-deployment
In GitHub Actions, run `Post-deployment smoke test`, enter the deployed preview/production URL and download the Playwright report if a step fails.

## Current coverage
- Domain validation: auth, onboarding, assets, public requests.
- Public shell: sign-in and invalid QR privacy.
- Authenticated smoke: login and dashboard navigation when CI credentials exist.
- Database contract: required tables, indexes, RPCs and exact RLS policy inventory.
- Anonymous privilege checks.

## Next tests
Seed two organizations locally and add behavioral tenant-isolation tests, full QR-to-WO E2E fixtures, invitation Edge Function integration and mobile Maestro flows.
