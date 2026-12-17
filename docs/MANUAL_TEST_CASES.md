# GymOps manual test cases

This document accumulates manual test cases for features implemented during the "proceed to commercial readiness" effort. Automated tests (`npm run validate`) and `node scripts/quality-contracts.cjs` are run for every change, but this file is for the Product Owner's own end-to-end manual verification pass.

Legend: **Pre-conditions**, **Steps**, **Expected result**.

---

## Fiscal Number on Work Reports (v0.17.2)

Feature summary: a technician can set a default Fiscal Number on their Profile. It auto-fills on the Work Report generation/send controls every time they open a Work Order's cost panel, but can always be changed just for that report without touching the saved profile value.

### FN-1 — Set a fiscal number on the profile
- **Pre-conditions**: Logged in as any user (technician or manager).
- **Steps**: Go to Profile → Personal details → enter a value in "Fiscal number" (e.g. `123456789`) → Save changes.
- **Expected result**: "Profile saved" confirmation appears. Reloading the Profile screen still shows the saved fiscal number.

### FN-2 — Fiscal number is optional
- **Steps**: On Profile, clear the "Fiscal number" field entirely → Save changes.
- **Expected result**: Save succeeds with no validation error (fiscal number is optional).

### FN-3 — Fiscal number length guard
- **Steps**: Enter a value longer than 32 characters in "Fiscal number" → Save changes.
- **Expected result**: Save is rejected with an error (server-side validation: "Fiscal number is too long").

### FN-4 — Auto-fill on Work Report generation
- **Pre-conditions**: Technician has a fiscal number saved on their profile (FN-1). Open a Work Order they are assigned to, with at least one cost entry.
- **Steps**: Scroll to the "Costs & Work Report" panel.
- **Expected result**: The "Fiscal Number" field above "Generate Work Report PDF" is pre-filled with the value from the technician's profile.

### FN-5 — Override fiscal number for a single report
- **Steps**: In the same panel, change the "Fiscal Number" field to a different value, then click "Generate Work Report PDF".
- **Expected result**: The generated/printed PDF shows the overridden value, not the profile's saved value. Reopening Profile afterwards still shows the original saved fiscal number (the override is not persisted back to the profile).

### FN-6 — Fiscal number appears on the printed PDF
- **Steps**: With a fiscal number set in the panel, click "Generate Work Report PDF" (web only).
- **Expected result**: A new browser tab opens the print preview; it includes a line "Fiscal Number: <value>" alongside Status/Started/Completed/Resolution.

### FN-7 — Fiscal number appears on the emailed PDF
- **Pre-conditions**: `RESEND_API_KEY` configured in the Supabase project.
- **Steps**: Enter a recipient email in "Recipient email", ensure "Fiscal Number" has a value, click "Send Work Report".
- **Expected result**: "Work Report sent" confirmation appears. The received email's PDF attachment includes a "Fiscal Number: <value>" line.

### FN-8 — Blank fiscal number still works end-to-end
- **Steps**: Clear the "Fiscal Number" field in the cost panel entirely, then Generate/Send a report.
- **Expected result**: No error; the PDF shows "Fiscal Number: -" instead of blocking report generation.

### FN-9 — Managers without a fiscal number can still generate reports
- **Pre-conditions**: Logged in as a manager/org admin whose own profile has no fiscal number set, viewing a Work Order they can access (but may not be the assigned technician).
- **Steps**: Open the cost panel, leave "Fiscal Number" blank or fill it in manually, Generate/Send the report.
- **Expected result**: Report generation is not blocked by role; the field is simply empty by default and editable by whoever is generating the report.

---

## Management KPIs & Analytics (v0.18)

Feature summary: the manager/admin dashboard shows 8 clickable KPI tiles (Active Equipment, Out of Service Equipment, Open Requests, Active Work Orders, Overdue Work Orders, Maintenance Cost, Preventive Compliance, Downtime — all over a trailing 30-day window where applicable) plus a "Highest maintenance cost" ranking list. All numbers are scoped to the gyms/organization the signed-in manager can access.

### KPI-1 — KPI tiles render with real numbers
- **Pre-conditions**: Logged in as an organization admin or manager with at least some equipment, requests and work orders.
- **Steps**: Open the Dashboard.
- **Expected result**: All 8 KPI tiles render with numeric/currency/percentage values (no "NaN", no perpetual loading spinner).

### KPI-2 — Active Equipment tile navigates to filtered equipment
- **Steps**: Click the "Active equipment" tile.
- **Expected result**: Navigates to the Equipment list pre-filtered to status "Operational".

### KPI-3 — Out of Service Equipment tile navigates to filtered equipment
- **Pre-conditions**: At least one asset with status Faulty, Under maintenance, or Out of service.
- **Steps**: Click the "Out of service equipment" tile.
- **Expected result**: Navigates to the Equipment list showing only assets in Faulty/Under maintenance/Out of service (combined), matching the tile's count.

### KPI-4 — Overdue Work Orders tile navigates to filtered work orders
- **Pre-conditions**: At least one open Work Order with a due date in the past.
- **Steps**: Click the "Overdue work orders" tile.
- **Expected result**: Navigates to the Work Orders list showing only open/in-progress/on-hold Work Orders whose due date has passed.

### KPI-5 — Maintenance Cost tile navigates to Reports
- **Steps**: Click the "Maintenance cost (30d)" tile.
- **Expected result**: Navigates to the Costs & Reports screen.

### KPI-6 — Preventive Compliance tile navigates to Preventive plans
- **Steps**: Click the "Preventive compliance (30d)" tile.
- **Expected result**: Navigates to the Preventive maintenance plans screen. If there were no preventive Work Orders due in the last 30 days, the tile shows "—" instead of a misleading 0%/100%.

### KPI-7 — Downtime tile navigates to filtered equipment
- **Steps**: Click the "Downtime (30d)" tile.
- **Expected result**: Navigates to the Equipment list filtered to currently down equipment (same filter as Out of Service).

### KPI-8 — Highest Maintenance Cost ranking
- **Pre-conditions**: At least one asset with recorded costs (labor/material/other) in the last 30 days.
- **Steps**: Scroll to "Highest maintenance cost (30d)" below the KPI tiles.
- **Expected result**: Assets are listed highest-cost first, each showing gym name and total €. Clicking a row navigates to that asset's Equipment detail page. The section is hidden entirely if there are no costs in the window.

### KPI-9 — Tenant isolation
- **Pre-conditions**: Two different organizations/managers, each with their own equipment/work orders/costs.
- **Steps**: Log in as a manager of Organization A; note the KPI numbers. Log in as a manager of Organization B.
- **Expected result**: Organization B's KPIs and ranking only reflect Organization B's data — never Organization A's.

---

## Parts & Inventory (v0.19)

Feature summary: managers maintain a structured catalog of spare parts (name, SKU, supplier, unit cost, minimum/current stock). Technicians can consume a tracked part directly from a Work Order's cost panel — this decrements stock and automatically creates a "material" cost line, instead of typing a free-text material. Stock can never go negative, and every stock change (restock, usage, initial stock) is recorded in an auditable transaction history per part.

### PI-1 — Create a part
- **Pre-conditions**: Logged in as an organization admin, maintenance manager, or gym manager.
- **Steps**: Go to Dashboard → "Parts & Inventory" → "New part" → fill in Name, SKU, Supplier, Unit cost, Minimum stock, Initial stock → Save.
- **Expected result**: Redirected to the Parts list; the new part appears with the entered values. If Initial stock > 0, an "Adjustment" transaction for the initial stock is recorded (visible in PI-6).

### PI-2 — Technician cannot create or edit parts
- **Pre-conditions**: Logged in as a technician.
- **Steps**: Attempt to reach `/parts/new` or edit an existing part (directly or via UI, if reachable).
- **Expected result**: The write is rejected ("Not authorized") — only organization_admin/maintenance_manager/gym_manager roles can create, edit, or restock parts. Technicians can still view parts and consume them on a Work Order they are assigned to.

### PI-3 — Edit a part
- **Pre-conditions**: An existing part; logged in as a manager.
- **Steps**: Open the part detail screen → change Name/SKU/Supplier/Unit cost/Minimum stock/Status → Save.
- **Expected result**: Changes persist and are reflected immediately on reload; the part's `updated_at` changes.

### PI-4 — Restock a part
- **Pre-conditions**: An existing part with some current stock; logged in as a manager.
- **Steps**: Open the part detail screen → enter a quantity in "Restock (quantity)" → tap "Restock".
- **Expected result**: Current stock increases by that quantity. A "Restock" transaction is added to the history showing the stock after the change. Attempting to restock with a zero/negative/blank quantity shows a validation error and does not call the server.

### PI-5 — Consume a part on a Work Order (happy path)
- **Pre-conditions**: A Work Order assigned to the logged-in technician; an active part with current stock greater than 0.
- **Steps**: Open the Work Order → Costs & Work Report → "Use part from inventory" → select the part chip → enter a quantity within available stock → "Use part".
- **Expected result**: A new "material" cost line appears in the cost list for the part's name and quantity × unit cost. The part's displayed stock (chip label) decreases by that quantity. A confirmation message appears ("Part used.").

### PI-6 — Transaction history reflects usage
- **Pre-conditions**: Continue from PI-5.
- **Steps**: Go back to the part's detail screen → scroll to "Transaction history".
- **Expected result**: A "Usage" entry appears showing the negative quantity delta, the resulting stock, and the Work Order number it was consumed on.

### PI-7 — Cannot over-consume a part (stock never goes negative)
- **Pre-conditions**: A part with a small current stock (e.g. 2 units); a Work Order assigned to the logged-in technician.
- **Steps**: In "Use part from inventory", select the part and enter a quantity greater than its current stock (e.g. 5) → "Use part".
- **Expected result**: The action is rejected with an "Insufficient stock" message; no cost line or stock change occurs.

### PI-8 — Only the assignee or a manager can consume a part on a Work Order
- **Pre-conditions**: A Work Order assigned to Technician A; a part with stock.
- **Steps**: Log in as Technician B (not assigned to that Work Order) and attempt to use a part on it (if the cost panel is reachable). Separately, confirm a manager (organization_admin/maintenance_manager/gym_manager) can use a part on any Work Order in their scope.
- **Expected result**: Technician B's attempt is rejected ("Not authorized"); the manager's attempt succeeds.

### PI-9 — Low stock warning
- **Pre-conditions**: A part whose minimum stock is, e.g., 5.
- **Steps**: Consume or restock the part so current stock drops to at or below 5.
- **Expected result**: A "Low stock" badge appears next to the part in the Parts list, on its detail page, and on its chip in the Work Order cost panel's part picker. Using a part that brings stock to/below the minimum shows the "Stock is now low." message.

### PI-10 — Inactive parts are hidden from consumption
- **Pre-conditions**: A part set to Status = Inactive (via PI-3).
- **Steps**: Open a Work Order's cost panel.
- **Expected result**: The inactive part does not appear in the "Use part from inventory" picker. Attempting to consume it directly (if forced) is rejected with "Part is inactive". It still appears (de-emphasized) in the Parts list with an "Inactive" badge for historical reference.

### PI-11 — Tenant isolation
- **Pre-conditions**: Two different organizations, each with their own parts.
- **Steps**: Log in as a manager of Organization A; note the parts list. Log in as a manager of Organization B.
- **Expected result**: Organization B only sees its own parts, never Organization A's, and cannot consume Organization A's parts on its own Work Orders.

---

## Scheduling & Technician Capacity (v0.20)

Feature summary: managers can set a Work Order's planned start date/time; technicians see their "My Day" list sorted chronologically with a "Next job" quick-nav shortcut; managers get a Technician Schedule view showing each technician's workload (active/overdue counts, upcoming jobs with times) plus an "Unassigned work" section.

### SCH-1 — Manager schedules a work order
- **Pre-conditions**: Logged in as an organization admin, maintenance manager, or gym manager; an open/assigned/in-progress/on-hold Work Order.
- **Steps**: Open the Work Order detail → "Scheduling" card → pick a date and time → "Save schedule".
- **Expected result**: Confirmation message appears. Reopening the Work Order shows the same planned start pre-filled.

### SCH-2 — Cannot schedule a closed work order
- **Pre-conditions**: A completed or cancelled Work Order.
- **Steps**: Open its detail screen as a manager.
- **Expected result**: The "Scheduling" card is not shown (closed work orders are excluded client-side), and the underlying RPC rejects an attempt with "Cannot schedule a closed work order" if called directly.

### SCH-3 — Only managers can schedule
- **Pre-conditions**: Logged in as a technician (including the assignee).
- **Steps**: Open a Work Order detail screen.
- **Expected result**: No "Scheduling" card is visible to the technician (manager-only section); a direct attempt to call the schedule RPC as a technician is rejected ("Not authorized").

### SCH-4 — Technician "My Day" is sorted chronologically
- **Pre-conditions**: A technician assigned to 2+ Work Orders due/planned for today, at different times.
- **Steps**: Log in as that technician → open the Technician home screen → "Work Today".
- **Expected result**: Entries are listed earliest-time-first, each showing its scheduled time (HH:mm) alongside the work order number.

### SCH-5 — "Next job" quick navigation
- **Pre-conditions**: Continue from SCH-4, with at least one not-yet-completed job today.
- **Steps**: Look at the top of "Work Today" for the "Next job" card.
- **Expected result**: It shows the earliest upcoming (non-completed) job's time and title. Tapping it navigates straight to that Work Order's detail screen.

### SCH-6 — Manager Technician Schedule view
- **Pre-conditions**: Logged in as a manager; at least one technician with assigned active Work Orders (some overdue).
- **Steps**: Go to Dashboard → "Technician schedule".
- **Expected result**: Each technician is listed with an "active" count badge and an "overdue" count badge (only shown when >0), followed by their upcoming jobs sorted by time. Tapping a job navigates to its Work Order detail.

### SCH-7 — Unassigned work is visible to managers
- **Pre-conditions**: At least one open Work Order with no technician assigned.
- **Steps**: On the Technician Schedule screen, scroll to "Unassigned work".
- **Expected result**: The unassigned Work Order appears there (not under any technician), so managers can spot capacity gaps and assign it.

### SCH-8 — Tenant isolation
- **Pre-conditions**: Two different organizations, each with their own technicians and work orders.
- **Steps**: Log in as a manager of Organization A, then Organization B.
- **Expected result**: Each manager's Technician Schedule only shows their own organization's technicians and work orders.

## SLA & Escalations (v0.21)

### SLA-1 — Default SLA targets apply with no configuration
- **Pre-conditions**: An organization that has never set any custom SLA policy. Create a new Work Order with priority "Urgent".
- **Steps**: Open the new Work Order's detail screen as its assignee or a manager.
- **Expected result**: An "SLA" card appears showing "Response" and "Resolution" badges with an elapsed percentage close to 0%, using the default Urgent targets (30 min response / 4h resolution) — no manual configuration needed.

### SLA-2 — Manager can view and override SLA targets per priority
- **Pre-conditions**: Logged in as an organization admin or maintenance manager.
- **Steps**: Go to Dashboard → "SLA targets". Observe each of the 4 priority cards (Low/Normal/High/Urgent), each tagged "Default". Change the "High" priority's response minutes to 60 and resolution minutes to 240, then tap Save.
- **Expected result**: The row now shows a "Custom" tag instead of "Default", and the values persist after navigating away and back.

### SLA-3 — Custom SLA target affects new and existing High-priority work orders
- **Pre-conditions**: Continue from SLA-2 with the custom "High" policy saved.
- **Steps**: Open any High-priority Work Order's detail screen.
- **Expected result**: The SLA card's response deadline reflects 60 minutes from creation (not the default 120), and the resolution deadline reflects 240 minutes (not the default 480).

### SLA-4 — Validation rejects invalid SLA targets
- **Pre-conditions**: On the SLA targets screen as a manager.
- **Steps**: Try to save a policy with resolution minutes smaller than response minutes (e.g. response 500, resolution 100). Try to save 0 or a negative value in either field.
- **Expected result**: Both attempts are rejected with a clear error message; no policy is saved/changed.

### SLA-5 — Non-manager cannot change SLA targets
- **Pre-conditions**: Logged in as a technician.
- **Steps**: Attempt to navigate directly to the SLA targets screen (or call the underlying save action).
- **Expected result**: The save action is rejected ("Not authorized"); technicians can still view SLA badges on a Work Order they're assigned to, but cannot change organization-wide targets.

### SLA-6 — Response SLA is marked "Met" once work starts
- **Pre-conditions**: An open Work Order within its response window.
- **Steps**: Transition the Work Order to "In progress" (as the assigned technician) before the response deadline passes. Reopen the Work Order detail screen.
- **Expected result**: The "Response" badge shows "Met" (green/positive tone) instead of a percentage, and no longer changes even as time passes.

### SLA-7 — Response SLA shows "Breached" once the deadline passes unanswered
- **Pre-conditions**: An open Work Order (not yet started) whose response deadline is in the past (e.g. a Low-priority ticket created more than 24h ago with nobody having started work).
- **Steps**: Open its detail screen as a manager or the assignee.
- **Expected result**: The "Response" badge shows "Breached" in a danger tone, since it's still unresponded past its deadline.

### SLA-8 — Resolution SLA shows elapsed percentage and breach similarly
- **Pre-conditions**: An in-progress Work Order approaching or past its resolution deadline.
- **Steps**: Open its detail screen at different points in time (e.g. before 75%, between 75-90%, after 100% of the resolution window).
- **Expected result**: The "Resolution" badge shows an increasing percentage with a warning tone from 75% onward, then "Breached" in a danger tone once the deadline passes (assuming the Work Order is not yet completed). Once completed, it shows "Met" instead.

### SLA-9 — SLA card is hidden for cancelled work orders
- **Pre-conditions**: A cancelled Work Order.
- **Steps**: Open its detail screen.
- **Expected result**: No SLA card is shown (SLA targets no longer apply once a Work Order is cancelled).

### SLA-10 — Approaching-threshold and breach notifications fire once each
- **Pre-conditions**: A notification rule configured with trigger "SLA risco de resposta"/"SLA response risk" (or "SLA risco de resolução"/"SLA resolution risk"), active, recipient role covering the relevant manager/technician. At least one Work Order whose response or resolution window will cross 75%, then 90%, then 100% (breach) over time, with the scheduled notification scan running periodically (e.g. via the existing cron-invoked Edge Function).
- **Steps**: Observe the recipient's notification inbox as time passes through each threshold crossing.
- **Expected result**: Exactly one notification fires when the 75% mark passes, one more at the 90% mark, and one more at the breach (100%) mark — never duplicated on subsequent scans, consistent with the existing idempotent `work_order_overdue`/`preventive_due` notification behavior.

### SLA-11 — Tenant isolation for SLA policies
- **Pre-conditions**: Two different organizations, each with their own SLA overrides.
- **Steps**: Log in as a manager of Organization A, then Organization B, and view the SLA targets screen for each.
- **Expected result**: Each manager only sees and can edit their own organization's SLA policies; Organization A's custom values never appear for Organization B (and vice versa).

---

## Multi-Gym SaaS Maturity (v0.22)

Feature summary: managers can scope a team member's access to one or more specific gyms within the organization (instead of implicit full-organization access), and organization-wide managers (org admin / maintenance manager) get a new "Gym comparison" report showing active/overdue work orders, maintenance cost and preventive compliance side-by-side per gym. Organization-wide manager roles always retain full access to every gym regardless of any gym assignment.

### MG-1 — Assign a technician to a single gym
- **Pre-conditions**: Logged in as an organization admin or maintenance manager. An organization with at least 2 gyms and a technician membership.
- **Steps**: Go to Dashboard → Team → open the technician's edit screen. Under "Assigned gyms", tap exactly one gym chip to select it, then Save.
- **Expected result**: Save succeeds. Reopening the edit screen shows only that one gym chip selected.

### MG-2 — Assign a technician/gym manager to multiple gyms
- **Steps**: On the same edit screen, tap a second gym chip (both now selected), then Save.
- **Expected result**: Save succeeds; reopening the screen shows both gyms selected.

### MG-3 — Gym assignment picker is hidden for organization-wide roles
- **Steps**: Open the edit screen for a member with role "Organization admin" or "Maintenance manager".
- **Expected result**: No "Assigned gyms" picker is shown for these roles (they implicitly have access to every gym in the organization already).

### MG-4 — Gym-scoped technician can only access their assigned gym's data
- **Pre-conditions**: A technician assigned to Gym A only (MG-1). Equipment/work orders/requests exist in both Gym A and Gym B.
- **Steps**: Log in as that technician. Browse Equipment, Work Orders and Requests lists.
- **Expected result**: Only Gym A's equipment/work orders/requests are visible; Gym B's records never appear, and attempting to open a Gym B record directly (if its id/link is known) is rejected as not authorized.

### MG-5 — Organization-wide managers retain full access regardless of gym assignment
- **Pre-conditions**: An organization admin or maintenance manager with no `membership_gyms` rows (the default — never assigned any specific gym).
- **Steps**: Log in as that manager. Browse Equipment, Work Orders and Requests across all gyms in the organization.
- **Expected result**: All gyms' records are visible and editable, confirming the "no weakened tenant isolation" rule — org-wide roles are never restricted by the (empty) gym assignment list.

### MG-6 — Non-manager cannot change gym assignments
- **Pre-conditions**: Logged in as a technician or gym manager (non organization-admin/maintenance-manager role).
- **Steps**: Attempt to call the gym assignment save action directly (e.g. via the underlying service call), bypassing the UI which already hides it for most roles.
- **Expected result**: The action is rejected ("Not authorized").

### MG-7 — Gym comparison report is visible to organization-wide managers
- **Pre-conditions**: Logged in as an organization admin or maintenance manager, organization has 2+ active gyms with some work order/cost/PM history.
- **Steps**: Go to Dashboard → "Gym comparison".
- **Expected result**: A card per gym appears, each showing active work orders, overdue work orders, maintenance cost total (last 30 days) and preventive compliance percentage, ordered by gym name.

### MG-8 — Gym comparison link and report are not available to gym-scoped roles
- **Pre-conditions**: Logged in as a technician, gym manager or staff member.
- **Steps**: Check the Dashboard for a "Gym comparison" link.
- **Expected result**: The link is not shown. Navigating directly to the Gym Comparison screen returns no rows (or an authorization error), since `get_gym_comparison` only returns gyms the caller can access as an organization-wide manager.

### MG-9 — Gym comparison metrics reflect per-gym reality
- **Pre-conditions**: Two gyms, Gym A with 2 overdue work orders and €300 of costs in the last 30 days, Gym B with 0 overdue work orders and €50 of costs.
- **Steps**: Open the Gym Comparison report as an organization-wide manager.
- **Expected result**: Gym A's card shows "2" overdue work orders in a warning tone and €300.00 maintenance cost; Gym B's card shows "0" overdue work orders in a neutral tone and €50.00 maintenance cost.

### MG-10 — Tenant isolation holds for gym assignment and comparison across organizations
- **Pre-conditions**: Two different organizations, each with their own gyms and gym-scoped members.
- **Steps**: Log in as a manager of Organization A and view the Gym Comparison report and a member's gym assignment picker; repeat as a manager of Organization B.
- **Expected result**: Organization A's managers only ever see Organization A's gyms (in both the comparison report and the assignment picker); Organization B's gyms and members are never visible or selectable, and vice versa.

---

## Technician Mobile & Offline (v0.23)

Feature summary: technicians can scan an equipment QR code (reusing the existing public QR sticker) to jump straight to that asset's page, respecting gym-scoping from v0.22; and the work order detail screen keeps working when connectivity drops mid-job — checklist answers, status transitions, part consumption and photo capture are queued on-device and flushed to the server once back online, each retry-safe (no double stock deduction, no duplicate checklist/photo rows). The technician home screen also surfaces today's job/urgent counts, a "Start next job" action, a "Scan equipment QR" quick action, and a pending-sync banner with a manual "Sync now" button.

### TO-1 — Scanning an equipment QR code opens the correct asset
- **Pre-conditions**: Logged in as a technician assigned to Gym A. A printed/displayed QR sticker for an asset in Gym A (from Equipment → asset detail or Print QRs).
- **Steps**: From the Technician home, tap "Scan equipment QR", grant camera permission if prompted, and scan the sticker.
- **Expected result**: The app navigates directly to that asset's Equipment detail page.

### TO-2 — QR scan respects gym scoping
- **Pre-conditions**: A technician assigned to Gym A only (per v0.22). A QR sticker for an asset that belongs to Gym B.
- **Steps**: Scan the Gym B asset's QR code as the Gym-A-only technician.
- **Expected result**: The scan is rejected with an error (e.g. "not authorized" / asset not found) rather than opening the Gym B asset.

### TO-3 — Camera permission denial is handled gracefully
- **Steps**: Open "Scan equipment QR" and deny the camera permission prompt.
- **Expected result**: The screen shows a clear message that camera access is required, without crashing, and offers a way to grant permission or go back.

### TO-4 — Answering a checklist item while offline queues instead of failing
- **Pre-conditions**: A technician has an in-progress work order with an open checklist assigned to them. Device connectivity can be toggled off (e.g. airplane mode).
- **Steps**: Open the work order, turn off connectivity, then answer a checklist item (Yes/No).
- **Expected result**: The answer is accepted locally (no error shown) and the app remains usable; the action is queued for later sync.

### TO-5 — Transitioning work order status while offline queues instead of failing
- **Steps**: While still offline, tap "Start work" (or "Put on hold" / "Complete work" as applicable for the current status).
- **Expected result**: The transition is accepted locally without an error; it is queued for sync rather than applied immediately.

### TO-6 — Consuming a part while offline queues instead of failing
- **Steps**: While still offline, select a part and quantity in the work order's cost panel and tap "Use part".
- **Expected result**: A "queued, will sync when back online" style message is shown instead of an immediate stock-after/low-stock result (which can't be known until the operation actually applies on the server).

### TO-7 — Capturing a photo while offline queues instead of failing
- **Steps**: While still offline, tap "Add photo" on the work order detail screen and take/pick a photo.
- **Expected result**: A "offline, will upload automatically once back online" style message is shown; no error occurs.

### TO-8 — Reconnecting flushes the queue in order with no duplicate side effects
- **Pre-conditions**: At least one of each queued action type from TO-4 through TO-7 is pending for the same work order.
- **Steps**: Turn connectivity back on. From the Technician home, note the pending-actions banner, then tap "Sync now".
- **Expected result**: All queued actions apply successfully in the order they were created (e.g. a status transition from "assigned" to "in_progress" happens before a checklist answer that depends on being in progress); the part's stock is decremented exactly once (not twice); the photo appears exactly once in the work order's Photos section; the pending-actions banner disappears once the queue is empty.

### TO-9 — A genuinely invalid queued action surfaces a clear sync failure
- **Pre-conditions**: A queued part-consumption action whose quantity would be rejected by the server (e.g. exceeds available stock, or the part was deleted while offline).
- **Steps**: Reconnect and tap "Sync now".
- **Expected result**: Sync stops at the failing action and shows its error message; actions queued after it remain pending (not silently dropped or applied out of order) until the failing one is resolved or discarded.

### TO-10 — Pending-sync banner and counts are accurate on the technician home
- **Pre-conditions**: Several actions queued across one or more work orders while offline.
- **Steps**: Reconnect and open the Technician home screen before tapping "Sync now".
- **Expected result**: The banner shows the correct total count of pending actions; after a successful "Sync now", the banner disappears and the count resets to zero.

### TO-11 — "Start next job" and job/urgent counts reflect today's schedule
- **Pre-conditions**: A technician has 3 jobs scheduled for today, 1 of which is "urgent" priority.
- **Steps**: Open the Technician home screen.
- **Expected result**: The home screen shows "3 jobs today" and "1 urgent"; the "Start next job" button navigates to the soonest-scheduled job.

---

## AI Maintenance Assistant (v0.24)

Feature summary: a new "Equipment to watch this week" report answers the manager question "Which equipment should I worry about this week?" using a deterministic, fully explainable risk score computed from existing operational data (corrective work orders, overdue preventive maintenance, recurring issue patterns, and maintenance cost trend over the last 30 days). There is no generative/LLM text in this version — every flagged asset lists its exact `reasons`, citing the underlying record counts, so the output is advisory and auditable rather than a black-box recommendation. The link is visible to organization-wide managers (org admin / maintenance manager) and gym-scoped managers (gym manager), and tenant/gym isolation from v0.22 is preserved.

### AI-1 — Equipment with multiple recent corrective work orders is flagged
- **Pre-conditions**: An asset has 2+ corrective (non-preventive) work orders created in the last 30 days.
- **Steps**: Log in as a manager and open Dashboard → "Equipment to watch".
- **Expected result**: The asset appears in the list with a risk score > 0, and its reasons include a line citing the exact corrective work order count (e.g. "2 corrective work order(s) in the last 30 days") and "Recurring issue pattern detected".

### AI-2 — Equipment with overdue preventive maintenance is flagged
- **Pre-conditions**: An asset has an active preventive maintenance plan whose `next_due_at` is in the past.
- **Steps**: Open "Equipment to watch" as a manager.
- **Expected result**: The asset's reasons include a line citing the exact number of overdue days (e.g. "Preventive maintenance overdue by 12 day(s)").

### AI-3 — A cost spike on an asset is flagged
- **Pre-conditions**: An asset's total maintenance cost in the last 30 days is more than 50% higher than the prior 30-day period.
- **Steps**: Open "Equipment to watch" as a manager.
- **Expected result**: The asset's reasons include a line citing the percentage cost increase (e.g. "Maintenance cost up 85% vs previous period").

### AI-4 — Equipment with no issues is not shown
- **Pre-conditions**: An asset with no corrective work orders, no overdue preventive maintenance, and stable or no cost in the last 60 days.
- **Steps**: Open "Equipment to watch" as a manager.
- **Expected result**: The asset does not appear in the list (its computed risk score is 0).

### AI-5 — Tapping a flagged asset opens its equipment detail page
- **Steps**: From the "Equipment to watch" list, tap any flagged asset's card.
- **Expected result**: The app navigates to that asset's Equipment detail page, where the full maintenance history (cited by the risk reasons) can be reviewed.

### AI-6 — Report respects gym scoping for gym managers
- **Pre-conditions**: A gym manager assigned to Gym A only (per v0.22). A flagged asset exists in Gym B.
- **Steps**: Log in as the Gym A gym manager and open "Equipment to watch".
- **Expected result**: Only Gym A's flagged equipment appears; the Gym B asset never appears, even if it would otherwise be flagged.

### AI-7 — Report link is hidden for non-manager roles
- **Steps**: Log in as a technician or staff member and check the Dashboard.
- **Expected result**: No "Equipment to watch" link is shown.

### AI-8 — Tenant isolation holds across organizations
- **Pre-conditions**: Two different organizations, each with flagged equipment.
- **Steps**: Log in as a manager of Organization A, then Organization B, and view "Equipment to watch" for each.
- **Expected result**: Each manager only ever sees their own organization's flagged equipment; Organization A's assets never appear for Organization B's managers, and vice versa.


## Automation Engine (v0.25)

Feature summary: a new "Automation engine" screen lets managers define rules that are evaluated automatically in the background (via a scheduled scan, mirroring the existing notification scheduler) and take an action without any manual step: notify a role, escalate, and/or flag equipment for review. Three trigger types are supported: **repeated corrective work orders** (e.g. 3+ corrective WOs in 30 days → notify Maintenance Manager + flag equipment for review), **preventive maintenance overdue** (e.g. overdue by more than 7 days → escalate to Gym Manager), and **cost vs. replacement value** (e.g. cumulative maintenance cost reaches 80% of an asset's configured replacement value → flag equipment for replacement review). Every firing is recorded in an execution history with idempotency (never re-fires the same occurrence twice) and failure/retry state (a failed action is retried on the next scan instead of being silently dropped).

### AUTO-1 — Create a "repeated corrective work orders" rule
- **Steps**: Log in as an organization admin, maintenance manager, or gym manager. Open Dashboard → "Automation engine". Create a rule named "Repeated failures", trigger "Repeated corrective work orders", minimum count 3, window 30 days, notify "Maintenance manager", enable "Flag equipment for review", save.
- **Expected result**: The rule appears in "Existing rules" marked Active, showing "3 corrective work orders in 30 days" and "Notifies: maintenance manager · flags equipment".

### AUTO-2 — Rule fires when an asset crosses the corrective-frequency threshold
- **Pre-conditions**: The rule from AUTO-1 is active. An asset accumulates 3 corrective (non-preventive) work orders within 30 days.
- **Steps**: Wait for (or manually trigger, if you have operator access) the scheduled automation scan to run, then check the asset's Equipment detail page and the maintenance manager's notifications inbox.
- **Expected result**: The asset shows a "Equipment flagged for review" card with a reason citing the exact count (e.g. "3 corrective work order(s) in the last 30 day(s)"); the maintenance manager receives a notification; the Automation screen's execution history shows a "success" row for this asset with the same summary text.

### AUTO-3 — Rule does not re-fire for an occurrence already handled
- **Pre-conditions**: AUTO-2 has already fired successfully for an asset (no new corrective work order since).
- **Steps**: Let the scheduled scan run again.
- **Expected result**: No duplicate notification is sent and no new execution history row is created for the same occurrence; the asset remains flagged from the earlier firing.

### AUTO-4 — A new corrective work order re-triggers the rule
- **Pre-conditions**: An asset was already flagged per AUTO-2, then a new corrective work order is logged for it while the condition still holds.
- **Steps**: Let the scheduled scan run again.
- **Expected result**: A new execution history row appears for the asset (new occurrence) and a fresh notification is sent, since a genuinely new corrective work order extended the pattern.

### AUTO-5 — Preventive maintenance overdue escalation
- **Steps**: Create a rule named "PM escalation", trigger "Preventive maintenance overdue", overdue days 7, notify "Gym manager", save. Ensure a preventive maintenance plan's next due date is more than 7 days in the past.
- **Expected result**: After the scheduled scan runs, the gym manager receives a notification citing the exact overdue days (e.g. "Preventive maintenance overdue by 12 day(s)"); the execution history shows a "success" row for the plan's asset.

### AUTO-6 — Cost vs. replacement value flags equipment for replacement review
- **Pre-conditions**: An asset has a replacement value configured (Equipment → edit equipment → "Replacement value (€)"). Its cumulative maintenance cost reaches the configured percentage of that value.
- **Steps**: Create a rule named "Replacement review", trigger "Cost vs. replacement value", percentage 80, notify "Maintenance manager", enable "Flag equipment for review", save. Let the scheduled scan run.
- **Expected result**: The asset is flagged with a reason citing the cost and percentage (e.g. "Maintenance cost €2100.00 reached 84.0% of replacement value"); assets without a configured replacement value are never evaluated by this rule.

### AUTO-7 — Manager clears a flag once addressed
- **Pre-conditions**: An asset is currently flagged for review (from any automation rule).
- **Steps**: Open the asset's Equipment detail page as a manager and tap "Clear flag".
- **Expected result**: The "Equipment flagged for review" card disappears; the flag badge disappears from the Equipment list; the action is recorded in the audit log.

### AUTO-8 — Clear-flag action is hidden for non-manager roles
- **Steps**: Log in as a technician and open a flagged asset's Equipment detail page.
- **Expected result**: The flagged card is visible (informational) but no "Clear flag" button is shown.

### AUTO-9 — Rule validation rejects incomplete conditions
- **Steps**: In the Automation screen, attempt to save a "Repeated corrective work orders" rule with the count or window field left blank or out of range (e.g. 0 or 400).
- **Expected result**: Save fails with a clear validation message (e.g. "Corrective work order count must be between 1 and 50" / "Window (days) must be between 1 and 365"); no rule is created.

### AUTO-10 — Deactivating a rule stops it from firing
- **Steps**: Edit an active rule, untoggle "Rule active", save. Let the scheduled scan run against conditions that would otherwise fire it.
- **Expected result**: No new notification or execution history row is created for that rule while inactive.

### AUTO-11 — Deleting a rule removes it and its history
- **Steps**: Delete a rule from the Automation screen (confirm the delete).
- **Expected result**: The rule disappears from "Existing rules"; its past execution history rows are also removed (cascade delete).

### AUTO-12 — Automation screen is hidden for non-manager roles
- **Steps**: Log in as a technician or staff member and check the Dashboard.
- **Expected result**: No "Automation engine" link is shown; direct navigation to the screen is blocked by RLS (no rules load, matching the same manager-only pattern as Notification rules / Equipment to watch).

### AUTO-13 — A failed action is retried on the next scan instead of being dropped
- **Pre-conditions**: Requires operator access to simulate a transient failure during a scan (e.g. a temporary data issue on one matched asset while others in the same rule succeed).
- **Steps**: Trigger a scan where one matched entity's action fails.
- **Expected result**: The execution history shows a "failed" row with an error message and `retry_count` of at least 1 for that entity, while other matched entities in the same scan still succeed independently; the next scan retries the failed entity (it is not permanently skipped).

---

## Equipment Default Checklists (v0.26)

Feature summary: a manager can now configure, per piece of equipment, one or more checklist templates that must **always** be included on every Work Order raised for that equipment — corrective (from a maintenance request) and preventive (scheduled or manually generated) alike. Previously a checklist could only be attached to a Work Order one-at-a-time, after the fact, and only preventive plans had any default. The new "Default checklists" card lives on the Equipment detail screen; a technician completing the Work Order sees every required item from every applicable checklist merged into one list, and must complete all required items from all of them before the Work Order can be closed.

### CHK-1 — Assign default checklists to a piece of equipment
- **Pre-conditions**: Logged in as an organization admin, maintenance manager, or gym manager. At least two checklist templates exist in the organization (Checklists screen).
- **Steps**: Open Equipment → select a piece of equipment → "Default checklists" card → tap two checklists to check them → "Save checklists".
- **Expected result**: "Default checklists saved" confirmation appears. Reloading the Equipment detail page still shows both checklists checked.

### CHK-2 — Default checklists are optional
- **Steps**: On the "Default checklists" card, uncheck all checklists → "Save checklists".
- **Expected result**: Save succeeds with no error; the equipment now has no default checklists.

### CHK-3 — Default checklists card is hidden for non-manager roles
- **Steps**: Log in as a technician and open any Equipment detail page.
- **Expected result**: No "Default checklists" card is shown (read-only roles cannot reconfigure defaults).

### CHK-4 — Corrective Work Order automatically includes the equipment's default checklists
- **Pre-conditions**: An asset has one or more default checklists assigned (CHK-1). A maintenance request exists for that asset.
- **Steps**: As a manager, open the maintenance request and "Create Work Order". Open the newly created Work Order as the assigned technician.
- **Expected result**: The Work Order's checklist shows every item from every one of the asset's default checklists, without any manual "attach checklist" step.

### CHK-5 — Preventive Work Order includes both the plan's own checklist and the equipment's defaults
- **Pre-conditions**: An asset has a default checklist assigned (CHK-1) AND a preventive maintenance plan with its own separate checklist template configured.
- **Steps**: Generate a Work Order from that plan (manually via "Generate work order now", or let the scheduled generator create it).
- **Expected result**: The Work Order's checklist contains the union of the plan's own checklist items and the asset's default checklist items (no duplicates, even if the same checklist happens to be used in both places).

### CHK-6 — Required items from every applicable checklist must be completed before closing
- **Pre-conditions**: A Work Order has items from two different checklists (CHK-4 or CHK-5), each with at least one required item.
- **Steps**: As the assigned technician, answer the required items from only one of the two checklists, then attempt to mark the Work Order "Completed".
- **Expected result**: Completion is rejected ("Complete all required checklist items before closing the work order") until the required items from both checklists are answered.

### CHK-7 — Changing an equipment's default checklists does not affect already-created Work Orders
- **Pre-conditions**: A Work Order already exists for an asset with its checklist items snapshotted (CHK-4).
- **Steps**: As a manager, change the asset's default checklists (add or remove one) on the Equipment detail page, then reopen the existing (already-created) Work Order.
- **Expected result**: The existing Work Order's checklist is unchanged — it keeps the items that were snapshotted at creation time. Only new Work Orders created after the change reflect the updated defaults.

## v0.26.1 — Bug fixes from manual testing pass

Six issues reported during manual testing of v0.26, all fixed in this pass.

### BF-1 — QR card is now at the top of the Equipment detail page
- **Steps**: Open any Equipment detail page (active, not archived).
- **Expected result**: The order of cards is now: Status → Permanent equipment QR → (Flagged for review, if any) → Default checklists → Maintenance history → Equipment timeline → Removal. The QR card no longer appears below the "Default checklists" card.

### BF-2 — Work order overdue badge respects a rescheduled planned start time
- **Pre-conditions**: A Work Order has a `due_at` in the past, but a manager has since rescheduled it (Schedule action) to a `planned_start_at` in the future.
- **Steps**: View that Work Order on the Technician Schedule screen (both "my jobs" and "unassigned" lists) and on the Work Orders list "Overdue" filter.
- **Expected result**: The Work Order is **not** shown as "Atrasada"/"Overdue" — the overdue check now uses the same effective schedule time (`planned_start_at` if set, otherwise `due_at`) that is displayed next to the job, instead of a stale `due_at` alone.
- **Regression check**: A Work Order with no `planned_start_at` and a `due_at` in the past is still correctly flagged overdue.

### BF-3 — Checklist template delete confirmation shows a visible error if blocked
- **Pre-conditions**: A checklist template is still referenced by an open Work Order or an active preventive maintenance plan.
- **Steps**: Go to Checklists → open that template → "Eliminar checklist"/"Delete checklist" → "Confirmar eliminação"/"Confirm delete".
- **Expected result**: An error message (e.g. "This checklist is associated with N open work order(s)...") now appears directly below the Confirm/Cancel buttons, so it's visible without having to scroll to the top of the page. The template is not deleted.
- **Steps (happy path)**: Repeat with a template that has no open Work Orders or active PM plans referencing it.
- **Expected result**: The template is deleted and disappears from the list; no error is shown.

### BF-4 — "Equipamentos a vigiar" (equipment risk report) no longer throws 42702
- **Pre-conditions**: Logged in as an organization admin, maintenance manager, or gym manager, with at least one asset that has recent corrective work orders, overdue preventive maintenance, or a cost spike.
- **Steps**: Open the AI Maintenance Assistant / equipment risk report screen.
- **Expected result**: The list of at-risk equipment loads successfully with risk scores and reasons — no "42702 · column reference 'asset_id' is ambiguous" error.

### BF-5 — Technician home "Work for today" is a single, unified section
- **Steps**: Log in as a technician with at least one job scheduled for today and open the Technician home screen.
- **Expected result**: There is now one "Work for today" section (instead of a separate summary card above a second, distant job list) that shows the job/urgent counts, a "Start next job" button (when applicable), a "Scan equipment QR" button, and the full list of today's jobs together in one place.

### BF-6 — Parts & materials are merged into one section with a live-updating total
- **Pre-conditions**: Open a Work Order's cost panel as the assigned technician. The organization has at least one active tracked part in inventory.
- **Steps**: Scroll to "Parts & materials". Tap a part chip to select a tracked part, or instead type a free-text name for an unregistered part, enter a quantity (and unit cost, for the free-text case).
- **Expected result**: One section now covers both flows — selecting a part chip fills in its name and unit cost automatically and the button reads "Use part from stock"; typing a custom name clears any selected chip and the button reads "Add material", still asking for name/price/quantity as before.
- **Steps**: With the Parts & materials and Labor fields empty, note the displayed "Total €...". Then type values into the Labor hours/rate fields and/or the Parts & materials quantity/unit cost fields, without pressing any "Add"/"Use part" button yet.
- **Expected result**: The displayed total updates immediately as values are typed, without needing to press "Add labor", "Add material", or "Use part from stock" first. Pressing the relevant button still persists the entry as before (and the total continues to reflect the saved total plus any other still-unsaved fields).

## v0.27 — Second bug-fix pass (notifications, checklist deletion, checklist UI, translations)

Five issues reported during a further manual testing pass, all addressed in this version.

### BF-7 — Tapping a notification opens the related record
- **Pre-conditions**: At least one notification exists in the inbox that relates to a work order, an asset, or a preventive maintenance plan (e.g. an assignment notification, an overdue alert, or a PM-due alert).
- **Steps**: Open Notifications → Inbox, then tap any unread (or read) notification row.
- **Expected result**: The notification is marked read (its unread dot disappears) **and** the app navigates to the related Work Order / Equipment / Preventive plan detail screen. Previously, tapping a notification only marked it read and did nothing else.
- **Regression check**: A notification with no identifiable related record (no matching route) still marks itself read without navigating or crashing.

### BF-8 — Deleting a checklist checkpoint with historical answers shows a clear, actionable error
- **Pre-conditions**: A checklist template has a checkpoint ("item") that has already been answered on at least one work order (i.e. a `checklist_results` row exists for it).
- **Steps**: Go to Checklists → open that template → tap the "×" delete icon next to that checkpoint.
- **Expected result**: Instead of a raw/confusing database error ("23503 · update or delete on table 'checklist_items' violates foreign key constraint..."), a clear message appears directly under the checkpoint list explaining the checkpoint has recorded answer(s) on work order(s) and cannot be deleted, suggesting marking it Optional instead. The checkpoint is not deleted.
- **Steps (happy path)**: Repeat with a checkpoint that has never been answered on any work order.
- **Expected result**: The checkpoint is deleted immediately with no error.

### BF-9 — Default-checklists selector on Equipment detail has a modernized UI
- **Pre-conditions**: Logged in as a manager/admin, viewing an active (non-archived) Equipment detail page, with at least one checklist template existing in the organization.
- **Steps**: Scroll to the "Default checklists" card.
- **Expected result**: Checklists are now shown as rounded, selectable chips (each with its own small checkbox indicator) instead of a plain list of "☑/☐ Name" text rows. A badge next to the card title shows how many checklists are currently selected (e.g. "2 selected"). Tapping a chip toggles its selection (highlighted border/background + filled checkbox when selected); "Save checklists" persists the change as before.

### BF-10 — Default checklists correctly appear on the Work Order for the technician to complete
- **Pre-conditions**: A manager has assigned one or more default checklists to an asset (Equipment detail → Default checklists → Save).
- **Steps**: Create a new Work Order for that asset (via a converted request, manual "Generate work order now" from a PM plan, or the scheduled PM generator), then open that Work Order as the assigned technician.
- **Expected result**: Every checkpoint from the asset's default checklist(s) appears in the Work Order detail screen as a Yes/No card, ready to be answered. This was verified already working end-to-end (snapshotted at work-order-creation time via `apply_asset_default_checklists`, covering all three creation paths) — if a technician reports checklists as missing, check first whether the default checklist was assigned to the asset *before* that specific Work Order was created, since existing Work Orders are intentionally not retroactively updated (see CHK-7 above).

### BF-11 — Translation audit fixes (PT/EN)
- **Steps**: Switch the app language to Portuguese (Profile → Idioma → Português) and visit the "Accept invitation" screen (via an invite link), the Checklists screen, and a Work Order detail screen; then repeat in English.
- **Expected result**:
  - The Accept-invitation screen (header, "Set your password"/"Defina a sua palavra-passe", password labels, help text, "Accept invitation"/"Aceitar convite" button, and validation error fallbacks) is now fully translated — previously it was hardcoded in English regardless of the selected language.
  - On the Checklists screen, a checkpoint's Required/Optional label now reads "Obrigatório"/"Opcional" in Portuguese (previously always showed English "Required"/"Optional"), and the "Saved"/"Deleted"/"Added" confirmation toasts after editing/deleting/adding a checklist or checkpoint are now localized too.
  - On a Work Order detail screen, if a status change (Start/Hold/Resume/Complete) fails, the fallback error title/message now localizes the word "Error" ("Erro") in Portuguese instead of leaving it in English.

## v0.28 — Dashboard personalization, AI auto-assignment, external vendor routing

Four related features delivered together: (1) dashboard tile reordering, (2) per-user dashboard visibility toggles, (3) AI-assisted work order auto-assignment with external vendor routing, (4) a static marketing page.

> **Scope note**: "Reordering" is implemented as Up/Down move buttons in a "Customize" mode, not true drag-and-drop — no gesture/reanimated library is installed in this project and this session had no device/EAS build pipeline available to validate a native dependency addition. AI auto-assignment is manager-triggered (single work order "Auto-assign" button, plus a bulk "Auto-assign all" button) rather than fully automatic at work-order-creation time, to avoid risky changes to the heavily-tested work-order-creation RPCs.

### DB-1 — Reorder dashboard tiles
- **Pre-conditions**: Logged in to the Dashboard with at least a few metric tiles and quick-access links visible.
- **Steps**: Tap "Personalizar"/"Customize" in the Dashboard header. Use the ▲/▼ buttons next to a metric or quick-access link to move it up or down. Tap "Concluído"/"Done".
- **Expected result**: Tiles visually reorder immediately. The new order persists after navigating away and back, and after signing out and back in (stored per-user in `user_dashboard_preferences`).

### DB-2 — Hide/show dashboard tiles from the Profile screen
- **Pre-conditions**: Logged in, on the Profile screen.
- **Steps**: Scroll to the "Painel"/"Dashboard" card. Toggle a few switches off (e.g. "SLA targets", "Automation engine").
- **Expected result**: Returning to the Dashboard, the toggled-off tiles no longer appear (metrics or quick-access links). Toggling them back on restores them. Role-gated tiles (Gym comparison, Equipment to watch, Automation engine) only appear in the Profile list for roles that already see them on the Dashboard.

### AI-1 — Auto-assign a single work order to the least-loaded available technician
- **Pre-conditions**: Logged in as a manager/admin. An unassigned work order exists for an asset with `service_provider = internal`. At least one active technician exists; at least one technician has marked themself "Available" (Technician home toggle).
- **Steps**: Open the work order → tap "Atribuir automaticamente"/"Auto-assign".
- **Expected result**: The work order becomes assigned to an available technician (preferring the one with the fewest currently-open assignments), a confirmation message names the technician, and the manual technician-assignment list below reflects the new assignment.

### AI-2 — Auto-assign routes to the external vendor when the asset is externally serviced
- **Pre-conditions**: An asset has been set to "Fornecedor externo"/"External vendor" with a vendor e-mail (Equipment detail → Service type). An unassigned work order exists for that asset.
- **Steps**: Open the work order → tap "Auto-assign".
- **Expected result**: The work order is **not** assigned to an internal technician. A "Pedido ao fornecedor externo"/"External vendor request" card appears showing the vendor e-mail and status ("pending" → "sent" once the e-mail completes). A "Resend e-mail" button is available to managers if status is not "sent".
- **Regression check**: Attempting auto-assign again on the same (already-routed) work order does not create a duplicate vendor request row.

### AI-3 — Bulk auto-assign all unassigned work orders
- **Pre-conditions**: Logged in as a manager/admin, with several unassigned/open work orders in the list (mix of internal and external assets).
- **Steps**: On the Work Orders list, tap "Atribuir tudo (IA)"/"Auto-assign all (AI)".
- **Expected result**: A summary message reports how many work orders were auto-assigned. Internal-asset work orders get assigned technicians; external-asset ones get vendor requests. A single failure (e.g. no available technician for one work order) does not stop the others from being processed.

### AI-4 — Technician availability toggle
- **Pre-conditions**: Logged in as a technician.
- **Steps**: Open the Technician home screen. Toggle "Disponível para atribuição automática"/"Available for auto-assignment" off.
- **Expected result**: The toggle visually updates immediately. While off, this technician is not selected as a candidate by AI-1/AI-3 (verify by auto-assigning a new internal work order and confirming it goes to a different, available technician, or fails with a clear "no available technician" message if none remain).

### EQ-1 — Set equipment as internal or external at creation time
- **Pre-conditions**: Logged in as a manager/admin, creating new equipment.
- **Steps**: Fill in the equipment form; under "Tipo de assistência"/"Service type", select "Fornecedor externo"/"External vendor"; enter a vendor e-mail.
- **Expected result**: The "Create equipment" button is disabled until a validly-formatted e-mail is entered. On save, the equipment is created with the external vendor configuration.

### EQ-2 — Change an existing equipment's service type
- **Pre-conditions**: Logged in as a manager/admin, viewing an existing (non-archived) Equipment detail page.
- **Steps**: Scroll to the new "Tipo de assistência"/"Service type" card. Switch between "Técnico interno"/"Internal technician" and "Fornecedor externo"/"External vendor", entering a vendor e-mail if external, then tap "Guardar tipo de assistência"/"Save service type".
- **Expected result**: A confirmation message appears and the change persists after reloading the page. Switching back to internal clears the external routing (subsequent work orders for this asset are assigned to technicians, not routed to a vendor).

### MK-1 — Static marketing page renders and toggles language
- **Pre-conditions**: None — this is a static HTML file (`marketing/index.html`) with no backend.
- **Steps**: Open `marketing/index.html` directly in a browser. Toggle the PT/EN buttons in the top-right.
- **Expected result**: The page displays the GymOps overview, a feature grid, and three pricing tiers (Free — up to 3 pieces of equipment; Premium — unlimited equipment, no AI; Gold — unlimited equipment + AI auto-assignment, vendor routing, automation engine). All copy switches fully between Portuguese and English with no mixed-language leftovers. Premium/Gold prices are intentionally shown as "a combinar"/"TBD" pending business confirmation.

---

## v0.29 — Technician profile cleanup, hourly rate, work report email safeguards, marketing image

### PR-1 — Technicians no longer see Dashboard personalization toggles
- **Pre-conditions**: Logged in as a user with the `technician` role.
- **Steps**: Go to Profile.
- **Expected result**: The "Dashboard"/"Painel" card with per-tile visibility switches is not shown (technicians never see the admin dashboard, so the toggles are irrelevant to them). Managers/admins/gym managers still see this card as before.

### PR-2 — Technician sets an hourly rate on their profile
- **Pre-conditions**: Logged in as a `technician`.
- **Steps**: Go to Profile → Personal details → enter a value in "Hourly rate (€)" (e.g. `12.50`) → Save changes.
- **Expected result**: "Profile saved" confirmation appears. Reloading Profile still shows the saved hourly rate. Negative values are rejected server-side ("Hourly rate must not be negative").

### PR-3 — Hourly rate is not shown for non-technician roles
- **Steps**: Log in as a manager/admin and open Profile.
- **Expected result**: No "Hourly rate" field is shown (it is technician-specific).

### PR-4 — Hourly rate pre-fills the labor entry on a work order
- **Pre-conditions**: Technician has saved an hourly rate (PR-2). Open a Work Order they are assigned to.
- **Steps**: Scroll to the "Costs & Work Report" panel → "Labor" section.
- **Expected result**: The "Hourly rate (€)" field is already pre-filled with the technician's saved rate. The technician only needs to enter Hours and/or Minutes before clicking "Add labor". The field can still be overridden for that entry only.

### PR-5 — Completing a work order auto-sends the work report if not already sent
- **Pre-conditions**: Technician is working an assigned, in-progress work order with resolution notes and all required checklist items answered. A recipient e-mail has been entered in the cost panel, but "Send Work Report" has NOT been clicked.
- **Steps**: Click the "Complete work order" button.
- **Expected result**: The work order transitions to Completed, and a work report e-mail is sent automatically to the entered recipient (same as clicking "Send Work Report" would have done). If no recipient e-mail was entered, completion proceeds without sending (nothing to send to).

### PR-6 — Completing a work order does not duplicate the e-mail if already sent
- **Pre-conditions**: Same as PR-5, but the technician already clicked "Send Work Report" successfully before completing.
- **Steps**: Click "Complete work order".
- **Expected result**: No additional e-mail is sent — the work order simply transitions to Completed.

### PR-7 — Re-sending the work report asks for confirmation
- **Pre-conditions**: "Send Work Report" was already clicked successfully once for this work order (while viewing it).
- **Steps**: Click "Send Work Report" again.
- **Expected result**: A confirmation dialog appears warning that an e-mail has already been sent with the work report, asking the technician to confirm before sending again. Cancelling leaves the report as already-sent; confirming sends another e-mail.

### MK-2 — Marketing page hero includes an illustrative image
- **Steps**: Open `marketing/index.html` in a browser.
- **Expected result**: The hero section (below the "Try it free" / "See features" buttons) shows a rounded illustration (dumbbell, gear and wrench motif in the GymOps brand colors), making the page feel more polished/appealing. The illustration renders crisply at any window width (it's an inline vector graphic, not a bitmap).

## v0.30 — Polish/bugfix pass: background hero image, hourly rate fix, branded WR template, subscription gating

### MK-3 — Marketing hero illustration sits behind the text, not below it
- **Steps**: Open `marketing/index.html` in a browser, resize the window wider/narrower.
- **Expected result**: The illustration appears as a soft, low-opacity background layer directly behind the eyebrow/heading/buttons in the hero section (not as a separate block underneath the CTAs). Text remains fully readable at all widths.

### PR-8 — Saving a profile with an hourly rate now works
- **Pre-conditions**: Logged in as a `technician`.
- **Steps**: Go to Profile → Personal details → enter a value in "Hourly rate (€)" → Save changes.
- **Expected result**: "Profile saved" confirmation appears with no error (previously failed with a generic error because the server-side column/RPC parameter did not exist yet on the remote database — now fixed).

### PR-9 — Sending a Work Report now surfaces the real error if it fails
- **Pre-conditions**: Cause a Send Work Report failure (e.g. invalid/unverified recipient address under the current e-mail sending configuration).
- **Steps**: Complete a work order (or click "Send Work Report") with that recipient address.
- **Expected result**: The error message shown is the specific reason from the server (e.g. a sending-restriction message), not the generic "Edge Function returned a non-2xx status code".

### PR-10 — Work Report PDF and e-mail use the GymOps brand template
- **Steps**: Send a Work Report (or use "Print work report") for a completed work order.
- **Expected result**: Both the PDF and the e-mail show a GymOps-branded header/band and brand-green ($0E8F69/$087A55-ish) accents on the title and total, consistent with the marketing site's and app's color palette — not plain black/grey text.

### PR-11 — Dashboard tiles are gated by the organization's subscription plan
- **Pre-conditions**: An org on a plan below "Gold" (requires a manual `plan_tier` update in the database, since there is no self-service billing yet).
- **Steps**: Log in as a manager/admin of that org and open the Dashboard and Profile → Dashboard personalization.
- **Expected result**: Tiles above the org's plan (e.g. Automation engine requires Gold; cost/compliance/downtime metrics and Reports/Gym comparison/Equipment to watch require Premium) are hidden from both the dashboard and the profile toggle list. Tiles the plan allows still work normally.

### PR-12 — Organization admins see a read-only Subscription field in their profile
- **Pre-conditions**: Logged in as `organization_admin`.
- **Steps**: Go to Profile → Personal details.
- **Expected result**: A read-only "Subscription" field shows the org's current plan (Free/Premium/Gold) with a note that they can upgrade anytime on the website. Non-admin roles do not see this field.

## v0.30.1 — Lock Work Order data after technician completion + marketing login entry point

### WO-1 — Technician cannot edit a completed/cancelled work order
- **Pre-conditions**: A work order assigned to a technician, status `completed` (or `cancelled`).
- **Steps**: Open the work order as the assigned technician.
- **Expected result**: Checklist Yes/No controls, "Add photo", and the labor/material cost forms no longer render. A notice explains the work order is locked and that an admin must reopen it to make further changes. Attempting the underlying RPCs/table writes directly (e.g. via API) is also rejected server-side with "This work order is locked...".

### WO-2 — Manager/admin can reopen a completed work order
- **Pre-conditions**: A work order with status `completed`, logged in as `organization_admin`/`maintenance_manager`/`gym_manager`.
- **Steps**: Open the work order → "Reopen work order" card → "Reopen" → confirm in the dialog.
- **Expected result**: The work order status returns to an active state (per the existing `reopen_work_order` RPC), `completed_at`/`resolution_notes` are cleared, and the technician can once again edit the checklist, costs, parts and photos. Costs/checklist history prior to the reopen are preserved.

### MK-4 — Marketing page header offers a working login entry point
- **Pre-conditions**: Run `npm run dev:web` (Expo web dev server on `http://localhost:8081`) in one terminal.
- **Steps**: Open `marketing/index.html` directly in a browser (as a plain static file). Toggle PT/EN. Click the circular user-icon button in the header (next to the language toggle, before "Ver planos"/"View plans").
- **Expected result**: The icon is labelled "Entrar"/"Log in" depending on language and links to `http://localhost:8081/sign-in` (the local Expo web dev server's sign-in screen) — not a relative `/sign-in` path, which would 404 against the static file's own location. The sign-in screen loads correctly.
- **Note**: this link must be updated to the real production app URL once a hosting domain is decided for both the marketing page and the app.

### MK-5 — Sign-in screen can navigate back to the marketing site
- **Steps**: From `marketing/index.html`, click the login icon (per MK-4) to reach the sign-in screen. On the sign-in screen, click "← Voltar ao site"/"← Back to gymops.app" below the account-creation link.
- **Expected result**: The browser navigates back to `marketing/index.html` (browser-history back). If the sign-in screen was opened with no prior history (e.g. a fresh tab), it instead falls back to the app's own home route.

## v0.31 — Platform-owner backoffice + free GitHub Pages hosting

Feature summary: the app owner (not a member of any organization) can now see every organization/subscription in one place to give support, and the app is published for free on GitHub Pages so gyms can be invited to try it without any hosting cost.

### OWN-1 — Owner flag must be set manually; regular users never see the Owner area
- **Pre-conditions**: A regular user (any role) signed in, `profiles.is_platform_owner` is `false` (the default).
- **Steps**: Go to Profile.
- **Expected result**: No "Owner area" card appears anywhere on the Profile screen. Navigating directly to `/(app)/owner` still loads the screen shell (routing is not blocked client-side) but `list_organizations_for_owner`/`set_organization_plan_tier` both fail server-side with "Not authorized" since `am_i_platform_owner()` returns `false` for this user, so no data/ actions actually succeed.

### OWN-2 — Granting the owner flag (manual, SQL-only)
- **Steps**: As a Supabase project admin, run `update public.profiles set is_platform_owner=true where email='<owner email>';` directly in the SQL editor (there is intentionally no UI/RPC to self-grant this).
- **Expected result**: The next time that user loads Profile, a new "Owner area" card appears with a "View organizations" button.

### OWN-3 — Owner can view every organization with usage counts
- **Pre-conditions**: Signed in as the platform owner (OWN-2). At least two organizations exist with different plan tiers.
- **Steps**: Profile → "View organizations".
- **Expected result**: Every organization in the system is listed (not just ones the owner is a member of), each showing its status badge, gym count, active member count, and work-order count, plus three plan buttons (free/premium/gold) with the current plan highlighted.

### OWN-4 — Owner can change an organization's plan tier
- **Steps**: On the Owner area list, tap a different plan button (e.g. "gold") on an organization currently on "free".
- **Expected result**: The button updates to show "gold" highlighted after a brief reload; an audit log entry (`organization.plan_tier_changed_by_owner`) is recorded for that organization. Members of that organization immediately see plan-gated features (per existing `org_plan_tier` gating) unlock the next time they load a screen that checks it.

### HOST-1 — GitHub Pages serves both the marketing site and the app
- **Pre-conditions**: The `Deploy to GitHub Pages` workflow has run successfully on `main` and GitHub Pages is enabled for the repo (Settings → Pages → Source: "GitHub Actions" — a one-time manual step).
- **Steps**: Open `https://ricardojcabral.github.io/gymops/` in a browser.
- **Expected result**: The marketing page loads at the root. Clicking the login icon navigates to `https://ricardojcabral.github.io/gymops/app/sign-in` (no `localhost` link, since the page is no longer opened via `file://`) and the live Expo web app loads there, backed by the real Supabase project via the workflow's secrets.

### HOST-2 — Deep links into the hosted app work after a refresh
- **Steps**: While signed in on the hosted app (HOST-1), navigate to any inner route (e.g. Work Orders), then hard-refresh the browser (F5) on that URL.
- **Expected result**: The page reloads correctly instead of showing a GitHub Pages 404 — the workflow publishes a `404.html` copy of `index.html` under the app's subpath specifically so GitHub Pages' static-hosting fallback hands the request back to the SPA router.

## v0.32 — Owner support access (enter client environment) + owner-created clients

Feature summary: the platform owner can now create a brand-new client organization directly from the Owner area, and "enter" any existing organization's environment to manually fix data for support requests - using the exact same app screens a real organization admin would, then exit cleanly without leaving behind standing access.

### SUP-1 — Owner creates a new client organization
- **Pre-conditions**: Signed in as the platform owner (see OWN-2). On the Owner area screen.
- **Steps**: Tap "+ Create new client" → enter an organization/chain name and a first gym name → Create.
- **Expected result**: A new organization card appears in the list with 1 gym, 0 members, 0 work orders, default plan tier, and status "active". The owner is NOT added as a member of it (member count stays 0).

### SUP-2 — Owner enters a client's environment
- **Steps**: On any organization card (including one just created in SUP-1), tap "Enter environment".
- **Expected result**: Navigates to the app Dashboard, now acting as that organization's admin - the header, data, and every screen (Equipment, Work Orders, Users, etc.) reflect that client's data, not the owner's own. The Profile screen shows a new amber "Support mode active" banner naming the organization, and the profile avatar (top right, every screen) turns amber instead of the usual brand color.

### SUP-3 — Owner invites the client's real administrator while inside their environment
- **Pre-conditions**: Owner is inside a client's environment (SUP-2), ideally a freshly-created one (SUP-1).
- **Steps**: Go to Users → Invite a user → enter the client's real admin email/name → select role "Organization Admin" → send invite.
- **Expected result**: The invite succeeds (this role is normally blocked for everyone except the platform owner - `complete_organization_invitation` rejects `organization_admin` invitations unless the caller is the owner). The client receives the invite email and can accept it via the existing Accept Invite flow to become their organization's real Organization Admin.

### SUP-4 — Owner exits the support session cleanly
- **Steps**: From the Profile screen's "Support mode active" banner (SUP-2), tap "Exit support mode".
- **Expected result**: Navigates back to the Owner area. The avatar returns to its normal color. On the Owner area list, that organization's member count no longer includes the owner (the temporary membership granted on entry is deleted, not just hidden) - unless the owner had a genuine pre-existing membership there, which is left untouched.

### SUP-5 — Re-entering an organization the owner already has a real membership in does not duplicate or re-tag it
- **Pre-conditions**: The owner is also a genuine member (e.g. organization_admin) of one of their own organizations, outside of any support flow.
- **Steps**: From the Owner area, tap "Enter environment" on that same organization.
- **Expected result**: No new membership is created (their existing one is reused); exiting afterward does NOT delete that real membership, since it was never owner-granted.

## v0.33 — New clients default to the Free plan (no contract yet)

Feature summary: self-registered clients (sign-up → onboarding) and owner-created clients (SUP-1) no longer start on the most expensive "gold" plan by default. Every new organization now starts on "free" until the platform owner reviews the request and manually confirms/upgrades the plan once a real contract is agreed.

### PLAN-1 — Self-registered client starts on the Free plan
- **Pre-conditions**: A brand-new email with no existing account.
- **Steps**: Sign up → confirm the account if required → complete onboarding (organization name + first gym name).
- **Expected result**: The onboarding screen shows a note that the workspace starts on the Free plan. After onboarding completes, the Owner area (as the platform owner) shows this new organization with plan "free".

### PLAN-2 — Owner-created client also starts on the Free plan
- **Steps**: Repeat SUP-1 (owner creates a new client from the Owner area).
- **Expected result**: The new organization card shows plan "free", not "gold".

### PLAN-3 — Existing organizations are unaffected
- **Pre-conditions**: At least one organization created before this change, currently on "gold" or "premium".
- **Steps**: Open the Owner area and check that organization's plan badge.
- **Expected result**: Its plan tier is unchanged (the migration only changes the default for newly-created rows, it does not update any existing organizations.plan_tier values).

### PLAN-4 — Owner upgrades a client once the contract is confirmed
- **Pre-conditions**: A client currently on "free" (PLAN-1 or PLAN-2).
- **Steps**: In the Owner area, tap "premium" or "gold" on that organization's plan buttons (existing v0.31 mechanism).
- **Expected result**: Plan tier updates immediately and an audit log entry (`organization.plan_tier_changed_by_owner`) is recorded, same as OWN-4.

## v0.34 — Owner can move a misdirected user and delete the mistaken organization

Feature summary: fixes the common support case where a user signs up thinking they will join their employer's existing gym/chain, but self-registration always creates a brand-new organization instead. The owner can now view any organization's members, move one to the correct organization (with a role and, for non-admin roles, specific gym access), and delete the now-empty mistaken organization - guarded so deletion only succeeds when no real data would be lost.

### MOVE-1 — Owner views an organization's members
- **Pre-conditions**: Signed in as the platform owner. At least one organization has at least one member.
- **Steps**: Owner area → tap "View members" on an organization card.
- **Expected result**: The member list expands showing each member's name, email, and role. Tapping "View members" again collapses it.

### MOVE-2 — Owner moves a misdirected user into the correct organization
- **Pre-conditions**: A user mistakenly self-registered, creating org "Wrong Gym Ltd" with themselves as `organization_admin`. The correct destination organization "Real Gym Chain" already exists with at least one gym.
- **Steps**: Owner area → "View members" on "Wrong Gym Ltd" → tap "Move" on that user → pick "Real Gym Chain" as the destination → pick role "technician" → pick the specific gym(s) they should access → Confirm.
- **Expected result**: The user disappears from "Wrong Gym Ltd"'s member list and "Real Gym Chain"'s member count increases by one. The user's next sign-in resolves them into "Real Gym Chain" with the `technician` role, restricted to the chosen gym(s). An audit log entry (`user.moved_to_organization_by_owner`) is recorded against the destination organization.

### MOVE-3 — Moving a user to an admin/manager role skips gym selection
- **Steps**: Repeat MOVE-2 but pick role "organization_admin" or "maintenance_manager" as the destination role.
- **Expected result**: No gym picker is shown (these roles already see every gym in their organization), and the move still succeeds.

### MOVE-4 — Owner deletes the now-empty mistaken organization
- **Pre-conditions**: "Wrong Gym Ltd" (MOVE-2) has zero members left (the user was moved out) and never had any equipment, work orders, or requests created in it.
- **Steps**: Owner area → tap "Delete organization" on "Wrong Gym Ltd" → an inline danger panel expands on the card → type the organization's exact name ("Wrong Gym Ltd") into the confirmation field → tap "Delete permanently".
- **Expected result**: The organization disappears from the main Owner area list. It is not physically removed - it now appears under "Deleted organizations" at the bottom of the page (see v0.37 below) and can be fully restored. An audit trail row (`organization.soft_deleted_by_owner`) is recorded.

### MOVE-5 — Deletion is blocked while the organization still has members
- **Pre-conditions**: An organization with at least one active member.
- **Steps**: Owner area → tap "Delete organization" on it → confirm.
- **Expected result**: The deletion fails with a clear error ("Organization still has active members. Move them to another organization first."); the organization is not touched. Move every member out first (MOVE-2), then retry.

### MOVE-6 — Deletion is blocked while the organization still has real data
- **Pre-conditions**: An organization with zero members but at least one piece of real data (e.g. an equipment/asset record, a work order, or a maintenance request) still attached to it.
- **Steps**: Owner area → tap "Delete organization" on it → confirm.
- **Expected result**: The deletion fails with a clear error naming the table that still has data; the organization, and all its data, remain untouched. This protects against accidentally destroying a real client's history.

## v0.36 — The platform owner's support session never appears as a regular user

Feature summary: when the owner creates a new client organization and then "enters" it (e.g. to set up its first gym or verify it), they receive a temporary, tagged support-access membership. This membership must stay invisible wherever real team members are listed - it is not a real user.

### HIDE-1 — A freshly created organization has an empty user list
- **Pre-conditions**: Owner area → create a new client organization (new org + first gym).
- **Steps**: Owner area → "Enter environment" on the new organization → go to "Team & access" (Users).
- **Expected result**: The Users list is empty. The owner's own account does not appear, even though they are technically "inside" this organization right now.

### HIDE-2 — Inviting or moving a real user makes them show up normally
- **Steps**: From inside the new organization (HIDE-1), invite a real user, or use the Owner area to move an existing user into this organization.
- **Expected result**: The invited/moved user appears in the Users list and in the Owner area's "View members" list for this organization. The owner's own support-session row still does not appear.

### HIDE-3 — Owner area's member list and move screen never show the owner's own support session
- **Pre-conditions**: Owner is currently "inside" a client organization (support session active).
- **Steps**: Owner area → "View members" on that organization.
- **Expected result**: Only real users (if any) are listed; the owner's own account is never shown as a movable/listable member.

### HIDE-4 — Deleting an organization the owner is currently inside works without manual cleanup
- **Pre-conditions**: A mistakenly-created organization with zero real members, but the owner currently has an active support session inside it (so a `granted_by_owner` membership technically exists).
- **Steps**: Owner area → "Delete organization" → type the organization's exact name to confirm → "Delete permanently".
- **Expected result**: Deletion succeeds (the support-session membership no longer blocks the "still has active members" guard and is cleaned up automatically as part of deletion).

## v0.37 — Safer, reversible organization deletion + clearer checklist item toggle + checklist form spacing

Feature summary: the "Delete organization" button previously did nothing on the deployed web build, because it relied on `Alert.alert`, which `react-native-web` implements as a no-op. It is now an inline, in-page confirmation that requires typing the organization's exact name, and deletion itself is now a reversible **soft delete** - nothing is ever physically removed, so a new "Deleted organizations" section lets the owner review and fully restore any soft-deleted organization. Also: the checklist item required/optional control is now a clearly interactive pill-style switch instead of plain colored text, and the checklist creation form has proper spacing between its fields and the "Create checklist" button.

### DELORG-1 — Delete button now visibly reacts and demands explicit confirmation
- **Pre-conditions**: Signed in as the platform owner, viewing the Owner area on the deployed web build (not just the dev/native build).
- **Steps**: Tap "Delete organization" on any organization card.
- **Expected result**: Previously nothing happened. Now a red/danger confirmation panel expands inline on that organization's card, showing its current gym/member/work-order counts and a text field asking the owner to type the organization's exact name.

### DELORG-2 — Typing the wrong name keeps the delete button disabled
- **Steps**: In the panel from DELORG-1, type anything other than the organization's exact name (e.g. a typo, partial name, or leave it blank).
- **Expected result**: The "Delete permanently" button stays disabled no matter what is typed, unless the text matches exactly (case-sensitive, no extra spaces).

### DELORG-3 — Typing the exact name and confirming soft-deletes the organization
- **Pre-conditions**: Any organization (members/data no longer block deletion as of v0.39 - see DEACT-1).
- **Steps**: Type the organization's exact name → tap "Delete permanently".
- **Expected result**: The organization disappears from the main Owner area list. The RPC also re-validates the typed name server-side even if the UI were somehow bypassed.

### DELORG-4 — Deleted organization appears in "Deleted organizations" with full details
- **Pre-conditions**: Continue from DELORG-3.
- **Steps**: Scroll to the bottom of the Owner area → tap "View" next to "Deleted organizations".
- **Expected result**: The just-deleted organization is listed, showing its name, the deletion date/time, the owner's own email as the one who deleted it, and its (zero) gym count.

### DELORG-5 — Restoring a deleted organization brings it back completely
- **Pre-conditions**: Continue from DELORG-4.
- **Steps**: Tap "Restore" on the deleted organization.
- **Expected result**: The organization disappears from "Deleted organizations" and reappears in the main Owner area list, with its original gyms/areas intact (nothing was ever actually removed). It can be entered, have members added, etc. exactly as before deletion.

### DELORG-6 — Deleting an organization with real members/data now succeeds (superseded by v0.39 - see DEACT-1)
- **Pre-conditions**: An organization with at least one active member, or at least one real data row (equipment, work order, request, etc.).
- **Steps**: Type the organization's exact name → tap "Delete permanently".
- **Expected result**: Deletion succeeds immediately - no "still has active members"/"still has data" error. The organization moves to "Deleted organizations" and its members are deactivated (see DEACT-1).

### CHECK-1 — Checklist item required/optional control looks and feels like a switch
- **Pre-conditions**: Signed in as an org admin/maintenance manager with at least one inspection checklist template open for editing.
- **Steps**: Open a checklist template → look at the required/optional control next to each item.
- **Expected result**: Instead of plain colored text, each item shows a rounded pill with a small circular indicator (filled with a checkmark when "Required", empty when "Optional") and a distinct background/border color for each state. Tapping it toggles the state and the visual immediately reflects the new state.

### CHECK-2 — Spacing between the create-checklist form fields and the button
- **Steps**: Open the Checklists screen → look at the "New checklist" card (name field, description field, "Create checklist" button).
- **Expected result**: There is clear visible vertical spacing between the two text fields and between the description field and the "Create checklist" button - they are no longer visually cramped together.

## v0.38 — QR scan 404 fix, clickable part transaction references, consistent form spacing, and two more broken (Alert.alert) buttons fixed

Feature summary: scanning a printed equipment QR code with a phone opened a 404 page, because the generated link used only the site's domain and dropped the app's GitHub Pages subpath. A part's transaction history listed the Work Order each part was used on but gave no way to open it. Several other forms (Parts, SLA, Notification rules) had the same "Save button touching the control above it" spacing issue already fixed for Checklists in v0.37. Finally, "Reopen work order" and "Resend e-mail" (work report) also silently did nothing, for the same `Alert.alert`-is-a-no-op-on-web reason fixed for "Delete organization" in v0.37.

### QR-1 — Scanning a printed/displayed equipment QR code opens the report page, not a 404
- **Pre-conditions**: An equipment item with a permanent QR code (Equipment → asset detail, or Print all QR codes), viewed on the deployed web build (not local dev).
- **Steps**: With a phone's camera or QR scanner app, scan the QR code shown on the asset detail screen (or on a printed label from "Print all QR codes").
- **Expected result**: The phone opens the public "Report a problem" page for that exact asset - no 404.

### QR-2 — Printed/displayed QR URL includes the app's hosting subpath
- **Steps**: Open an asset's detail screen → look at the text shown under its QR code (the raw URL).
- **Expected result**: The URL includes the app's subpath (e.g. `.../gymops/app/report/<token>`), not just the bare domain followed directly by `/report/...`.

### PARTS-WO-1 — Part transaction history links to the Work Order it was used on
- **Pre-conditions**: A part that has been consumed on at least one Work Order (Work order → cost panel → use part from stock).
- **Steps**: Go to Parts → open that part → scroll to "Transaction history" → tap the Work Order reference (e.g. "WO-123") shown next to a "usage" transaction.
- **Expected result**: The app navigates directly to that Work Order's detail screen.

### SPACING-1 — Save/Create buttons have breathing room everywhere, not just Checklists
- **Steps**: Open each of: Parts → edit an existing part (status toggle above "Save"); Parts → "New part"; SLA targets (any priority card); Notification rules (create/edit a rule, with "Rule active" toggled).
- **Expected result**: In every case there is clear visible vertical spacing between the last field/toggle and the Save/Create button - none of them are visually touching.

### REOPEN-1 — "Reopen work order" button now visibly reacts and works
- **Pre-conditions**: Signed in as a manager/admin. A completed Work Order (locked for edits), viewed on the deployed web build.
- **Steps**: Open the completed Work Order → tap "Reopen".
- **Expected result**: Previously nothing happened. Now an inline confirmation appears in the same card ("Are you sure? The technician will be able to edit this work order again.") with "Reopen" and "Cancel" buttons. Tapping "Reopen" reopens the work order (it becomes editable again); tapping "Cancel" dismisses the prompt without changing anything.

### RESEND-1 — "Resend e-mail" (work report) button now visibly reacts and works
- **Pre-conditions**: A Work Order whose work report e-mail has already been sent once (Costs & Work Report → "Send Work Report" used previously), viewed on the deployed web build.
- **Steps**: Enter a recipient e-mail again and tap "Send Work Report" a second time.
- **Expected result**: Previously nothing happened. Now an inline confirmation appears ("A work report e-mail has already been sent for this work order. Send again?") with "Send again" and "Cancel" buttons. Tapping "Send again" re-sends the e-mail and shows "Work Report sent"; tapping "Cancel" dismisses the prompt without sending anything.

## v0.39 — Deleting a real client organization actually works, and deactivates its members' access

Feature summary: v0.37's "Delete organization" refused to run unless the organization had zero active members and zero data anywhere - which no real client organization ever has, so the owner's reports that "Delete organization still does nothing" were correct: it was permanently blocked by design. Deletion no longer requires emptying the organization first. Instead, it immediately deactivates every member's access (they can no longer sign in or use the app, and are shown a dedicated message asking them to contact support) while keeping everything fully intact and reversible via "Deleted organizations" → "Restore", exactly like before.

### DEACT-1 — Deleting an organization with active members/data succeeds immediately
- **Pre-conditions**: Signed in as the platform owner. A real client organization with at least one active member and some data (equipment, work orders, etc.).
- **Steps**: Owner area → "Delete organization" on that organization → type its exact name → "Delete permanently".
- **Expected result**: No "still has active members"/"still has data" error. The organization disappears from the main list and appears under "Deleted organizations", with all its gyms/members/data counts unchanged (nothing is removed).

### DEACT-2 — A deactivated organization's member cannot sign in, and sees the dedicated message
- **Pre-conditions**: Continue from DEACT-1 (or any already-deleted organization with a real member account). Sign out if currently signed in as that member.
- **Steps**: On the Sign in screen, enter that member's email/password → "Sign in".
- **Expected result**: Sign-in is immediately reversed (the member is not taken into the app). A message reading "Your subscription has been deactivated. Please contact our support team." (or the Portuguese equivalent, depending on language) is shown on the sign-in screen instead.

### DEACT-3 — An already-open session is cut off after an organization is deactivated
- **Pre-conditions**: A member of some organization is already signed in and using the app in one browser tab. In another session, the platform owner deletes that member's organization.
- **Steps**: In the member's tab, reload the page (or navigate to a new screen that re-resolves their session).
- **Expected result**: The member is signed out and lands on the sign-in screen showing the same subscription-deactivated message; they can no longer view or modify any data from that organization.

### DEACT-4 — Restoring the organization immediately re-enables its members' access
- **Pre-conditions**: Continue from DEACT-1/DEACT-2. The organization is still listed under "Deleted organizations".
- **Steps**: Owner area → "Deleted organizations" → "Restore" on that organization → have the affected member try signing in again.
- **Expected result**: The member signs in normally and lands on their dashboard exactly as before deletion - no data was lost, no re-invitation is needed.

## v0.40 — Icons on the main dashboard for more intuitive navigation

Feature summary: the main dashboard's KPI cards (equipment, requests, work orders, etc.) and the "Quick access" menu below them were plain text/numbers with no visual cues. Every tile now shows a small, consistent line icon (wrench for equipment, calendar for preventive maintenance, bell for notifications, etc.) to make the different sections easier to recognize and navigate at a glance.

### ICON-1 — KPI metric cards show a tone-colored icon above the value
- **Pre-conditions**: Signed in as an organization admin/manager, viewing the main Dashboard.
- **Steps**: Look at each KPI card at the top of the dashboard (Active equipment, Open requests, Active work orders, etc.).
- **Expected result**: Each card shows a small icon in a rounded colored badge above the number - green for normal cards, orange/red for cards currently in a "warning" state (e.g. out-of-service equipment, overdue work orders), matching that card's existing color.

### ICON-2 — Quick access menu links show an icon next to their title
- **Steps**: Scroll to the "Quick access" section below the KPI cards and rankings.
- **Expected result**: Every link card (Equipment, Preventive, Requests, Work orders, Parts & Inventory, Technician schedule, Team, Checklists, My notifications, Notification rules, SLA targets, Costs & reports, and - depending on role/plan - Gym comparison, Equipment to watch, Automation engine) shows a distinct icon in a small rounded box to the left of its title, making the different destinations easier to tell apart at a glance.

### ICON-3 — Icons do not interfere with reordering or tapping
- **Pre-conditions**: Continue from ICON-1/ICON-2.
- **Steps**: Tap "Customize" → use the ▲/▼ buttons to reorder a metric and a quick-access link → tap "Done" → tap a quick-access link to navigate.
- **Expected result**: Reordering still works exactly as before (icons move together with their card/link). Tapping a card/link (outside customize mode) still navigates to the right screen.

### ICON-4 — Technician's own dashboard is unaffected
- **Pre-conditions**: Signed in as a technician (sees a different, simpler dashboard).
- **Steps**: Open the technician dashboard.
- **Expected result**: Looks exactly as before - no icons were added there, since this change only touches the admin/manager dashboard's KPI and quick-access tiles.

## v0.41 — Public report priority translation, device-language detection, icon layout fix, checklist answer bug, and work report fixes

Feature summary: five small but impactful bug fixes reported by the Product Owner in a single pass: (1) the public QR "Report a problem" page showed the English word "Priority" even in Portuguese; (2) anonymous visitors without an account always saw the page in Portuguese regardless of their device's language; (3) the v0.40 icon layout made quick-access link titles overflow outside their card; (4) tapping Yes/No on a technician checklist item never visibly highlighted the selected answer (even though it did save); (5) the Costs & Work Report total could show a larger number than what was actually saved/sent (e.g. "55" instead of the real "35"), and the Work Report did not include photos.

### I18N-1 — "Priority" is translated on the public report page
- **Pre-conditions**: A gym's public equipment QR code sticker, device set to Portuguese.
- **Steps**: Scan the QR code (or open its link) → view the "Report a problem" form.
- **Expected result**: The priority field label reads "Prioridade", not "Priority". With the device in any other language, it reads "Priority" in English.

### I18N-2 — Anonymous QR report visitors see the page in their device's language
- **Pre-conditions**: A gym's public equipment QR code sticker. No GymOps account/session on the device.
- **Steps**: With the device/browser language set to Portuguese, scan the QR code. Repeat with the device/browser language set to English (or any non-Portuguese language).
- **Expected result**: The report page renders fully in Portuguese when the device is Portuguese, and in English for any other device language — instead of always defaulting to Portuguese regardless of the visitor's device.

### ICON-5 — Quick-access link titles no longer overflow their card
- **Pre-conditions**: Signed in as an organization admin/manager, viewing the main Dashboard (continuation of v0.40's icon work).
- **Steps**: Look at the "Quick access" link cards, especially ones with longer titles (e.g. "Maintenance checklists", "Notification rules").
- **Expected result**: The title and "Open →" text stay fully inside their card, wrapping normally next to the icon - they no longer render outside/below the card's visible box.

### CHK-9 — Checklist Yes/No buttons now visibly highlight the selected answer
- **Pre-conditions**: Signed in as the assigned technician on an open (not completed/cancelled) Work Order with at least one checklist item.
- **Steps**: Tap "Yes" on a checklist item, then tap "No" on another (or the same) item.
- **Expected result**: Tapping "Yes" immediately turns that button's background green (selected); tapping "No" immediately turns that button's background red (selected) and un-highlights "Yes". Reloading the Work Order shows the same highlighted state as last answered (this previously saved correctly but never visually reflected the selection).

### WR-1 — Costs & Work Report total matches what was actually saved/sent
- **Pre-conditions**: A Work Order with one saved labor entry (e.g. 1h at €35/h = €35).
- **Steps**: Without clicking "Add labor"/"Add material"/"Use part from stock" again, browse/select a part chip or type into the Hours/Minutes/Quantity/Unit cost fields, then look at the "Total" shown in the Costs & Work Report card.
- **Expected result**: The displayed Total still shows €35.00 (matching the generated/sent Work Report), not a higher number that includes whatever is currently typed but not yet saved into the draft fields.

### WR-2 — Work Report (print and e-mail) includes photos
- **Pre-conditions**: A Work Order with at least one photo attached (Work Order detail → Photos → "Add photo").
- **Steps**: Click "Generate Work Report PDF" (web). Separately, enter a recipient e-mail and click "Send Work Report".
- **Expected result**: Both the printed/PDF report opened in the browser and the e-mailed PDF attachment include a "Photos" section showing the attached photo(s) (compressed), in addition to the existing checklist/costs/total information.

## v0.42 — Preventive maintenance: work order list refresh, duplicate-generation prevention, and real automatic generation/assignment

Feature summary: three bugs/gaps reported for the Preventive Maintenance screen: (1) pressing "Generate work order now" generated the work order but the plan's list kept showing "No work orders generated yet"; (2) pressing it again while one was still open returned a raw untranslated English Postgres error; (3) active PM plans never generated anything automatically at all, because the scheduled Edge Function that does this was never actually invoked on a schedule anywhere — and even if it had been, the underlying function never attached a checklist or assigned a technician/vendor to the work orders it created.

### PM-1 — Generating a work order now immediately shows it in the plan's list
- **Pre-conditions**: Signed in as organization admin/manager, viewing Preventive Maintenance, a plan with no currently-open work order.
- **Steps**: Press "Generate work order now" on that plan. Wait for it to navigate to the new Work Order, then go back to Preventive Maintenance and press "View work orders" on that same plan.
- **Expected result**: The newly generated work order appears in the list immediately — it no longer shows "Ainda sem ordens de trabalho geradas." ("No work orders generated yet") after a successful generation.

### PM-2 — Duplicate generation is prevented proactively, with a translated message
- **Pre-conditions**: A plan that already has an open (not completed/cancelled) work order (e.g. right after PM-1).
- **Steps**: Look at the same plan's card on the Preventive Maintenance screen, in both Portuguese and English device language.
- **Expected result**: The "Generate work order now" / "Gerar ordem de trabalho agora" button is disabled, and a hint "Já existe uma ordem de trabalho aberta para este plano." (or "An open work order already exists for this plan." in English) is shown next to it — instead of only failing after pressing the button again. If somehow pressed anyway and the server rejects it, the error shown is the translated sentence, not the raw English Postgres message.

### PM-3 — Active daily/weekly/etc. plans generate their work orders automatically, with a checklist and an assignment
- **Pre-conditions**: An active preventive maintenance plan whose `next_due_at` has reached its generation window (e.g. a daily plan that is due today), with a checklist template attached to the plan and/or the asset.
- **Steps**: Wait for the daily scheduled run (02:00 UTC, GitHub Actions → "Scheduled maintenance automation" workflow), or manually trigger it from the GitHub repo's Actions tab ("Run workflow" on that workflow). Afterwards, open the plan on the Preventive Maintenance screen and view its generated work order.
- **Expected result**: A new work order appears for the plan (without anyone pressing "Generate work order now"), it contains the plan's/asset's checklist items (not an empty checklist), and it has already been assigned — either to an available technician (status becomes "Assigned") or, for externally-serviced equipment, to the configured vendor (a vendor request is created). The plan's "next due" date also advances to the next occurrence.

**Operational note**: this relies on two GitHub Actions repository secrets — `EXPO_PUBLIC_SUPABASE_URL` (already configured) and `CRON_SECRET` (must match the Supabase project's `CRON_SECRET` Edge Function secret). If the scheduled workflow run shows an "Unauthorized" error, confirm the `CRON_SECRET` repository secret is set to the same value as `npx supabase secrets list` shows configured on the project.

## v0.42b — Team member details: work history and most-experienced category

Feature summary: opening a team member from Team & access now shows their recent work history and the equipment categories they have the most completed, assigned experience in — not just an edit form. The team list itself also shows a compact "Most experienced" badge next to each member who has at least one completed assignment, so a manager can tell at a glance who to route a given job to.

### TM-1 — Team list shows a top-category badge
- **Pre-conditions**: Signed in as organization admin/manager. At least one technician has completed work orders they were assigned to, against assets with a `category` set.
- **Steps**: Go to Team & access.
- **Expected result**: Members who have completed assignments show a badge such as "Most experienced: HVAC (4)" / "Mais experiente: HVAC (4)" next to their role badge. Members with no completed history show no such badge.

### TM-2 — Member details show most-experienced categories and work history
- **Pre-conditions**: Same as TM-1.
- **Steps**: Press "Edit user" on a technician with completed work order history.
- **Expected result**: A new card above the edit form shows "Most experienced category" / "Categoria com maior experiência" as badges ordered by completed count, and "Work history" / "Histórico de trabalhos" listing up to the member's 30 most recent assigned work orders (number, title, asset, category, status, date).

### TM-3 — Empty states for members without history
- **Pre-conditions**: A technician/manager with no work order assignments yet (e.g. a newly invited member).
- **Steps**: Open that member's edit screen.
- **Expected result**: "No completed work orders yet." / "Sem ordens de trabalho concluídas ainda." and "No work orders assigned yet." / "Sem ordens de trabalho atribuídas ainda." are shown instead of empty lists, and no top-category badge appears for this member in the team list.









