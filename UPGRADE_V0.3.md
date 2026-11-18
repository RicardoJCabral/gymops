# Upgrade from GymOps v0.2 to v0.3

1. Keep your existing `.env.local` file. Do not share or commit it.
2. Replace the v0.2 source files with this project, or open this folder in VS Code and recreate `.env.local`.
3. In Supabase SQL Editor, run only `supabase/migrations/0002_asset_management.sql` once.
4. In VS Code terminal run `npm install`.
5. Restart Expo with `npx expo start --clear`, then press `w`.
6. Open Dashboard > Registered equipment > Add.

Do not rerun `0001_initial.sql` on the existing project.
