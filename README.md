# GymOps

Initial executable baseline for the GymOps multi-tenant maintenance SaaS.

## Stack
- Expo / React Native / Web / TypeScript
- Expo Router
- Supabase Auth + PostgreSQL + Storage
- PostgreSQL RLS
- Zod
- PT-PT and EN localization baseline

## Bootstrap
1. Install Node.js LTS, Git, Expo tooling and Supabase CLI.
2. From this folder run: `npm install`
3. Run: `npx expo install @supabase/supabase-js react-native-url-polyfill expo-sqlite`
4. Copy `.env.example` to `.env.local` and add the Supabase URL and publishable key.
5. Apply `supabase/migrations/0001_initial.sql` to a development Supabase project.
6. Run: `npx expo start`

## Security baseline
RLS is enabled on tenant-owned tables in the initial migration. Client-supplied organization IDs are never sufficient for authorization. Service-role/secret keys must never be shipped in the app.

## Scope of this baseline
Foundation only: navigation shell, localization, Supabase client, domain schemas, initial tenant/database model and RLS helpers. Product workflows are intentionally not claimed as complete.
