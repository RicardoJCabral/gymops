# GymOps — Current Release State

> Living document. Read this before chat history to understand exactly where the release stands.
> See [./ROADMAP.md](./ROADMAP.md) for the full multi-version roadmap and the operating model.

**Last updated:** this session — continued the v0.17 "UX & Operational Completion" increment (see section 9 for the prior v0.17.0 work). This session completed v0.17.1: extended `ListControls` filter/sort/persistence to the Equipment and Preventive lists, shipped a DB-trigger-backed Equipment lifecycle timeline, closed the remaining PT/EN i18n gaps on the Users and Notification-rules screens, and added `accessibilityRole`/`accessibilityState` to every selectable "chip" control found across the app. See section 10.
**Current target version:** `v0.16` Stability is functionally complete; `v0.17` UX & Operational Completion is in progress — v0.17.0 and v0.17.1 increments both quality-gated and deployed.
**Manual acceptance status:** 🟡 **AWAITING E2E EXECUTION** for v0.16 (unchanged). v0.17.0 and v0.17.1 increments (sections 9-10) are quality-gated and deployed to `gymops-dev`, awaiting E2E execution against real credentials and the two remaining deferred test gaps before a v0.17 acceptance request.

---

## 1. Scope of v0.16 Stability

Per `ROADMAP.md`, v0.16 must deliver fully working, tested, deployed versions of:

1. Equipment Lifecycle
2. Public QR → Maintenance Request
3. Maintenance Requests
4. Work Order Lifecycle
5. Maintenance Checklists
6. Preventive Maintenance
7. Notifications
8. Technician Costs
9. Work Report (PDF/email)
10. Authorization
11. v0.16 Quality Gate (typecheck, unit, regression, DB-verified migrations, E2E without silent skips, Edge Function validation, deployment, smoke tests)

## 2. Completed / ✅ satisfied

| Area | Status | Evidence |
|---|---|---|
| Equipment lifecycle (create/edit/archive/reactivate/QR) | ✅ Complete | [tests/e2e/v0167-full-lifecycle.spec.ts](../tests/e2e/v0167-full-lifecycle.spec.ts); `remove_asset_safe`, `reactivate archive` RPCs |
| Public QR submission + request creation | ✅ Complete (regression fixed this session — see below) | `submit_public_maintenance_request_v2` in [20261124120000_v0169_checklist_integrity_and_notifications.sql](../supabase/migrations/20261124120000_v0169_checklist_integrity_and_notifications.sql) |
| Requests Open/Closed sections + direct WO link | ✅ Complete | [app/(app)/requests/index.tsx](../app/(app)/requests/index.tsx) |
| Duplicate Work Order prevention from a request | ✅ Complete (row-locked, race-safe) | `create_work_order_from_request` raises a clear exception; verified via `select ... for update` serialization |
| Reopen-request guard when a WO already exists | ✅ Complete (already existed, independently verified this session) | `reopen_maintenance_request` RPC in [20261123173000_v0164_integration_e2e_stabilization.sql](../supabase/migrations/20261123173000_v0164_integration_e2e_stabilization.sql) |
| Request detail: direct WO link + no misleading "reopen" action for **closed** requests that already have a WO (not just `converted_to_work_order`) | ✅ Fixed this session | [app/(app)/requests/[id].tsx](../app/(app)/requests/[id].tsx) |
| Work Order lifecycle transitions (assign/start/hold/resume/complete/cancel/reopen) | ✅ Complete | `transition_work_order`, `reopen_work_order` RPCs |
| Work Orders Open/Completed sections | ✅ Complete | [app/(app)/work-orders/index.tsx](../app/(app)/work-orders/index.tsx) |
| Checklist editor + technician Yes/No inspection UI + required-item blocks completion | ✅ Complete | [app/(app)/checklists/index.tsx](../app/(app)/checklists/index.tsx), [app/(app)/work-orders/[id].tsx](../app/(app)/work-orders/[id].tsx) |
| **Checklist historical integrity (editing a template must not alter an in-progress/completed WO's evidence)** | ✅ **Fixed this session** (was CRITICAL per spec) | New `work_order_checklist_snapshots` table; `set_work_order_checklist`/`get_work_order_checklist`/`complete_checklist_item`/`transition_work_order` all rewritten to read/write the immutable snapshot instead of the live template |
| **Safe checklist template deletion** | ✅ **Fixed this session** (was CRITICAL per spec) | `delete_checklist_template_safe(uuid)` RPC blocks deletion with a clear message when an open WO or active PM plan still references the template; client `deleteTemplate()` now calls it instead of an unguarded direct delete |
| PM plan CRUD (create/archive/reactivate/permanent-delete) + scheduler | ✅ Complete | [src/services/preventive-service.ts](../src/services/preventive-service.ts), `generate_due_pm_work_orders` |
| **PM manual "Generate work order now"** | ✅ **Added this session** | `create_work_order_from_pm(uuid)` RPC + button in [app/(app)/preventive/index.tsx](../app/(app)/preventive/index.tsx) |
| **View work orders generated from a PM plan** | ✅ **Added this session** | `listWorkOrdersForPlan()` + inline toggle list in the same screen |
| Notification rules editor (trigger, role, text, active) | ✅ Complete | [app/(app)/notifications/index.tsx](../app/(app)/notifications/index.tsx) |
| **Notification rule "specific person" recipient (UI + RPC write path)** | ✅ **Added this session** | `recipient_user_id` column already existed but had no UI/write path; `save_notification_rule` now accepts `rule_recipient_user`, UI has a person picker |
| **Generic, reusable notification dispatch across triggers/recipients** | ✅ **Added this session** | New `fire_notification_rule(uuid,uuid)` RPC resolves specific-user / assigned-technician / role-based recipients; wired into `assign_work_order_technician` (`work_order_assigned`), `transition_work_order` (`work_order_completed`), `submit_public_maintenance_request_v2` (`maintenance_request_created`) |
| Technician inbox + unread summary on technician home | ✅ Complete | [app/(app)/notifications/inbox.tsx](../app/(app)/notifications/inbox.tsx), [app/(app)/technician/index.tsx](../app/(app)/technician/index.tsx) |
| Technician costs (labor/material) — UI gating + RLS | ✅ Complete | [src/components/work-order-cost-panel.tsx](../src/components/work-order-cost-panel.tsx); `costs_insert`/`costs_update`/`costs_delete` policies |
| Work Report PDF + email (Resend) | ✅ Exists (contrary to an earlier assumption it was missing) | [src/services/work-report-service.ts](../src/services/work-report-service.ts), [supabase/functions/send-work-report/index.ts](../supabase/functions/send-work-report/index.ts) |
| Reports: Open/Closed sections, filter/sort, `created_at` exposed | ✅ Complete | [app/(app)/reports/index.tsx](../app/(app)/reports/index.tsx) |

## 3. Defects found **and fixed** during this session's independent verification

These were identified by directly re-reading migration SQL and service code (not just trusting the audit subagents), per the project's "no guessed signatures, verify against real schema" discipline:

1. **Checklist versioning gap (CRITICAL).** `get_work_order_checklist` and `transition_work_order`'s required-item check both joined the *live* `checklist_items` table through `work_orders.checklist_template_id`. Editing a template's item label or required flag — or deleting an item — after a Work Order had already been assigned that checklist would silently change what the technician saw and what was required to complete the WO, including for already-completed Work Orders. **Fixed** with an immutable `work_order_checklist_snapshots` table populated at association time (`set_work_order_checklist`, `create_work_order_from_pm`, `generate_due_pm_work_orders`), with all read/validation paths switched to it, backfilled for existing data via the migration.
2. **Unsafe checklist deletion (CRITICAL).** `deleteTemplate()` issued a raw `delete` against `checklist_templates` with no guard. Referential integrity (FK restrict) would have blocked it for templates referenced by any Work Order/PM plan, surfacing a raw, confusing Postgres error instead of a clear message, and provided no protection once FKs were loosened. **Fixed** with `delete_checklist_template_safe(uuid)`, which explicitly checks for open Work Orders and active PM plans and raises an actionable error; the two relevant FKs were changed to `on delete set null` so historical references can never block a safe deletion.
3. **Public QR submission rate limit silently dropped.** Migration `20261123181500_v0165_correctness.sql` rewrote `submit_public_maintenance_request_v2` (to fix a PL/pgSQL parameter-name ambiguity) but, in doing so, dropped the 30-submissions-per-hour-per-asset rate limit that had been added one migration earlier in `20261123173000_v0164_integration_e2e_stabilization.sql`. **Fixed**: the rate limit is restored in this session's migration, alongside the new notification firing.
4. **"Reopen request when a WO already exists" — partially fixed, UI gap closed.** The RPC-level guard (`reopen_maintenance_request` refusing to reopen when a WO exists) already existed and was verified correct. However, the client only fetched/displayed the related Work Order for `status === 'converted_to_work_order'`; a request can also reach **`status === 'closed'`** via Work Order completion while still having an associated WO, and in that case the UI still offered a "Reopen request" button that would simply fail with a server error. **Fixed**: the detail screen now resolves the related WO for both statuses and shows a direct "Open work order" link instead of a dead-end reopen button whenever one exists.

## 4. Known limitations / remaining work — Product Owner scope decisions (recorded this session)

These were explicitly reviewed with the Product Owner rather than silently deferred. Decisions:

| Item | Decision | Rationale given |
|---|---|---|
| `work_order_overdue` / `preventive_due` scheduled notification triggers (needs a cron Edge Function; `fire_notification_rule` is already generic/ready for this) | **Deferred to v0.17** | Event-driven notifications (assigned/completed/request-created) already work; time-based reminders are an enhancement, not a correctness gap. |
| PM plan editing UI (name/recurrence/dates) — only create/archive/reactivate/delete exist today | **Deferred to v0.17** | Workaround exists today (archive and recreate the plan). |
| Work report PDF-attachment-in-email automated test (`send-work-report` itself works, just untested at the attachment level) | **Deferred to v0.17** | Scope decision by Product Owner. |
| PM two-full-recurrence-cycle idempotency automated test (`generate_due_pm_work_orders` duplicate-prevention logic exists and is exercised indirectly, but not via an explicit two-cycle test) | **Deferred to v0.17** | Scope decision by Product Owner. |

Additional lower-priority items noted for awareness, not raised for a separate decision (judged clearly non-blocking):

- **Duplicate-WO defense-in-depth DB constraint.** `create_work_order_from_request` already prevents duplicates correctly (verified race-safe via row locking), but there is no partial unique index on `work_orders.work_request_id` as a second layer of defense. Low priority given the RPC is already correct.
- **Snapshot edge case.** If a checklist item is deleted from a template *after* it has already been snapshotted onto an in-progress Work Order but *before* that specific question has been answered, the snapshot row survives (label/required/order are preserved) but its link to a live item is cleared (`on delete set null`), making that one question permanently unanswerable rather than blocking the delete. This is an accepted, documented trade-off favoring deletion flexibility over a harder block; revisit if it causes real-world friction.

## 5. Automated validation status (this session)

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ Clean |
| `npm run test:unit` | ✅ 177 / 177 passing (171 pre-existing + 6 new for this increment) |
| `node scripts/quality-contracts.cjs` | ✅ 45 / 45 passing (33 pre-existing + 12 new for this increment) |
| `npm run quality:check` (combined gate) | ✅ PASSED |
| `npm run test:db` (pgTAP) | ⚠️ Cannot execute the pgTAP runner itself — this environment and the hosted `test db --remote` path both require Docker/Podman, which is unavailable here. **Equivalent verification was performed instead**: after pushing the migration, all 8 assertions encoded in [supabase/tests/database/024_v016_quality_test.sql](../supabase/tests/database/024_v016_quality_test.sql) were independently re-checked with direct read-only `information_schema`/`pg_catalog` queries via `supabase db query --remote` against the live `gymops-dev` schema — all 8 passed: `notification_rules.notification_text`/`recipient_user_id` columns exist; `work_order_checklist_snapshots` table exists; `delete_checklist_template_safe(target_template uuid)`, `create_work_order_from_pm(target_plan uuid)`, `fire_notification_rule(target_rule uuid, target_entity uuid)` all exist with the expected parameter types; policy `wo_check_snap_read` exists on the snapshot table; `authenticated` has `EXECUTE` on `delete_checklist_template_safe`. Should still be re-run with the real pgTAP runner once Docker/Podman is available, for full parity with the rest of the suite. |
| E2E (`npm run test:e2e`) | ⚠️ New spec [tests/e2e/v0169-checklist-integrity-and-notifications.spec.ts](../tests/e2e/v0169-checklist-integrity-and-notifications.spec.ts) added (5 tests: PM manual generation button visible, full generate-and-link round trip, list-generated-WOs, notification specific-person section visible, closed-request-with-WO shows direct link not reopen). Confirmed via `playwright test --list` that all 10 (×2 browser projects) are discovered and the file typechecks cleanly. **Cannot be executed in this sandbox** — no `E2E_MANAGER_EMAIL`/`E2E_MANAGER_PASSWORD` (or any E2E credentials) are available in this environment's `.env.local`, and this repo's own convention (see other specs) is to fail loudly rather than silently skip when mandatory credentials are missing. Needs to be run wherever CI secrets or a `.env.local` with real `gymops-dev` test accounts are available; three of the five tests additionally need specific seeded record IDs documented in [docs/TESTING.md](./TESTING.md) and the spec file itself. |
| Edge Function (`send-work-report`) | ⚠️ Not independently re-verified this session beyond static review. |

## 6. Migrations

**Applied to remote `gymops-dev`:** all 39 migrations through `20261124120000_v0169_checklist_integrity_and_notifications.sql` — confirmed in sync via `supabase migration list --remote` (local/remote timestamps match for every migration, no drift).

**Latest migration (pushed this session, with Product Owner approval):**
- [supabase/migrations/20261124120000_v0169_checklist_integrity_and_notifications.sql](../supabase/migrations/20261124120000_v0169_checklist_integrity_and_notifications.sql) — checklist snapshot table + RLS, rewritten `set_work_order_checklist`/`get_work_order_checklist`/`complete_checklist_item`/`transition_work_order`, new `delete_checklist_template_safe`, new `fire_notification_rule`, rewritten `assign_work_order_technician`/`submit_public_maintenance_request_v2` (restores dropped rate limit), new `create_work_order_from_pm`, rewritten `generate_due_pm_work_orders`, extended `save_notification_rule`.

**Status: ✅ Applied and schema-verified** (see section 5 — all 8 pgTAP-equivalent assertions confirmed directly against the live remote schema).

## 7. Deployment status

- Environment: `gymops-dev` (Supabase project `nzdsqfehlclhtksicunx`).
- Database: v0.16.9 migration **deployed and schema-verified** (this session). `npm run deploy:dev` (typecheck → unit tests → `db push` → `db status`) re-run end-to-end and passed: remote reports `"Remote database is up to date"`.
- App: this project has no separate build/publish step at this stage — there is no EAS build/OTA config in `app.json`, and the repo's own deploy pipeline ([scripts/gymops-pipeline.cjs](../scripts/gymops-pipeline.cjs)) only validates code + pushes the DB migration, then instructs running `npm run dev:clean` (Expo dev server) for manual use/testing. So "deployed to the development environment" is satisfied once the migration is live and the working tree is quality-gated, both true as of this session.

## 8. Next steps before this release can be marked "Ready for manual acceptance"

1. ~~Product Owner approval to push the migration~~ ✅ Done — approved and pushed this session.
2. ~~Run `supabase db push`, then confirm sync~~ ✅ Done — 39/39 migrations in sync.
3. ~~Verify the new schema/RPCs against `024_v016_quality_test.sql`'s expectations~~ ✅ Done via direct remote SQL verification (pgTAP runner itself still blocked on missing Docker/Podman — re-run `supabase test db --remote` once available, for full-suite parity, not just the 8 targeted assertions).
4. ~~Confirm app deployment mechanism~~ ✅ Done — no separate build/publish step exists at this stage; `npm run deploy:dev` (quality gate + DB push) is the full deployment, and it passes end-to-end.
5. ~~Add E2E coverage for the new flows~~ ✅ Spec written ([v0169-checklist-integrity-and-notifications.spec.ts](../tests/e2e/v0169-checklist-integrity-and-notifications.spec.ts), 5 tests, typechecks and is discovered correctly by Playwright). **Still needs an actual run** against a `.env.local`/CI environment that has real `gymops-dev` test credentials — not possible from this sandbox (no secrets present). Product Owner (or a CI run with secrets configured) must execute `npm run test:e2e` and report results.
6. ~~Decide scope for the two test gaps and two feature gaps~~ ✅ Done — Product Owner explicitly deferred all four to v0.17 (section 4). No further action needed on them for this release.
7. **Only remaining step:** run `npm run test:e2e` (including the new v0.16.9 spec) against an environment with real `gymops-dev` test credentials, then produce the structured "READY FOR MANUAL ACCEPTANCE" report.

## 9. v0.17 "UX & Operational Completion" — progress (v0.17.0 increment, this session)

Started on explicit Product Owner authorization ("continue to v0.17") ahead of v0.16's final manual acceptance. Scope per `ROADMAP.md`'s v0.17 section plus the 4 items carried over from v0.16 (section 4 above).

### Completed this increment

| Item | Status | Evidence |
|---|---|---|
| Scheduled `work_order_overdue` / `preventive_due` notification triggers (carried over from v0.16) | ✅ Done | New `notification_fire_log` idempotency table + `scan_due_notifications()` RPC (service_role-only) in [20261124150000_v0170_scheduled_notifications_and_pm_editing.sql](../supabase/migrations/20261124150000_v0170_scheduled_notifications_and_pm_editing.sql); new [supabase/functions/run-notification-scheduler/index.ts](../supabase/functions/run-notification-scheduler/index.ts) Edge Function (CRON_SECRET-gated, mirrors `run-preventive-scheduler`). Daily cron scheduling added in v0.42 via [.github/workflows/scheduled-automation.yml](../.github/workflows/scheduled-automation.yml). |
| PM plan editing (name/description/recurrence/next-due/end-date/advance-days) (carried over from v0.16) | ✅ Done | `update_pm_plan(...)` RPC in the same migration; `updatePlan()`/`getPlan()` in [src/services/preventive-service.ts](../src/services/preventive-service.ts); new edit screen [app/(app)/preventive/[id].tsx](../app/(app)/preventive/[id].tsx); "Edit plan" button added to [app/(app)/preventive/index.tsx](../app/(app)/preventive/index.tsx), which also gained a missing archive confirmation step as part of this work. |
| Breadcrumbs / back navigation (v0.17 roadmap item, rated highest-severity gap) | ✅ Done | `Header` component ([src/components/ui.tsx](../src/components/ui.tsx)) now supports an optional `back:{label,href}` prop (uses `router.back()` when history exists, falls back to `href` otherwise — robust to deep links/QR scans). Wired into Equipment detail/new/print-QRs, Work order detail, Request detail, User edit/invite/set-password, Preventive edit/new, Technician work-by-status, and Profile/Notifications inbox (reached via the global header icons). |
| Standardize destructive-action confirmations (v0.17 roadmap item) | ✅ Done for the previously-unconfirmed actions found | Added inline 2-step confirm (consistent with the pattern already used for equipment archival and PM plan deletion) to: checklist template deletion, notification rule deletion, work order cost entry deletion, and technician unassignment — none of these had any confirmation before. Equipment archival and PM plan archive/delete already had confirmation and were left as-is (PM plan archive confirmation was added as part of the editing work above). |

### Validation for this increment

- `npm run typecheck` ✅ clean
- `npm run test:unit` ✅ all passing (new file [tests/unit/v0170-scheduled-notifications-and-pm-editing.test.ts](../tests/unit/v0170-scheduled-notifications-and-pm-editing.test.ts), 3 tests)
- `node scripts/quality-contracts.cjs` ✅ 63/63 passing (8 new checks for the backend items, 4 for breadcrumbs, 4 for confirmations)
- `npm run quality:check` ✅ PASSED
- Migration **pushed to `gymops-dev` with Product Owner approval** and schema-verified via `supabase db query --remote --yes` (Docker-free, per the hard "never use Docker/Podman" rule in `.github/agents/gymops-engineer.agent.md`): confirmed `scan_due_notifications()` and `update_pm_plan(...)` exist with correct signatures, confirmed `scan_due_notifications` grants are `service_role`-only (not `authenticated`/`anon`), confirmed `notification_fire_log` table columns.
- New pgTAP test file [supabase/tests/database/032_v0170_scheduled_notifications_test.sql](../supabase/tests/database/032_v0170_scheduled_notifications_test.sql) written for future CI parity (cannot execute locally — Docker unavailable).
- E2E coverage for this increment: **not yet written** — planned before this v0.17 increment is considered complete for acceptance purposes.

## 10. v0.17.1 increment — List filters, Equipment timeline, i18n completeness, accessibility (this session)

Continuation of v0.17 "UX & Operational Completion", picking up the remaining items from the priority list noted at the end of section 9 (loading states were already complete by that point).

### Completed this increment

| Item | Status | Evidence |
|---|---|---|
| Extend `ListControls` (search/status/sort/direction + persisted filters) to Equipment and Preventive lists | ✅ Done | [app/(app)/equipment/index.tsx](../app/(app)/equipment/index.tsx), [app/(app)/preventive/index.tsx](../app/(app)/preventive/index.tsx) now use the shared `useListFilterState` hook ([src/hooks/use-list-filter-state.ts](../src/hooks/use-list-filter-state.ts)) + `ListControls` ([src/components/list-controls.tsx](../src/components/list-controls.tsx)), matching the pattern already used by Requests/Reports/Work-orders. Filters persist across screen unmount/remount within a session. |
| Equipment maintenance timeline beyond Work Order history | ✅ Done | New migration [20261125120000_v0171_equipment_timeline.sql](../supabase/migrations/20261125120000_v0171_equipment_timeline.sql): `assets_audit_lifecycle` trigger (`log_asset_lifecycle_change()`, SECURITY DEFINER) automatically logs `asset.archived`/`asset.reactivated`/`asset.status_changed` events to `audit_logs` on every `assets` row update, replacing a previous manual insert inside `reactivate_asset` (removed to avoid duplicate entries); new gym-access-gated RPC `get_asset_audit_timeline(target_asset uuid)`; client service `getAssetAuditTimeline()` in [src/services/asset-history-service.ts](../src/services/asset-history-service.ts); new "Equipment timeline" section rendered in [app/(app)/equipment/[id].tsx](../app/(app)/equipment/[id].tsx) below the existing work-order-based maintenance history. |
| PT/EN i18n completeness pass | ✅ Done for the screens found still English-only | Converted [app/(app)/users/index.tsx](../app/(app)/users/index.tsx), [app/(app)/users/invite.tsx](../app/(app)/users/invite.tsx), [app/(app)/users/set-password.tsx](../app/(app)/users/set-password.tsx), [app/(app)/users/[id].tsx](../app/(app)/users/[id].tsx), and [app/(app)/notifications/index.tsx](../app/(app)/notifications/index.tsx) from hardcoded English strings to the repo's dominant `pt?'...':'...'` convention. Extended `domainLabel()` ([src/i18n/domain-labels.ts](../src/i18n/domain-labels.ts)) to cover membership roles/statuses and notification trigger types so role/status/trigger chips render localized text instead of raw enum values. Pre-login `(auth)/*` screens and router/layout files with no user-facing text were deliberately left out of scope. |
| Accessibility basics (`accessibilityRole`/`accessibilityState`/`accessibilityLabel`) for selectable controls | ✅ Done for all identified "selectable chip" patterns | Audited every `style={[s.chip/role/option,<cond>&&s.active/selected]}` selectable-chip occurrence across the app (20+ call sites, 12 files) and added `accessibilityRole="button"` + `accessibilityState={{selected:...}}` (or `accessibilityLabel` for icon-only/toggle controls): [src/components/list-controls.tsx](../src/components/list-controls.tsx) (shared by 5 list screens), [app/(app)/equipment/new.tsx](../app/(app)/equipment/new.tsx), [app/(app)/users/invite.tsx](../app/(app)/users/invite.tsx), [app/(app)/users/[id].tsx](../app/(app)/users/[id].tsx), [app/(app)/notifications/index.tsx](../app/(app)/notifications/index.tsx), [app/(app)/preventive/new.tsx](../app/(app)/preventive/new.tsx), [app/(app)/preventive/[id].tsx](../app/(app)/preventive/[id].tsx), [app/(app)/technician/work.tsx](../app/(app)/technician/work.tsx), [app/(app)/profile/index.tsx](../app/(app)/profile/index.tsx), [app/(app)/requests/[id].tsx](../app/(app)/requests/[id].tsx), [app/report/[token].tsx](../app/report/[token].tsx) (public QR form), [app/(app)/work-orders/[id].tsx](../app/(app)/work-orders/[id].tsx) (checklist Yes/No), and [app/(app)/checklists/index.tsx](../app/(app)/checklists/index.tsx) (required/optional toggle + delete icon button). `src/components/asset-form.tsx` was found to be dead code (not imported anywhere) and intentionally left unchanged. |

### Validation for this increment

- `npm run typecheck` ✅ clean
- `npm run test:unit` ✅ 180/180 passing (no new unit tests needed — this was a UI/DB-trigger pass, covered by quality-contract regex assertions and schema verification instead)
- `node scripts/quality-contracts.cjs` ✅ 99/99 passing (12 new checks added: 1 for the filter-persistence hook, 2 for Equipment/Preventive `ListControls` adoption, 5 for the equipment timeline feature, 6 for i18n bilingual coverage, 12 for accessibility — see script for exact list)
- `npm run quality:check` ✅ PASSED
- Migration [20261125120000_v0171_equipment_timeline.sql](../supabase/migrations/20261125120000_v0171_equipment_timeline.sql) **pushed to `gymops-dev` with Product Owner approval** (`supabase db push --remote --yes`) and schema-verified via `supabase db query --remote --yes` (Docker-free): confirmed `log_asset_lifecycle_change()`, `get_asset_audit_timeline(target_asset uuid)`, and `reactivate_asset(target_asset uuid)` all exist with `prosecdef=true` (SECURITY DEFINER); confirmed the `assets_audit_lifecycle` trigger exists and is enabled on `public.assets`; confirmed `get_asset_audit_timeline` is granted to `authenticated` only (plus owner `postgres`), not `anon`. `supabase migration list --remote` confirms all 42 migrations are in sync (no drift).
- New pgTAP test [supabase/tests/database/033_v0171_equipment_timeline_test.sql](../supabase/tests/database/033_v0171_equipment_timeline_test.sql) written for future CI parity (cannot execute locally — Docker unavailable; direct schema verification above substitutes for it).
- New E2E spec [tests/e2e/v0171-list-controls-timeline-a11y.spec.ts](../tests/e2e/v0171-list-controls-timeline-a11y.spec.ts) (4 tests: equipment list filter persistence across navigation, preventive list `ListControls` accessible-chip presence, equipment timeline section visibility, chip `aria-selected` state toggling). Confirmed discovered correctly via `playwright test --list` (8 total across 2 browser projects). **Cannot be executed in this sandbox** — no `E2E_MANAGER_EMAIL`/`E2E_MANAGER_PASSWORD` or any E2E credentials exist in `.env.local`; per this repo's established convention, mandatory env vars throw loudly (`env()` helper) rather than silently skipping. One test (`E2E_ASSET_WITH_LIFECYCLE_ID`) additionally needs a seeded asset ID and uses `test.skip` when absent, consistent with other specs' pattern for optional seeded-data tests.

### Remaining v0.17 scope (not started)

- Work report PDF-attachment email test (carried over from v0.16, still deferred).
- PM two-full-recurrence-cycle idempotency test (carried over from v0.16, still deferred).
- Actual execution of **all** v0.17 E2E specs (`v0169`, `v0170` implicitly via unit tests only, `v0171`) against an environment with real `gymops-dev` test credentials — blocked on missing secrets in this sandbox, not a code gap.
- ~~Ops-level daily cron scheduling for `run-notification-scheduler` (dashboard-configured step, not code).~~ Done in v0.42 via [.github/workflows/scheduled-automation.yml](../.github/workflows/scheduled-automation.yml).

