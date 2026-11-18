# Architecture decision record 0001

## Decision
Use a universal Expo/React Native TypeScript client and Supabase (PostgreSQL/Auth/Storage) backend. Tenant isolation is defense-in-depth: server-side authorization plus PostgreSQL RLS.

## Boundaries
UI must not contain authorization rules. Domain validation lives outside screens. Database policies are the final data-access control. Privileged credentials never enter client bundles.

## Open PRD decisions
The 10 open business questions in PRD section 12 remain open. This baseline does not encode them silently.
