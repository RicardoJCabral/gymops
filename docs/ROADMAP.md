# GymOps Roadmap

This document is the canonical, version-ordered roadmap for GymOps. It is maintained by the
engineering owner and updated only when scope changes are agreed with the Product Owner.

Operating model:
- The Product Owner defines/refines business requirements, approves consequential
  database/deployment operations, and performs final manual acceptance testing.
- Engineering owns repository inspection, architecture decisions, implementation, migrations,
  RLS/RPC implementation, unit/regression tests, Playwright E2E tests, TypeScript validation,
  automated quality gates, deployment preparation, post-deployment smoke testing, defect fixes,
  and technical documentation.
- The Product Owner is never asked to manually edit source files, copy/paste patches, or debug
  TypeScript errors.

See [CURRENT_RELEASE.md](./CURRENT_RELEASE.md) for the live status of the version currently in
progress.

## Roadmap order

| Version | Theme |
|---|---|
| v0.16 | Stability |
| v0.17 | UX & Operational Completion |
| v0.18 | KPIs & Analytics |
| v0.19 | Parts & Inventory |
| v0.20 | Scheduling & Capacity |
| v0.21 | SLA & Escalations |
| v0.22 | Multi-Gym SaaS |
| v0.23 | Technician Mobile / Offline |
| v0.24 | AI Maintenance Assistant |
| v0.25 | Automation Engine |
| v0.30 | Commercial Readiness |
| v1.0 | Production Release |

Do not start major new roadmap features until the current priority version is stable, accepted by
the Product Owner, or explicit authorization is given to proceed early.

---

## v0.16 — Stability (CURRENT PRIORITY)

The purpose of v0.16 is to make the existing GymOps operational flows reliable end-to-end.

### 1. Equipment lifecycle

Required lifecycle:

```
Create Equipment
→ Active Equipment
→ Archive Equipment
→ Archived Equipment
→ Open Archived Equipment
→ Reactivate Equipment
→ Active Equipment again
```

**Create**
- Managers/Admins can create equipment.
- User selects an active Gym.
- Area is optional and filtered by selected Gym.
- Required fields are clearly validated.
- Create button becomes enabled when requirements are satisfied.
- Permanent QR identity is created according to existing QR architecture.

**Archive**
- Equipment with history must not be hard-deleted.
- Archive sets `archived_at`.
- Historical Work Orders, requests, reports and costs remain available.
- Archived equipment appears in a separate Archived Equipment section.

**Archived detail**
- Authorized Managers/Admins can open archived equipment.
- Must not return P0001 Not authorized.
- Maintenance history remains visible.
- Public reporting QR should not be presented as active while equipment is archived.

**Reactivate**
- Managers/Admins can reactivate archived equipment.
- `archived_at` becomes NULL.
- `operational_status` becomes `operational`.
- Same asset id is preserved.
- Same asset_code is preserved.
- Maintenance history is preserved.
- Equipment moves back to Active Equipment.
- Equipment disappears from Archived Equipment.
- Permanent QR becomes available again.
- Action is written to `audit_logs`.

**Hard delete**
- Only allow permanent deletion when business/audit history allows it.
- Never silently destroy historical maintenance records.

**Automated test**: Create → verify Active → Archive → verify Archived → open archived detail →
verify history → Reactivate → verify Active → verify same asset id/code → verify history →
verify QR.

### 2. Public QR → maintenance request

Required flow:

```
Permanent Equipment QR
→ Public Report Problem
→ Submit
→ Maintenance Request
→ Open Requests
```

- Route works without authentication.
- Correct LanguageProvider/context available.
- Public page has proper GymOps branding.
- No Expo route-name header such as "report/[token]".
- QR validation works for valid token.
- Invalid/inactive token gives explicit message.
- Description validation is clear.
- Optional requester name/email work.
- Backend/PostgREST errors are never hidden behind a generic error during development.
- Successful submission displays WR reference number.
- Request appears against correct Gym and Equipment.
- RLS/security model must not expose internal equipment data publicly.

Automated E2E must perform an actual browser submission against the configured test environment.

### 3. Maintenance requests

UI structure:

```
Maintenance Requests

OPEN
[requests]

CLOSED
[requests]
```

Both sections must remain visible even when count = 0.

Flow:

```
Open Request
→ Review
→ Create Work Order
→ Request moves to Closed
→ Associated Work Order remains navigable
```

Rules:
- Never create duplicate WO for same request accidentally.
- If a WO already exists: show the associated WO number and provide a direct link to that WO.

Closed request:
- If legitimately reopenable, Manager can Reopen Request.
- Reopen changes request to appropriate review state.
- If an associated WO already exists, do not offer misleading reopen/create behavior.
- Give direct navigation to existing WO instead.

Error messages must explain why an action failed and what the user can do next.

### 4. Work order lifecycle

Manager capabilities:
- Create WO (from Maintenance Request, manually, or from Preventive Maintenance).
- Assign/unassign technician.
- Associate checklist.
- View technician costs.
- View Work Report.
- Reopen eligible completed/cancelled WO.

Technician lifecycle:

```
Assigned
→ Start Work
→ In Progress
→ Hold / Resume
→ Inspection
→ Labor + Materials
→ Resolution Notes
→ Complete Work
```

**Reopen WO**

Managers/Admins may reopen eligible completed/cancelled Work Orders. When reopened:
- Preserve previous audit/history.
- Clear only fields that need to become active again.
- Preserve costs/reports/history.
- Status becomes appropriate active state depending on assignment.
- Write audit log.

### 5. Maintenance checklists

The current checklist experience must be simplified.

Desired UI:

```
CHECKLIST NAME

1. Inspect cleanliness            Required
2. Inspect security               Required
3. Inspect working status         Optional

+ Add inspection item

[ Save ]
[ Delete checklist ]
```

Manager capabilities:
- Create checklist, open checklist, rename checklist.
- Add checkpoint, edit checkpoint, delete checkpoint.
- Set Required / Optional.
- Save.
- Delete checklist when allowed.

Checklist association:

```
Checklist Template
→ Associate to Work Order
→ Snapshot/version for WO
→ Technician completes inspection
```

**Critical**: editing a template later must not change historical inspection evidence for an
existing/completed WO.

**Deletion**: if a checklist is in use by an open WO, historical/operational integrity must be
preserved. Do not silently remove the checklist from an active WO.

Technician inspection UI:

```
Inspection item

[ YES ] [ NO ]
```

Buttons must be adjacent. Selected YES: green visual state. Selected NO: red visual state.
Unanswered: neutral state. Required unanswered items block Work Order completion.

### 6. Preventive maintenance

Manager capabilities:
- Create PM plan, open, edit, archive, reactivate.
- Permanently delete only when safe.
- Associate checklist.
- Generate WO manually.
- View all WOs generated from plan, navigate directly to those WOs.

UI:

```
ACTIVE PLANS
[...]

ARCHIVED PLANS
[...]
```

Archived plan: `[ Reactivate ]` and `[ Delete permanently ]` (only when allowed).

Scheduler requirements:

```
next_due_at
→ scheduler
→ generate WO
→ advance next_due_at
→ scheduler on next period
→ generate next WO
```

Must be idempotent. Running the scheduler multiple times for the same period must NOT create
duplicate WOs. Automated tests must prove at least two recurrence cycles.

### 7. Notifications

Separate two concepts:
- **A. Notification Rules** — admin/manager-configured triggers.
- **B. User Notifications** — personal inbox rows delivered to a destination user.

**Notification Rule fields**: Name, Notification Text, Trigger, Recipient, Active.

Example: Name "WO assigned", Trigger `work_order_assigned`, Recipient "assigned technician",
Text "A new Work Order has been assigned to you."

Supported recipient concepts should include where applicable: assigned technician, maintenance
managers, gym managers, organization admins, specific user.

Manager capabilities: create, edit, enable, disable, delete. Creation must show loading, success,
and explicit persistence error. Do not fail silently.

**User notifications**: when a trigger fires, Notification Rule → notification row → destination
user. Header/profile must show a red unread indicator when unread count > 0. Notification Center
must show unread/read notifications, support mark as read, and update/remove the unread badge.

E2E must verify a real trigger produces a real notification.

### 8. Technician costs

Cost reporting primarily belongs to the Technician.

```
LABOR
Hourly rate: €30
Hours: 1
Minutes: 30
Labor cost: €45

MATERIALS
Material: Running Belt
Quantity: 2
Unit Cost: €15
Material cost: €30

TOTAL: €75
```

The assigned Technician may add/edit/remove labor entries, add/edit/remove material entries, and
report other approved costs if supported. Manager has read-only view. Enforce authorization both
in the UI and in RLS/RPC/server boundary — hiding buttons alone is not authorization.

### 9. Work report

Completed/appropriate Work Order can produce a Work Report.

PDF should contain: GymOps branding, WO number, Gym, Equipment, Asset code, Technician,
Scheduled/start/completion dates, Resolution, Inspection/checklist results, Labor, Hours/minutes,
Hourly rate, Materials, Quantity, Unit price, Other costs, Cost totals, Evidence/photos where
available.

Generate one canonical report representation.

Actions: `[ Download PDF ]`, `[ Send Work Report ]`.

Email: user enters recipient email. Backend: GymOps → Supabase Edge Function → Resend → email →
actual PDF attachment. Do not only send equivalent HTML. Automated test must validate that the
email payload includes a `*.pdf` attachment. Never expose `RESEND_API_KEY` in frontend code.

### 10. Authorization

Preserve multi-tenant organization/gym isolation.

Technician: assigned operational work, inspections, labor/material reporting.

Managers/Admins: equipment management, PM, checklist management, notifications, assignments,
reports, read technician costs, reopen eligible WO, archive/reactivate equipment.

Every sensitive change must have server-side authorization in addition to UI authorization.

### Quality gate for v0.16

Before presenting a build for manual acceptance:

1. **TypeScript**: `npm run typecheck` must pass.
2. **Unit tests**: `npm run test:unit` must pass.
3. **Regression tests**: must cover every defect fixed.
4. **Database**: migrations inspected against real schema; no guessed PostgreSQL enum names; RPC
   signatures verified; RLS authorization reviewed; migrations applied successfully to the
   development environment.
5. **Browser E2E**: critical journeys must run using Playwright. Do not silently skip mandatory
   E2E because environment variables are missing — required E2E test data/config should fail
   configuration explicitly if unavailable.
6. **Edge Functions**: validate relevant functions separately.
7. **Deployment**: actual deployment command must return success.
8. **Smoke**: run automated post-deployment smoke tests.

Only after this, produce **READY FOR MANUAL ACCEPTANCE**.

Acceptance report must contain: version, commit SHA, deployed environment, URL, migrations
applied, TypeScript result, unit test count, E2E test count, smoke tests, known limitations,
manual acceptance checklist.

---

## v0.17 — UX & Operational Completion

**Status: IN PROGRESS** (started on explicit Product Owner authorization ahead of v0.16's final manual acceptance — "continue to v0.17"). Live progress tracked in [CURRENT_RELEASE.md](./CURRENT_RELEASE.md) sections 9-10.

Objective: make GymOps feel like one coherent application.

Implement: consistent global header (✅ done); GymOps logo/name clickable → Dashboard (✅ done);
Profile access (✅ done); notification unread badge (✅ done); breadcrumbs/back navigation
(✅ **done this session** — `Header` component's `back` prop, wired into all detail/sub screens);
responsive web/mobile layouts; loading states (✅ done); success states; actionable error states;
confirmations (✅ **done this session** for all previously-unconfirmed destructive actions —
checklist/notification-rule/cost-entry deletion, technician unassignment); coherent Empty States
(✅ done); PT/EN completeness (✅ **done** — remaining hardcoded-English screens (Users, Notification
rules) converted to the `pt?...:...` pattern); accessibility basics (✅ **done** — `accessibilityRole`/
`accessibilityState` added to every selectable "chip" control found across the app).

**Search/filters** for Equipment, Requests, WO, PM: free text, Gym, Area, Status, Priority,
Technician, date range where relevant. Filters should remain while navigating during the session.
(✅ **done** — Equipment and Preventive lists now use the shared `ListControls` + `useListFilterState`
pattern already used by Requests/Reports/Work-orders; filters persist across screen remounts.)

**Timeline**: provide an equipment maintenance timeline, e.g.:

```
23 Nov - Preventive WO completed
18 Nov - Fault reported
18 Nov - WO created
10 Nov - Equipment reactivated
01 Nov - Equipment archived
```

Timeline should derive from auditable events/history. (✅ **done** — a DB trigger now logs asset
archive/reactivate/status-change events to `audit_logs` automatically, exposed via
`get_asset_audit_timeline` and rendered in the Equipment detail screen alongside the existing
work-order-based history.)

**Carried over from v0.16 (explicitly deferred by Product Owner during the v0.16.9 increment, not blocking v0.16 acceptance):**
- ✅ **Done this session.** Time-based notification triggers: `work_order_overdue` and `preventive_due` now wired into `fire_notification_rule` via `scan_due_notifications()` (scheduled RPC) + `run-notification-scheduler` Edge Function. Deployed and schema-verified on `gymops-dev`. Ops-level daily cron scheduling still needs to be configured (dashboard-level, same as the existing PM scheduler).
- ✅ **Done this session.** Preventive maintenance plan editing UI (name/description/recurrence/dates/advance-days) via `update_pm_plan` RPC + new edit screen.
- Automated test asserting the `send-work-report` Edge Function's Resend payload includes a `.pdf` attachment.
- Automated two-full-recurrence-cycle idempotency test for `generate_due_pm_work_orders()` (duplicate-prevention logic already exists and works, just not covered by this specific test shape).

---

## v0.18 — Management KPIs & Analytics

Manager dashboard KPIs should be clickable, e.g. Active Equipment, Out of Service Equipment, Open
Requests, Active Work Orders, Overdue Work Orders, Maintenance Cost, Preventive Compliance,
Downtime. Clicking a KPI navigates to corresponding filtered records.

Metrics:
- **MTTR** = total corrective repair duration / corrective repair count
- **Preventive Compliance** = preventive maintenance completed on time / scheduled PM count × 100
- **Cost per Equipment** = labor + materials + other maintenance costs

Provide ranking such as:

```
Highest Maintenance Cost
1. Treadmill 07     €1,280
2. Bike 03            €870
3. Leg Press           €420
```

All calculations must respect authorized Gym/Organization scope.

---

## v0.19 — Parts & Inventory

Introduce structured spare-parts management.

Part: Name, SKU, Supplier, Current stock, Minimum stock, Unit cost, Status.

WO usage example:

```
Running Belt RB-220
Stock before: 8
Used: 1
Stock after: 7
Cost: €72
```

Requirements: technician consumes part in WO; stock decrements transactionally; WO material cost
derives from actual part usage; low-stock warning; inventory transactions auditable; never allow
negative stock unless explicitly designed.

Low-stock notification example:

```
Lubricant
Stock: 2
Minimum: 5
LOW STOCK
```

---

## v0.20 — Scheduling & Technician Capacity

Manager scheduling view: Technicians × time/calendar. Show assigned WOs, PM, overdue work,
workload/capacity, availability where supported.

Technician "My Day":

```
08:30 - Treadmill #4
10:00 - Bike #7
13:30 - Bench Press
```

Support quick navigation to next job.

---

## v0.21 — SLA & Escalations

Support configurable service targets. Initial default example only, not hard-coded business truth:

```
Low:      response 24h   resolution 5 days
Medium:   response 8h    resolution 2 days
High:     response 2h    resolution 8h
Urgent:   response 30m   resolution 4h
```

Managers must eventually configure these by organization.

Track: acknowledgement/response, resolution deadline, SLA elapsed, SLA breached.

Notifications: approaching threshold (75%, 90%), breached.

---

## v0.22 — Multi-Gym SaaS Maturity

```
Organization: Fitness Group
├─ Braga
├─ Porto
├─ Guimarães
└─ Lisboa
```

Roles/access can scope users to one or multiple gyms.

Organization Managers: organization-level comparison, gym performance, costs, PM compliance.

Example comparison:

```
Braga        €4,250   96% PM compliance
Porto        €5,810   89%
Guimarães    €2,900   98%
```

Never weaken tenant isolation to implement analytics.

---

## v0.23 — Technician Mobile & Offline

Optimize technician mobile workflow.

Home:

```
Good morning
3 jobs today
1 urgent

[ Start next job ]
```

Flow:

```
Scan QR
→ Equipment
→ WO
→ Inspection
→ Photos
→ Materials
→ Complete
```

Offline capability:

```
Online
→ download assigned/today WOs
→ go offline
→ inspection + notes + materials + evidence
→ network restored
→ sync
```

Offline architecture must handle conflict resolution, idempotency, attachment upload, local
encryption/security where necessary. Do not bolt offline behavior onto online APIs without an
explicit synchronization design.

---

## v0.24 — AI Maintenance Assistant

Do not implement serious AI features until operational data quality is reliable.

Manager example: "Which equipment should I worry about this week?"

AI can reason over: failures, corrective WOs, preventive status, downtime, cost, recurring issues.

Technician assistance can use: equipment maintenance history, previous WOs, manuals, checklist,
failure patterns.

AI output is advisory, not an automatic maintenance decision. Always cite/identify the underlying
GymOps records used for recommendations.

---

## v0.25 — Automation Engine

Build configurable trigger/action automation.

Examples:

```
IF 3 corrective WOs within 30 days
THEN notify Maintenance Manager, flag equipment for review

IF PM overdue > 7 days
THEN escalate to Gym Manager

IF maintenance cost exceeds configured percentage of replacement value
THEN flag equipment for replacement review
```

Automation needs: rule definition, trigger, condition, action, enabled state, audit log,
execution history, idempotency, failure/retry state.

---

## v0.30 — Commercial Readiness

Prepare GymOps for external SaaS customers.

Required areas: self-service onboarding, organization setup, subscriptions/billing, production
tenant provisioning, GDPR/privacy, audit, backup/restore strategy, monitoring, error reporting,
telemetry, feature flags, staging, production, CI/CD, support/admin console, security review,
operational runbooks.

Keep DEV/STAGING/PROD strictly separated.

---

## v1.0 — Release Criteria

GymOps 1.0 should only ship when these journeys are stable:

**Public user**: QR → Report problem.

**Technician**: Notification → WO → Inspection → Labor/Materials → Work Report → Complete.

**Manager**: Request → WO → Technician → PM → Cost → Report → Analytics.

**System**: Preventive Scheduler → WO → Notification → SLA → Audit → Reporting.

Plus: tenant isolation validated, automated deployment, observability, backup/restore confidence,
critical E2E suite, agreed security/privacy baseline.

---

## How to work through this roadmap

Do not implement the entire roadmap in one huge change. For every version:

1. Inspect current repository state.
2. Produce a version-specific implementation plan.
3. Identify schema changes, services, screens/components, permissions, tests, migrations, E2E
   scenarios, deployment impact.
4. Implement in coherent increments.
5. Run automated validation after each increment.
6. Fix failures before continuing.
7. Keep migrations forward-only and auditable.
8. Review git diff.
9. Deploy to development environment.
10. Run post-deployment smoke/E2E.
11. Produce acceptance report.
12. Stop and wait for Product Owner manual acceptance before moving to the next major version.

**Current instruction**: work only on completing v0.16 Stable until all blocking flows are
automated, deployed to the development environment, and ready for Product Owner manual
acceptance. Do not start v0.17 automatically.
