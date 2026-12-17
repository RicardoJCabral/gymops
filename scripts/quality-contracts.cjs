const fs=require('node:fs');const path=require('node:path');
let failures=0,passes=0;const read=p=>{if(!fs.existsSync(p)){fail(`Missing file: ${p}`);return ''}return fs.readFileSync(p,'utf8')};const ok=(name,cond,detail='')=>{if(cond){passes++;console.log(`PASS ${name}`)}else fail(`${name}${detail?`: ${detail}`:''}`)};const fail=m=>{failures++;console.error(`FAIL ${m}`)};
const root=process.cwd();const src=p=>read(path.join(root,p));
const layout=src('app/_layout.tsx');ok('Root layout wraps navigation in LanguageProvider',/LanguageProvider/.test(layout)&&layout.indexOf('<LanguageProvider>')<layout.indexOf('<Stack'));
const report=src('app/report/[token].tsx');ok('Public QR report route exists',report.length>0);ok('Public QR report uses language safely through root provider',/useLanguage/.test(report)&&/LanguageProvider/.test(layout));
const requests=src('app/(app)/requests/index.tsx');ok('Requests renders Open section',/Abertos|Open/.test(requests));ok('Requests renders Closed section',/Fechados|Closed/.test(requests));ok('Open and Closed headings are outside non-empty-only condition',/section\([^)]*open/.test(requests)&&/section\([^)]*(closed|done)/.test(requests));
const wo=src('app/(app)/work-orders/[id].tsx');ok('Only assigned technician (and only while unlocked) can edit WO costs',/canEdit=\{assignedTech&&!locked\}/.test(wo)&&!/canEdit=\{assignedTech\|\|manager\}/.test(wo));ok('Inspection Yes/No controls are adjacent',/answers[^]*flexDirection:'row'/.test(wo));ok('Yes answer has selected style',/result_value===true[^]*s\.yes/.test(wo));ok('No answer has selected style',/result_value===false[^]*s\.no/.test(wo));
const nr=src('app/(app)/notifications/index.tsx');ok('Notification editor captures message text',/Notification text|notification_text|setText/.test(nr));ok('Notification editor captures trigger',/Trigger|trigger_type|setTrigger/.test(nr));ok('Notification editor captures recipient role',/Recipient type|recipient_role|setRole/.test(nr));ok('Notification rules support edit',/Edit|editing/.test(nr));ok('Notification rules support delete',/Delete|deleteRule/.test(nr));
const workOrders=src('app/(app)/work-orders/index.tsx');ok('Work orders renders Open section',/Abertas|Open/.test(workOrders));ok('Work orders renders Completed section',/Concluídas|Completed/.test(workOrders));ok('Work orders Open/Completed headings are outside non-empty-only condition',/section\([^)]*open/.test(workOrders)&&/section\([^)]*closed/.test(workOrders));
const requestsDetail=src('app/(app)/requests/[id].tsx');ok('Converted request detail links directly to its work order',/relatedWorkOrder/.test(requestsDetail)&&/work-orders\/\$\{wo\.id\}/.test(requestsDetail));
ok('Requests list surfaces a direct work order link',/work_orders\[0\]\.id/.test(requests)||/x\.work_orders/.test(requests));
const reports=src('app/(app)/reports/index.tsx');ok('Reports renders Open section',/Abertos|Open/.test(reports));ok('Reports renders Closed section',/Fechados|Closed/.test(reports));ok('Reports includes filter/sort controls',/ListControls/.test(reports));ok('Reports sorts by date by default',/sort:'created_at'/.test(reports)&&/direction:'desc' as SortDirection/.test(reports));
const inbox=src('app/(app)/notifications/inbox.tsx');ok('Personal notifications inbox exists',inbox.length>0);ok('Notifications inbox lists and marks notifications read',/listNotifications/.test(inbox)&&/markNotificationRead/.test(inbox));
const techHome=src('app/(app)/technician/index.tsx');ok('Technician home surfaces notifications',/listNotifications/.test(techHome)&&/notifications\/inbox/.test(techHome));
const assignRpc=src('supabase/migrations/20261123201500_v0168_reports_date_and_assignment_notifications.sql');ok('Assignment RPC inserts a notification for the technician',/insert into public\.notifications/.test(assignRpc));ok('Cost report RPC exposes created_at for date sorting',/returns table\([^)]*created_at timestamptz/.test(assignRpc));

const brand=src('src/components/brand.tsx');ok('GymOps brand navigates home',/router\.(replace|push)\('\/\(app\)\/dashboard'/.test(brand));
const avatar=src('src/components/profile-avatar.tsx');ok('Profile avatar exposes unread indicator',/unreadNotificationCount/.test(avatar)&&/dot/.test(avatar));
const cost=src('src/components/work-order-cost-panel.tsx');ok('WO cost panel gates edit controls',/canEdit/.test(cost));
const assetDetail=src('app/(app)/equipment/[id].tsx');const printFn=(assetDetail.match(/function print\(\)[^]*?\n  \}/)||[''])[0];ok('QR print callback captures asset to a non-null local before use (TS18047 regression)',/const current = asset;/.test(printFn)&&/if \(!current\) return;/.test(printFn)&&/current\.name/.test(printFn)&&/current\.asset_code/.test(printFn)&&!/\basset\.name\b/.test(printFn)&&!/\basset\.asset_code\b/.test(printFn));

const checklistIntegrityMigration=src('supabase/migrations/20261124120000_v0169_checklist_integrity_and_notifications.sql');
ok('Checklist snapshot table replaces live-template join for historical integrity',/create table public\.work_order_checklist_snapshots/.test(checklistIntegrityMigration));
ok('get_work_order_checklist reads from the immutable snapshot',/from public\.work_orders w join public\.work_order_checklist_snapshots s/.test(checklistIntegrityMigration));
ok('Safe checklist template deletion RPC exists',/create or replace function public\.delete_checklist_template_safe/.test(checklistIntegrityMigration));
ok('Manual preventive work order generation RPC exists',/create or replace function public\.create_work_order_from_pm/.test(checklistIntegrityMigration));
ok('Generic notification dispatch RPC exists',/create or replace function public\.fire_notification_rule/.test(checklistIntegrityMigration));
ok('Public QR submission rate limit is present',/recent_count>=30/.test(checklistIntegrityMigration));

const v015=src('src/services/v015-service.ts');ok('deleteTemplate calls the safe guarded RPC instead of a direct table delete',/delete_checklist_template_safe/.test(v015)&&!/checklist_templates'\)\.delete\(\)/.test(v015));

const preventiveIndex=src('app/(app)/preventive/index.tsx');ok('Preventive screen supports manual "generate work order now"',/generatePlanWorkOrderNow/.test(preventiveIndex));ok('Preventive screen can list work orders generated from a plan',/listWorkOrdersForPlan/.test(preventiveIndex));

const notificationsIndex=src('app/(app)/notifications/index.tsx');ok('Notification rules editor supports a specific-person recipient',/listMembers/.test(notificationsIndex)&&/specificUserId/.test(notificationsIndex)&&/recipientUserId/.test(notificationsIndex));

ok('Request detail resolves an associated work order for closed (not just converted) requests',/status==='converted_to_work_order'\|\|data\?\.status==='closed'/.test(requestsDetail));
ok('Request detail hides the misleading reopen action when a work order already exists for a closed request',/closed\?\(wo\?/.test(requestsDetail));

const scheduledNotificationsMigration=src('supabase/migrations/20261124150000_v0170_scheduled_notifications_and_pm_editing.sql');
ok('Scheduled notification firing is idempotent per (rule, entity, occurrence)',/create table public\.notification_fire_log/.test(scheduledNotificationsMigration)&&/primary key\(rule_id,entity_id,occurred_at\)/.test(scheduledNotificationsMigration));
ok('Scheduled scan RPC fires work_order_overdue rules',/create or replace function public\.scan_due_notifications/.test(scheduledNotificationsMigration)&&/trigger_type='work_order_overdue'/.test(scheduledNotificationsMigration));
ok('Scheduled scan RPC fires preventive_due rules',/trigger_type='preventive_due'/.test(scheduledNotificationsMigration));
ok('Scheduled scan RPC is service_role-only (client cannot run it)',/revoke all on function public\.scan_due_notifications\(\) from public,anon,authenticated/.test(scheduledNotificationsMigration));
ok('Preventive plan editing RPC exists',/create or replace function public\.update_pm_plan/.test(scheduledNotificationsMigration));

const runNotificationScheduler=src('supabase/functions/run-notification-scheduler/index.ts');ok('Scheduled notification Edge Function requires the cron secret and invokes scan_due_notifications',/CRON_SECRET/.test(runNotificationScheduler)&&/scan_due_notifications/.test(runNotificationScheduler));

const preventiveServiceSrc=src('src/services/preventive-service.ts');ok('Client service supports editing a preventive maintenance plan',/update_pm_plan/.test(preventiveServiceSrc)&&/export async function getPlan/.test(preventiveServiceSrc));

const preventiveIndexV17=src('app/(app)/preventive/index.tsx');ok('Preventive screen links to the plan edit screen',/Edit plan|Editar plano/.test(preventiveIndexV17)&&/preventive\/\$\{p\.id\}/.test(preventiveIndexV17));
ok('Preventive plan archive requires confirmation before executing',/Confirmar arquivamento|Confirm archive/.test(preventiveIndexV17));

const preventiveEditScreen=src('app/(app)/preventive/[id].tsx');ok('Preventive plan edit screen exists and prefills from the loaded plan',/getPlan\(id\)/.test(preventiveEditScreen)&&/updatePlan\(id,/.test(preventiveEditScreen));

const uiComponent=src('src/components/ui.tsx');ok('Header component supports an optional back-navigation link',/back\?:\{label:string;href:string\}/.test(uiComponent)&&/router\.canGoBack\(\)/.test(uiComponent));
const equipmentDetailV17=src('app/(app)/equipment/[id].tsx');ok('Equipment detail links back to the Equipment list',/back=\{\{[^}]*href: ?'\/\(app\)\/equipment'/.test(equipmentDetailV17));
const workOrderDetailV17=src('app/(app)/work-orders/[id].tsx');ok('Work order detail links back to the Work orders list',/back=\{\{label:pt\?'Ordens de trabalho':'Work orders',href:'\/\(app\)\/work-orders'\}\}/.test(workOrderDetailV17));
const requestDetailV17=src('app/(app)/requests/[id].tsx');ok('Request detail links back to the Requests list',/back=\{\{label:pt\?'Pedidos':'Requests',href:'\/\(app\)\/requests'\}\}/.test(requestDetailV17));

const checklistsIndexV17=src('app/(app)/checklists/index.tsx');ok('Checklist template deletion requires a confirmation step',/Confirmar elimina\u00e7\u00e3o|Confirm delete/.test(checklistsIndexV17)&&/setConfirm\(t\.id\)/.test(checklistsIndexV17));
const notificationsIndexV17=src('app/(app)/notifications/index.tsx');ok('Notification rule deletion requires a confirmation step',/Confirm delete/.test(notificationsIndexV17)&&/setConfirmDelete\(r\.id\)/.test(notificationsIndexV17));
const costPanelV17=src('src/components/work-order-cost-panel.tsx');ok('Cost entry deletion requires a confirmation step',/confirmDelete===x\.id/.test(costPanelV17));
const woDetailV17=src('app/(app)/work-orders/[id].tsx');ok('Technician unassignment requires a confirmation step',/confirmUnassign===t\.user_id/.test(woDetailV17));

const uiComponentV17b=src('src/components/ui.tsx');ok('UI library exposes a reusable loading-state indicator',/export function LoadingState/.test(uiComponentV17b)&&/ActivityIndicator/.test(uiComponentV17b));
ok('Equipment list gates sections behind a loading indicator',/loading\?<LoadingState\/>/.test(src('app/(app)/equipment/index.tsx')));
ok('Work orders list gates sections behind a loading indicator',/loading\?<LoadingState\/>/.test(src('app/(app)/work-orders/index.tsx')));
ok('Requests list gates sections behind a loading indicator',/loading\?<LoadingState\/>/.test(src('app/(app)/requests/index.tsx')));
ok('Preventive list gates sections behind a loading indicator',/loading\?<LoadingState\/>/.test(src('app/(app)/preventive/index.tsx')));
ok('Equipment detail shows a loading indicator instead of a bare ellipsis while fetching',/<LoadingState\/>/.test(equipmentDetailV17)&&!/\{error \|\| '\.\.\.'\}/.test(equipmentDetailV17));
ok('Work order detail shows a loading indicator instead of a bare ellipsis while fetching',/<LoadingState\/>/.test(woDetailV17)&&!/<Text>\.\.\.<\/Text>/.test(woDetailV17));

const listFilterStateHook=src('src/hooks/use-list-filter-state.ts');ok('A reusable hook persists list filter state across screen remounts',/export function useListFilterState/.test(listFilterStateHook));
const equipmentIndexV17=src('app/(app)/equipment/index.tsx');ok('Equipment list uses ListControls with status + sort filters',/ListControls/.test(equipmentIndexV17)&&/useListFilterState\('equipment-list'/.test(equipmentIndexV17));
const preventiveIndexV17b=src('app/(app)/preventive/index.tsx');ok('Preventive list uses ListControls with status + sort filters',/ListControls/.test(preventiveIndexV17b)&&/useListFilterState\('preventive-list'/.test(preventiveIndexV17b));
ok('Requests list persists filters via useListFilterState',/useListFilterState\('requests-list'/.test(requests));
ok('Work orders list persists filters via useListFilterState',/useListFilterState\('work-orders-list'/.test(workOrders));
ok('Reports list persists filters via useListFilterState',/useListFilterState\('reports-list'/.test(reports));

const timelineMigration=src('supabase/migrations/20261125120000_v0171_equipment_timeline.sql');
ok('Equipment lifecycle changes are logged automatically via a DB trigger',/create trigger assets_audit_lifecycle after update on public\.assets/.test(timelineMigration));
ok('Lifecycle trigger covers archive, reactivate, and status-change transitions',/asset\.archived/.test(timelineMigration)&&/asset\.reactivated/.test(timelineMigration)&&/asset\.status_changed/.test(timelineMigration));
ok('Equipment audit timeline RPC exists and is gym-access gated',/create or replace function public\.get_asset_audit_timeline\(target_asset uuid\)/.test(timelineMigration)&&/can_access_gym\(a\.organization_id,a\.gym_id\)/.test(timelineMigration));
const assetHistoryServiceV171=src('src/services/asset-history-service.ts');ok('Client service exposes the equipment audit timeline',/export async function getAssetAuditTimeline/.test(assetHistoryServiceV171)&&/get_asset_audit_timeline/.test(assetHistoryServiceV171));
const equipmentDetailV171=src('app/(app)/equipment/[id].tsx');ok('Equipment detail renders a lifecycle timeline beyond work-order history',/getAssetAuditTimeline/.test(equipmentDetailV171)&&/Equipment timeline|Linha do tempo do equipamento/.test(equipmentDetailV171));

const usersIndexV17=src('app/(app)/users/index.tsx');ok('Users list is bilingual (pt-PT/en)',/useLanguage/.test(usersIndexV17)&&/pt\?/.test(usersIndexV17));
const usersInviteV17=src('app/(app)/users/invite.tsx');ok('Invite user screen is bilingual (pt-PT/en)',/useLanguage/.test(usersInviteV17)&&/pt\?/.test(usersInviteV17));
const usersSetPasswordV17=src('app/(app)/users/set-password.tsx');ok('Set temporary password screen is bilingual (pt-PT/en)',/useLanguage/.test(usersSetPasswordV17)&&/pt\?/.test(usersSetPasswordV17));
const usersEditV17=src('app/(app)/users/[id].tsx');ok('Edit user screen is bilingual (pt-PT/en)',/useLanguage/.test(usersEditV17)&&/pt\?/.test(usersEditV17));
const notificationRulesV17=src('app/(app)/notifications/index.tsx');ok('Notification rules admin screen is bilingual (pt-PT/en)',/useLanguage/.test(notificationRulesV17)&&/pt\?/.test(notificationRulesV17));
const domainLabelsV17=src('src/i18n/domain-labels.ts');ok('Domain labels cover membership roles and statuses',/organization_admin:/.test(domainLabelsV17)&&/technician:/.test(domainLabelsV17)&&/inactive:/.test(domainLabelsV17));

const listControlsA11y=src('src/components/list-controls.tsx');ok('ListControls chips expose accessibilityRole and accessibilityState',/accessibilityRole="button" accessibilityState=\{\{selected:status===v\}\}/.test(listControlsA11y)&&/accessibilityRole="button" accessibilityState=\{\{selected:sort===o\.value\}\}/.test(listControlsA11y));
const equipmentNewA11y=src('app/(app)/equipment/new.tsx');ok('Equipment creation chips (gym/area/status) are accessible',(listControlsA11y.match(/accessibilityRole="button"/g)||[]).length>=4&&(equipmentNewA11y.match(/accessibilityRole="button"/g)||[]).length>=4);
const usersInviteA11y=src('app/(app)/users/invite.tsx');ok('Invite user role chips are accessible',/accessibilityRole="button" accessibilityState=\{\{selected:role===r\}\}/.test(usersInviteA11y));
const usersEditA11y=src('app/(app)/users/[id].tsx');ok('Edit user role/status chips are accessible',(usersEditA11y.match(/accessibilityRole="button" accessibilityState=\{\{selected:/g)||[]).length>=2);
const notificationsA11y=src('app/(app)/notifications/index.tsx');ok('Notification rule trigger/recipient/member chips are accessible',(notificationsA11y.match(/accessibilityRole="button" accessibilityState=\{\{selected:/g)||[]).length>=3);
const preventiveNewA11y=src('app/(app)/preventive/new.tsx');ok('Preventive plan creation chips (asset/recurrence/advance-days) are accessible',(preventiveNewA11y.match(/accessibilityRole="button" accessibilityState=\{\{selected:/g)||[]).length>=3);
const preventiveEditA11y=src('app/(app)/preventive/[id].tsx');ok('Preventive plan edit chips (recurrence/advance-days) are accessible',(preventiveEditA11y.match(/accessibilityRole="button" accessibilityState=\{\{selected:/g)||[]).length>=2);
const techWorkA11y=src('app/(app)/technician/work.tsx');ok('Technician work sort chips and direction toggle are accessible',/accessibilityRole="button" accessibilityState=\{\{selected:sort===v\}\}/.test(techWorkA11y)&&/accessibilityRole="button" accessibilityLabel=\{direction===/.test(techWorkA11y));
const profileA11y=src('app/(app)/profile/index.tsx');ok('Profile language chips are accessible',(profileA11y.match(/accessibilityRole="button" accessibilityState=\{\{selected:/g)||[]).length>=2);
const requestDetailA11y=src('app/(app)/requests/[id].tsx');ok('Request priority chips are accessible',/accessibilityRole="button" accessibilityState=\{\{selected:priority===x\}\}/.test(requestDetailA11y));
const reportTokenA11y=src('app/report/[token].tsx');ok('Public QR report category chips are accessible',/accessibilityRole="button" accessibilityState=\{\{selected:category===x\}\}/.test(reportTokenA11y));
const workOrderDetailA11y=src('app/(app)/work-orders/[id].tsx');ok('Checklist Yes/No answer controls are accessible',/accessibilityRole="button" accessibilityState=\{\{selected:x\.result_value===true\}\}/.test(workOrderDetailA11y)&&/accessibilityRole="button" accessibilityState=\{\{selected:x\.result_value===false\}\}/.test(workOrderDetailA11y));

const fiscalNumberMigration=src('supabase/migrations/20261125130000_v0172_fiscal_number.sql');
ok('Fiscal number migration adds a column on profiles',/alter table public\.profiles add column if not exists fiscal_number text/.test(fiscalNumberMigration));
ok('update_my_profile accepts and persists the fiscal number',/new_fiscal_number text default null/.test(fiscalNumberMigration)&&/fiscal_number=nullif\(trim\(new_fiscal_number\),''\)/.test(fiscalNumberMigration));
ok('get_my_profile returns the fiscal number',/returns table\([^)]*fiscal_number text\)/.test(fiscalNumberMigration)&&/p\.fiscal_number$/m.test(fiscalNumberMigration.replace(/\r/g,'')));
const profileServiceV172=src('src/services/profile-service.ts');ok('MyProfile type and updateMyProfile input include fiscal_number',/fiscal_number:string\|null/.test(profileServiceV172)&&/fiscalNumber\?:string/.test(profileServiceV172)&&/new_fiscal_number:input\.fiscalNumber\?\?null/.test(profileServiceV172));
const profileScreenV172=src('app/(app)/profile/index.tsx');ok('Profile screen lets the technician set their fiscal number',/fiscalNumber/.test(profileScreenV172)&&/copy\.fiscalNumber/.test(profileScreenV172));
const workReportServiceV172=src('src/services/work-report-service.ts');ok('printWorkReport includes an overridable fiscal number in the generated document',/printWorkReport\(workOrderId:string,fiscalNumber\?:string\)/.test(workReportServiceV172)&&/Fiscal Number:<\/b> \$\{esc\(fiscalNumber\|\|'-'\)\}/.test(workReportServiceV172));
ok('sendWorkReport forwards the fiscal number to the Edge Function',/sendWorkReport\(workOrderId:string,email:string,fiscalNumber\?:string\)/.test(workReportServiceV172)&&/body:\{workOrderId,email,fiscalNumber:fiscalNumber\|\|''\}/.test(workReportServiceV172));
const costPanelV172=src('src/components/work-order-cost-panel.tsx');ok('Cost panel prefills the fiscal number from the technician profile and allows overriding it per report',/getMyProfile\(\)\.then\(p=>\{setFiscalNumber\(p\.fiscal_number\?\?''\)/.test(costPanelV172)&&/printWorkReport\(workOrderId,fiscalNumber\)/.test(costPanelV172)&&/sendWorkReport\(workOrderId,email,fiscalNumber\)/.test(costPanelV172));
const sendWorkReportFn=src('supabase/functions/send-work-report/index.ts');ok('send-work-report Edge Function renders the fiscal number into the server-generated PDF',/const\{workOrderId,email,fiscalNumber\}=await req\.json\(\)/.test(sendWorkReportFn)&&/Fiscal Number: \$\{fiscalNumber\|\|'-'\}/.test(sendWorkReportFn));

const kpiMigration=src('supabase/migrations/20261125140000_v018_kpis_and_analytics.sql');
ok('Dashboard KPIs RPC exists and is scoped to accessible gyms and management roles',/create or replace function public\.get_dashboard_kpis\(window_days integer default 30\)/.test(kpiMigration)&&/public\.can_access_gym\(a\.organization_id,a\.gym_id\)/.test(kpiMigration)&&/public\.has_org_role\(a\.organization_id,array\['organization_admin','maintenance_manager','gym_manager'\]/.test(kpiMigration));
ok('Dashboard KPIs include MTTR, preventive compliance and downtime',/mttr_hours numeric/.test(kpiMigration)&&/preventive_compliance_pct numeric/.test(kpiMigration)&&/downtime_hours numeric/.test(kpiMigration));
ok('Cost ranking RPC exists and is scoped to accessible gyms',/create or replace function public\.get_cost_ranking\(window_days integer default 30, limit_count integer default 5\)/.test(kpiMigration)&&/order by total_cost desc/.test(kpiMigration));
const kpiService=src('src/services/kpi-service.ts');ok('Client KPI service exposes getDashboardKpis and getCostRanking',/export async function getDashboardKpis/.test(kpiService)&&/export async function getCostRanking/.test(kpiService));
const adminDashboardV18=src('src/components/admin-dashboard.tsx');ok('Dashboard renders clickable KPI tiles backed by the KPI service',/getDashboardKpis\(\)/.test(adminDashboardV18)&&/getCostRanking\(\)/.test(adminDashboardV18));
ok('Dashboard KPI clicks preset the destination list filter before navigating',/presetListFilter\(filterKey,filterPatch\)/.test(adminDashboardV18)&&/filterPatch:\{status:'operational'\}/.test(adminDashboardV18)&&/filterPatch:\{status:'down'\}/.test(adminDashboardV18)&&/filterPatch:\{status:'overdue'\}/.test(adminDashboardV18));
ok('Dashboard renders a Highest Maintenance Cost ranking list linking to equipment detail',/Highest maintenance cost|Maior custo de manuten/.test(adminDashboardV18)&&/equipment\/\$\{row\.asset_id\}/.test(adminDashboardV18));
const listFilterStateV18=src('src/hooks/use-list-filter-state.ts');ok('useListFilterState exposes a presetListFilter helper for cross-screen deep links',/export function presetListFilter/.test(listFilterStateV18));
const equipmentIndexV18=src('app/(app)/equipment/index.tsx');ok('Equipment list supports a synthetic "down" status filter covering all non-operational states',/status==='down'\?\['faulty','under_maintenance','out_of_service'\]\.includes\(x\.operational_status\)/.test(equipmentIndexV18));
const workOrdersIndexV18=src('app/(app)/work-orders/index.tsx');ok('Work orders list supports a synthetic "overdue" status filter using the shared scheduling helper (not a duplicated due_at-only check)',/import \{ isOverdueWorkOrder \} from '@\/domain\/scheduling'/.test(workOrdersIndexV18)&&/status==='overdue'\?isOverdueWorkOrder\(x\)/.test(workOrdersIndexV18));
const workOrderServiceV18=src('src/services/work-order-service.ts');ok('WorkOrder type and selection expose due_at for overdue detection',/due_at:string\|null/.test(workOrderServiceV18)&&/completed_at,due_at,planned_start_at,assets/.test(workOrderServiceV18));

const partsMigration=src('supabase/migrations/20261126090000_v019_parts_inventory.sql');
ok('Parts table tracks stock, minimum stock and unit cost per organization',/create table public\.parts/.test(partsMigration)&&/current_stock numeric\(12,2\) not null default 0 check\(current_stock>=0\)/.test(partsMigration)&&/minimum_stock numeric\(12,2\) not null default 0/.test(partsMigration));
ok('Part transactions table provides an immutable audit trail with no direct insert grant',/create table public\.part_transactions/.test(partsMigration)&&/check\(change_type in \('usage','restock','adjustment'\)\)/.test(partsMigration)&&/No direct insert grant/.test(partsMigration));
ok('Parts writes are restricted to manager roles via has_org_role',/create policy parts_write on public\.parts for insert[^;]*has_org_role/.test(partsMigration)&&/create policy parts_update on public\.parts for update[^;]*has_org_role/.test(partsMigration));
ok('consume_part_for_work_order authorizes the assigned technician or a manager role, matching work_order_costs insert policy',/create or replace function public\.consume_part_for_work_order/.test(partsMigration)&&/is_work_order_assignee\(w\.id\) or public\.has_org_role\(w\.organization_id/.test(partsMigration));
ok('consume_part_for_work_order locks the part row and blocks over-consumption (never negative stock)',/select \* into p from public\.parts where id=target_part and organization_id=w\.organization_id for update/.test(partsMigration)&&/if quantity>p\.current_stock then raise exception 'Insufficient stock/.test(partsMigration));
ok('consume_part_for_work_order writes both a material work_order_costs row and a usage part_transactions row, returning low_stock',/insert into public\.work_order_costs\(organization_id,work_order_id,cost_type,description,amount,quantity,unit_cost,created_by\)/.test(partsMigration)&&/'usage',-quantity,new_stock/.test(partsMigration)&&/returns table\(cost_id uuid,stock_after numeric,low_stock boolean\)/.test(partsMigration));
ok('restock_part rejects non-positive quantities and records a restock transaction',/create or replace function public\.restock_part/.test(partsMigration)&&/if quantity<=0 then raise exception 'Restock quantity must be greater than zero'/.test(partsMigration)&&/'restock',quantity,new_stock/.test(partsMigration));
ok('All parts RPCs revoke public execute and grant only to authenticated',(partsMigration.match(/revoke all on function public\.(create_part|update_part|restock_part|consume_part_for_work_order|get_part_transactions)/g)||[]).length>=5);

const partsService=src('src/services/parts-service.ts');
ok('Parts service exposes full CRUD plus restock and consumption helpers',/export async function listParts/.test(partsService)&&/export async function createPart/.test(partsService)&&/export async function updatePart/.test(partsService)&&/export async function restockPart/.test(partsService)&&/export async function consumePartForWorkOrder/.test(partsService)&&/export async function getPartTransactions/.test(partsService));
ok('Parts service exposes an isLowStock helper comparing current to minimum stock',/export function isLowStock\(p:Pick<Part,'current_stock'\|'minimum_stock'>\)\{return p\.current_stock<=p\.minimum_stock\}/.test(partsService));
ok('consumePartForWorkOrder forwards workOrderId, partId and quantity to the RPC and surfaces low_stock',/supabase\.rpc\('consume_part_for_work_order',\{target_work_order:workOrderId,target_part:partId,quantity/.test(partsService)&&/low_stock:boolean/.test(partsService));

const partsIndex=src('app/(app)/parts/index.tsx');ok('Parts list screen filters by status including a synthetic low_stock filter',/matchesStatus=\(x:Part\)=>!status\|\|\(status==='low_stock'\?isLowStock\(x\)/.test(partsIndex));
const partsNew=src('app/(app)/parts/new.tsx');ok('New part screen creates a part scoped to the caller organization',/createPart\(\{organizationId/.test(partsNew)&&/getMyMembership\(\)/.test(partsNew));
const partsDetail=src('app/(app)/parts/[id].tsx');ok('Part detail screen supports editing, restocking and viewing transaction history',/updatePart\(\{id/.test(partsDetail)&&/restockPart\(id,qty\)/.test(partsDetail)&&/getPartTransactions\(id\)/.test(partsDetail));

const costPanelParts=src('src/components/work-order-cost-panel.tsx');
ok('Work order cost panel lets the assignee consume tracked parts, scoped to the work order organization',/listParts\(\)\.then\(all=>setParts\(all\.filter\(p=>p\.status==='active'&&p\.organization_id===organizationId\)\)\)/.test(costPanelParts));
ok('Using a part calls consumePartForWorkOrder and surfaces a low stock message, then reloads costs',/consumePartForWorkOrder\(workOrderId,partId,n\)/.test(costPanelParts)&&/res\.low_stock\?'Part used\. Stock is now low\.'/.test(costPanelParts));

const adminDashboardV19=src('src/components/admin-dashboard.tsx');ok('Dashboard quick access links to Parts & Inventory',/Parts & Inventory','\/\(app\)\/parts'/.test(adminDashboardV19)||/\/\(app\)\/parts'/.test(adminDashboardV19));

const schedulingMigration=src('supabase/migrations/20261127090000_v020_scheduling.sql');
ok('schedule_work_order lets a manager set planned_start_at, blocked for closed work orders',/create or replace function public\.schedule_work_order\(target_work_order uuid,planned_start timestamptz\)/.test(schedulingMigration)&&/if w\.status in \('completed','cancelled'\) then raise exception 'Cannot schedule a closed work order'/.test(schedulingMigration)&&/has_org_role\(w\.organization_id/.test(schedulingMigration));
const workOrderServiceV20=src('src/services/work-order-service.ts');ok('WorkOrder type/selection expose planned_start_at and a scheduleWorkOrder client helper exists',/planned_start_at:string\|null/.test(workOrderServiceV20)&&/due_at,planned_start_at,assets/.test(workOrderServiceV20)&&/export async function scheduleWorkOrder/.test(workOrderServiceV20));
const scheduling=src('src/domain/scheduling.ts');
ok('Scheduling domain module exposes pure sort/overdue/workload helpers',/export function scheduleTime/.test(scheduling)&&/export function isOverdueWorkOrder/.test(scheduling)&&/export function sortBySchedule/.test(scheduling)&&/export function activeWorkOrdersForTechnician/.test(scheduling)&&/export function unassignedActiveWorkOrders/.test(scheduling)&&/export function nextWorkOrder/.test(scheduling)&&/export function formatScheduleTime/.test(scheduling));
ok('isOverdueWorkOrder uses scheduleTime (planned_start_at over due_at), not a bare due_at check, so a future reschedule is never shown as overdue',/export function isOverdueWorkOrder\(wo:Pick<SchedulableWorkOrder,'status'\|'due_at'\|'planned_start_at'>\)\{const t=scheduleTime\(wo\);/.test(scheduling));
const woDetailV20=src('app/(app)/work-orders/[id].tsx');ok('Work order detail lets a manager set a planned start time via DateTimeFields and scheduleWorkOrder',/DateTimeFields value=\{plannedStart\} onChange=\{setPlannedStart\}/.test(woDetailV20)&&/scheduleWorkOrder\(id,plannedStart\.toISOString\(\)\)/.test(woDetailV20));
const technicianHomeV20=src('app/(app)/technician/index.tsx');ok('Technician home sorts today\'s work chronologically and surfaces a Next Job quick-nav card',/sortBySchedule\(focus\.filter\(x=>x\.bucket==='today'\)\)/.test(technicianHomeV20)&&/const next=nextWorkOrder\(today\)/.test(technicianHomeV20));
const technicianSchedule=src('app/(app)/technician/schedule.tsx');ok('Manager Technician Schedule screen groups active work orders per technician with overdue counts and an unassigned-work section',/activeWorkOrdersForTechnician\(orders,t\.user_id\)/.test(technicianSchedule)&&/unassignedActiveWorkOrders\(orders\)/.test(technicianSchedule)&&/Unassigned work|Trabalho não atribuído/.test(technicianSchedule));
ok('Dashboard quick access links to the Technician Schedule',/\/\(app\)\/technician\/schedule'/.test(adminDashboardV19));

const slaMigration=src('supabase/migrations/20261128090000_v021_sla_escalations.sql');
ok('SLA policies table stores per-organization response/resolution minutes per priority with resolution>=response',/create table public\.sla_policies/.test(slaMigration)&&/unique\(organization_id,priority\)/.test(slaMigration)&&/check\(resolution_minutes>0 and resolution_minutes>=response_minutes\)/.test(slaMigration));
ok('SLA policies have no direct write grant; writes go through upsert_sla_policy',/create policy sla_policies_read on public\.sla_policies for select/.test(slaMigration)&&!/create policy sla_policies_write/.test(slaMigration));
ok('effective_sla_minutes resolves an org override, falling back to the roadmap default example per priority',/create or replace function public\.effective_sla_minutes/.test(slaMigration)&&/'low' then 1440 when 'normal' then 480 when 'high' then 120 when 'urgent' then 30/.test(slaMigration)&&/'low' then 7200 when 'normal' then 2880 when 'high' then 480 when 'urgent' then 240/.test(slaMigration));
ok('get_sla_policies returns all 4 priorities with an is_custom flag for the settings screen',/create or replace function public\.get_sla_policies\(target_organization uuid\)/.test(slaMigration)&&/returns table\(priority public\.request_priority,response_minutes integer,resolution_minutes integer,is_custom boolean\)/.test(slaMigration));
ok('upsert_sla_policy is manager-only and validates positive, response<=resolution minutes',/create or replace function public\.upsert_sla_policy/.test(slaMigration)&&/has_org_role\(target_organization,array\['organization_admin','maintenance_manager'\]/.test(slaMigration)&&/if policy_resolution_minutes<policy_response_minutes then raise exception/.test(slaMigration));
ok('get_work_order_sla computes deadlines, breach flags and elapsed percentages from created_at/started_at/completed_at, authorized for the assignee or a manager',/create or replace function public\.get_work_order_sla/.test(slaMigration)&&/is_work_order_assignee\(w\.id\) or public\.has_org_role\(w\.organization_id,array\['organization_admin','maintenance_manager','gym_manager'\]/.test(slaMigration)&&/response_breached:=w\.status<>'cancelled' and coalesce\(responded_at,now\(\)\)>response_deadline/.test(slaMigration));
ok('notification_rules.trigger_type is expanded to accept the two new SLA trigger types',/drop constraint notification_rules_trigger_type_check/.test(slaMigration)&&/'sla_response_risk'.*'sla_resolution_risk'/.test(slaMigration.replace(/\n/g,' ')));
ok('fire_notification_rule resolves SLA risk triggers against the work order entity',/'work_order_assigned','work_order_overdue','work_order_completed','sla_response_risk','sla_resolution_risk'/.test(slaMigration));
ok('scan_due_notifications gains idempotent 75%/90%/breach loops for both SLA trigger types, reusing notification_fire_log dedupe',/trigger_type='sla_response_risk'/.test(slaMigration)&&/trigger_type='sla_resolution_risk'/.test(slaMigration)&&(slaMigration.match(/insert into public\.notification_fire_log\(rule_id,entity_id,occurred_at\) values\(rule\.id,wo\.id,mark\)/g)||[]).length===2);

const slaService=src('src/services/sla-service.ts');
ok('SLA service exposes policy listing/upsert and per-work-order SLA retrieval',/export async function listSlaPolicies/.test(slaService)&&/export async function upsertSlaPolicy/.test(slaService)&&/export async function getWorkOrderSla/.test(slaService));
ok('SLA service exposes a tone helper for breach/warning/on-track badges',/export function slaTone\(breached:boolean,elapsedPct:number\)/.test(slaService)&&/if\(breached\)return 'danger'/.test(slaService)&&/if\(elapsedPct>=75\)return 'warning'/.test(slaService));

const slaSettingsScreen=src('app/(app)/sla/index.tsx');
ok('SLA settings screen lists all 4 priorities with editable response/resolution minute inputs and a per-row save',/listSlaPolicies\(orgId\)/.test(slaSettingsScreen)&&/upsertSlaPolicy\(\{organizationId,priority,responseMinutes/.test(slaSettingsScreen)&&/is_custom\?/.test(slaSettingsScreen));

const woDetailV21=src('app/(app)/work-orders/[id].tsx');
ok('Work order detail surfaces an SLA card with response/resolution badges, hidden for cancelled work orders',/getWorkOrderSla\(id\)\.catch\(\(\)=>null\)/.test(woDetailV21)&&/sla&&item\.status!=='cancelled'/.test(woDetailV21)&&/slaTone\(sla\.response_breached,sla\.response_elapsed_pct\)/.test(woDetailV21)&&/slaTone\(sla\.resolution_breached,sla\.resolution_elapsed_pct\)/.test(woDetailV21));

const notificationRuleServiceV21=src('src/services/notification-rule-service.ts');ok('Notification rule trigger list includes the two new SLA trigger types',/'sla_response_risk','sla_resolution_risk'/.test(notificationRuleServiceV21));
const domainLabelsV21=src('src/i18n/domain-labels.ts');ok('Domain labels cover the new SLA trigger types',/sla_response_risk:/.test(domainLabelsV21)&&/sla_resolution_risk:/.test(domainLabelsV21));
ok('Dashboard quick access links to SLA targets settings',/\/\(app\)\/sla'/.test(adminDashboardV19));

const multiGymMigration=src('supabase/migrations/20261129090000_v022_multi_gym_saas.sql');
ok('set_membership_gyms is manager-only, validates gym org membership, and fully replaces the assignment set',/create or replace function public\.set_membership_gyms\(target_membership uuid,gym_ids uuid\[\]\)/.test(multiGymMigration)&&/has_org_role\(mem\.organization_id,array\['organization_admin','maintenance_manager'\]/.test(multiGymMigration)&&/delete from public\.membership_gyms where membership_id=target_membership/.test(multiGymMigration)&&/g\.organization_id=mem\.organization_id\)/.test(multiGymMigration));
ok('get_membership_gyms is manager-only and returns the current gym id array',/create or replace function public\.get_membership_gyms\(target_membership uuid\)/.test(multiGymMigration)&&/returns uuid\[\]/.test(multiGymMigration));
ok('get_gym_comparison groups KPIs per gym, restricted to organization-wide manager roles via can_access_gym and has_org_role',/create or replace function public\.get_gym_comparison\(window_days integer default 30\)/.test(multiGymMigration)&&/public\.can_access_gym\(g\.organization_id,g\.id\)/.test(multiGymMigration)&&/has_org_role\(g\.organization_id,array\['organization_admin','maintenance_manager'\]/.test(multiGymMigration)&&/group by w\.gym_id/.test(multiGymMigration));

const userServiceV22=src('src/services/user-service.ts');ok('User service exposes gym assignment read/write helpers',/export async function getMembershipGyms/.test(userServiceV22)&&/export async function setMembershipGyms/.test(userServiceV22));
const kpiServiceV22=src('src/services/kpi-service.ts');ok('KPI service exposes getGymComparison',/export async function getGymComparison/.test(kpiServiceV22)&&/export type GymComparisonRow=/.test(kpiServiceV22));

const usersEditV22=src('app/(app)/users/[id].tsx');ok('Edit user screen lets a manager assign specific gyms to non-org-wide roles',/role!=='organization_admin'&&role!=='maintenance_manager'/.test(usersEditV22)&&/getMembershipGyms\(id\)/.test(usersEditV22)&&/setMembershipGyms\(id,selectedGyms\)/.test(usersEditV22));

const gymComparisonScreen=src('app/(app)/reports/gym-comparison.tsx');ok('Gym Comparison report screen renders per-gym cost/overdue/PM-compliance from getGymComparison',/getGymComparison\(\)/.test(gymComparisonScreen)&&/maintenance_cost_total/.test(gymComparisonScreen)&&/preventive_compliance_pct/.test(gymComparisonScreen));

ok('Dashboard quick access links to Gym Comparison for organization-wide manager roles only',/membership&&\['organization_admin','maintenance_manager'\]\.includes\(membership\.role\)/.test(adminDashboardV19)&&/\/\(app\)\/reports\/gym-comparison'/.test(adminDashboardV19));

const offlineMigration=src('supabase/migrations/20261130090000_v023_technician_offline.sql');
ok('v0.23 migration adds a sync_operations idempotency ledger with a claim_sync_operation helper',/create table public\.sync_operations\(/.test(offlineMigration)&&/create or replace function public\.claim_sync_operation\(p_client_operation_id text,p_operation_type text\) returns boolean/.test(offlineMigration));
ok('complete_checklist_item/transition_work_order/consume_part_for_work_order are each re-declared (old signature dropped) with an optional client_operation_id for safe offline replay',/drop function if exists public\.complete_checklist_item\(uuid,uuid,jsonb\);/.test(offlineMigration)&&/create or replace function public\.complete_checklist_item\(target_work_order uuid,target_item uuid,value jsonb,client_operation_id text default null\)/.test(offlineMigration)&&/drop function if exists public\.transition_work_order\(uuid,public\.work_order_status,text\);/.test(offlineMigration)&&/create or replace function public\.transition_work_order\(target_work_order uuid,target_status public\.work_order_status,notes text default null,client_operation_id text default null\)/.test(offlineMigration)&&/drop function if exists public\.consume_part_for_work_order\(uuid,uuid,numeric,text\);/.test(offlineMigration)&&/create or replace function public\.consume_part_for_work_order\(target_work_order uuid,target_part uuid,quantity numeric,notes text default null,client_operation_id text default null\)/.test(offlineMigration));
ok('v0.23 migration adds a private work-order-photos storage bucket plus RLS and add/get photo RPCs',/create table public\.work_order_photos\(/.test(offlineMigration)&&/insert into storage\.buckets\(id,name,public\) values\('work-order-photos','work-order-photos',false\)/.test(offlineMigration)&&/create policy work_order_photos_storage_rw on storage\.objects for all to authenticated/.test(offlineMigration)&&/create or replace function public\.add_work_order_photo\(target_work_order uuid,storage_path text,caption text default null,client_operation_id text default null\) returns uuid/.test(offlineMigration)&&/create or replace function public\.get_work_order_photos\(target_work_order uuid\)/.test(offlineMigration));
ok('v0.23 migration adds a gym-scoped lookup_asset_by_qr_token RPC for authenticated technician QR scans',/create or replace function public\.lookup_asset_by_qr_token\(public_token text\)/.test(offlineMigration));

const offlineService=src('src/services/offline-service.ts');
ok('offline-service provides an on-device sync queue: enqueue/list/count/sync/discard plus a generic cache and connectivity check',/export async function enqueueOperation/.test(offlineService)&&/export async function listPendingOperations/.test(offlineService)&&/export async function countPendingOperations/.test(offlineService)&&/export async function syncPendingOperations/.test(offlineService)&&/export async function discardFailedOperation/.test(offlineService)&&/export async function isOnline/.test(offlineService)&&/export async function cacheBlob/.test(offlineService)&&/export async function getCachedBlob/.test(offlineService));
ok('offline-service syncs in creation order and stops at the first failure instead of skipping ahead',/order by created_at asc/.test(offlineService)&&/for \(const op of ops\)/.test(offlineService)&&/break;/.test(offlineService));

const qrLookupService=src('src/services/qr-lookup-service.ts');
ok('qr-lookup-service strips the /report/<token> URL wrapper before calling lookup_asset_by_qr_token',/export function extractQrToken/.test(qrLookupService)&&/\\\/report\\\/\(\[\^\/\?#\]\+\)/.test(qrLookupService)&&/lookup_asset_by_qr_token/.test(qrLookupService));

const photoService=src('src/services/photo-service.ts');
ok('photo-service uploads to the private bucket then records metadata via add_work_order_photo, forwarding client_operation_id for offline replay',/supabase\.storage\.from\('work-order-photos'\)\.upload/.test(photoService)&&/add_work_order_photo/.test(photoService)&&/clientOperationId\?: string/.test(photoService));

ok('parts/checklist/work-order services forward an optional clientOperationId as client_operation_id for idempotent offline retries',/consumePartForWorkOrder\(workOrderId:string,partId:string,quantity:number,notes\?:string,clientOperationId\?:string\)/.test(src('src/services/parts-service.ts'))&&/saveChecklistItem\(workOrderId:string,itemId:string,value:unknown,clientOperationId\?:string\)/.test(src('src/services/checklist-service.ts'))&&/transitionWorkOrder\(workOrderId:string,status:'in_progress'\|'on_hold'\|'completed'\|'cancelled',notes\?:string,clientOperationId\?:string\)/.test(src('src/services/work-order-service.ts')));

const scanScreen=src('app/(app)/technician/scan.tsx');
ok('Technician QR scan screen uses the device camera and routes to the looked-up asset',/CameraView/.test(scanScreen)&&/useCameraPermissions/.test(scanScreen)&&/lookupAssetByQrToken/.test(scanScreen)&&/\/\(app\)\/equipment\//.test(scanScreen));

const woDetailV23=src('app/(app)/work-orders/[id].tsx');
ok('Work order status transitions and checklist answers queue offline instead of failing when there is no connection',/async function move\(st:'in_progress'\|'on_hold'\|'completed'\){try{if\(await isOnline\(\)\){await transitionWorkOrder/.test(woDetailV23)&&/enqueueOperation\('work_order_transition'/.test(woDetailV23)&&/async function answer\(x:ChecklistItem,v:boolean\){if\(await isOnline\(\)\){await saveChecklistItem/.test(woDetailV23)&&/enqueueOperation\('checklist_item'/.test(woDetailV23));
ok('Work order detail adds a Photos section backed by signed urls with an offline-aware add-photo action',/getWorkOrderPhotos\(id\)\.catch\(\(\)=>\[\]\)/.test(woDetailV23)&&/getPhotoSignedUrl\(p\.storage_path\)/.test(woDetailV23)&&/enqueueOperation\('work_order_photo'/.test(woDetailV23)&&/uploadWorkOrderPhoto\(item\.organization_id,id,uri\)/.test(woDetailV23));

const costPanelV23=src('src/components/work-order-cost-panel.tsx');
ok('Part consumption queues offline instead of calling consume_part_for_work_order without connectivity',/if\(await isOnline\(\)\){const res=await consumePartForWorkOrder/.test(costPanelV23)&&/enqueueOperation\('part_consumption'/.test(costPanelV23));

const technicianHomeV23=src('app/(app)/technician/index.tsx');
ok('Technician home shows job/urgent counts, a Start next job action, a Scan QR quick action, and a pending-sync banner with manual Sync now',/\${today\.length} job\(s\) /.test(technicianHomeV23)&&/urgent/.test(technicianHomeV23)&&/Start next job/.test(technicianHomeV23)&&/\/\(app\)\/technician\/scan'/.test(technicianHomeV23)&&/countPendingOperations/.test(technicianHomeV23)&&/syncPendingOperations/.test(technicianHomeV23)&&/Sync now/.test(technicianHomeV23));
ok('Technician home merges the job-count/urgent/Start-next-job/Scan-QR actions directly into the single Work for today section instead of a separate duplicate summary card',/heading\}>\{c\.workToday\}<\/Text><Text style=\{s\.meta\}>\{pt\?`\$\{today\.length\} trabalho\(s\)/.test(technicianHomeV23));

const riskMigration=src('supabase/migrations/20261201090000_v024_ai_maintenance_assistant.sql');
ok('get_equipment_risk_assessment is a deterministic, explainable risk score restricted to org-wide and gym-scoped managers via can_access_gym',/create or replace function public\.get_equipment_risk_assessment\(window_days integer default 30\)/.test(riskMigration)&&/m\.role in \('organization_admin','maintenance_manager','gym_manager'\)/.test(riskMigration)&&/public\.can_access_gym\(a\.organization_id,a\.gym_id\)/.test(riskMigration)&&/where risk_score>0/.test(riskMigration));
ok('Equipment risk score combines corrective WO frequency, recurring-issue detection, overdue PM days and cost-trend spikes, each cited in the reasons array',/w\.preventive_plan_id is null/.test(riskMigration)&&/recurring_issue/.test(riskMigration)&&/overdue_pm_days/.test(riskMigration)&&/cost_trend_pct/.test(riskMigration)&&/reasons text\[\]/.test(riskMigration)&&/array_remove\(array\[/.test(riskMigration));

const maintenanceRiskService=src('src/services/maintenance-risk-service.ts');
ok('maintenance-risk-service exposes getEquipmentRiskAssessment wrapping get_equipment_risk_assessment',/export async function getEquipmentRiskAssessment/.test(maintenanceRiskService)&&/get_equipment_risk_assessment/.test(maintenanceRiskService));

const maintenanceRiskScreen=src('app/(app)/reports/maintenance-risk.tsx');
ok('Equipment risk report screen renders risk score, per-asset cited reasons, and links through to the asset',/getEquipmentRiskAssessment\(30\)/.test(maintenanceRiskScreen)&&/r\.reasons\.map/.test(maintenanceRiskScreen)&&/\/\(app\)\/equipment\/\$\{r\.asset_id\}/.test(maintenanceRiskScreen));

ok('Dashboard quick access links to Equipment risk report for organization-wide and gym-scoped manager roles',/\['organization_admin','maintenance_manager','gym_manager'\]\.includes\(membership\.role\)/.test(adminDashboardV19)&&/\/\(app\)\/reports\/maintenance-risk'/.test(adminDashboardV19));

const automationMigration=src('supabase/migrations/20261202090000_v025_automation_engine.sql');
ok('v0.25 adds replacement-value and flagged-for-review fields to assets',/add column if not exists replacement_value numeric\(12,2\)/.test(automationMigration)&&/add column if not exists flagged_for_review boolean not null default false/.test(automationMigration)&&/add column if not exists flagged_reason text/.test(automationMigration)&&/add column if not exists flagged_at timestamptz/.test(automationMigration));
ok('automation_rules table covers all three roadmap trigger types, is manager-managed via RLS',/trigger_type in \('corrective_frequency','pm_overdue','cost_replacement_ratio'\)/.test(automationMigration)&&/create policy automation_rules_manage on public\.automation_rules for all to authenticated/.test(automationMigration)&&/has_org_role\(organization_id,array\['organization_admin','maintenance_manager','gym_manager'\]/.test(automationMigration));
ok('automation_executions doubles as an idempotency guard and failure/retry log, unique per (rule,entity,occurrence)',/create table public\.automation_executions\(/.test(automationMigration)&&/unique \(rule_id,entity_id,occurred_at\)/.test(automationMigration)&&/status text not null default 'pending' check \(status in \('pending','success','failed'\)\)/.test(automationMigration)&&/retry_count integer not null default 0/.test(automationMigration));
ok('save_automation_rule validates required thresholds per trigger type and writes an audit log entry',/create or replace function public\.save_automation_rule/.test(automationMigration)&&/rule_trigger='corrective_frequency' then/.test(automationMigration)&&/rule_trigger='pm_overdue' then/.test(automationMigration)&&/rule_trigger='cost_replacement_ratio' then/.test(automationMigration)&&/'automation_rule\.created'/.test(automationMigration)&&/'automation_rule\.updated'/.test(automationMigration));
ok('clear_equipment_flag is manager-only and writes an audit log entry',/create or replace function public\.clear_equipment_flag\(target_asset uuid\)/.test(automationMigration)&&/'asset\.flag_cleared'/.test(automationMigration));
ok('scan_automation_rules evaluates all three trigger types with per-entity failure isolation (one bad row cannot abort the scan) and is service_role-only',/create or replace function public\.scan_automation_rules\(\)/.test(automationMigration)&&(automationMigration.match(/exception when others then/g)||[]).length===3&&/revoke all on function public\.scan_automation_rules\(\) from public,anon,authenticated/.test(automationMigration)&&/grant execute on function public\.scan_automation_rules\(\) to service_role/.test(automationMigration));
ok('scan_automation_rules never re-fires an occurrence already marked success, and flags equipment only when the rule opts in',/existing_status is distinct from 'success'/.test(automationMigration)&&(automationMigration.match(/if rule\.flag_equipment/g)||[]).length>=2);
ok('get_asset_detail is dropped and recreated to surface the new replacement-value/flag fields',/drop function if exists public\.get_asset_detail\(uuid\);/.test(automationMigration)&&/a\.replacement_value,\s*\n\s*a\.flagged_for_review,\s*\n\s*a\.flagged_reason,\s*\n\s*a\.flagged_at/.test(automationMigration));

const runAutomationScanner=src('supabase/functions/run-automation-scanner/index.ts');
ok('Automation scanner Edge Function requires the cron secret and invokes scan_automation_rules',/CRON_SECRET/.test(runAutomationScanner)&&/scan_automation_rules/.test(runAutomationScanner));

const automationService=src('src/services/automation-service.ts');
ok('automation-service exposes rule CRUD, execution history, and equipment flag clearing',/export async function listAutomationRules/.test(automationService)&&/export async function saveAutomationRule/.test(automationService)&&/export async function deleteAutomationRule/.test(automationService)&&/export async function listAutomationExecutions/.test(automationService)&&/export async function clearEquipmentFlag/.test(automationService)&&/save_automation_rule/.test(automationService)&&/clear_equipment_flag/.test(automationService));

const automationScreen=src('app/(app)/automation/index.tsx');
ok('Automation screen supports creating/editing rules per trigger type and shows execution history',/automationTriggers\.map/.test(automationScreen)&&/saveAutomationRule\(/.test(automationScreen)&&/deleteAutomationRule\(/.test(automationScreen)&&/listAutomationExecutions\(\)/.test(automationScreen));

ok('Dashboard quick access links to the Automation engine for organization-wide and gym-scoped manager roles',/\/\(app\)\/automation'/.test(adminDashboardV19));

const assetFormV25=src('src/components/asset-form.tsx');
ok('Equipment form captures an optional replacement value, forwarded to onSubmit',/Replacement value/.test(assetFormV25)&&/replacementValue:replacementValue\.trim\(\)\?Number\(replacementValue\):null/.test(assetFormV25));

const equipmentDetailV25=src('app/(app)/equipment/[id].tsx');
ok('Equipment detail surfaces a flagged-for-review card with a manager-only clear-flag action',/asset\.flagged_for_review/.test(equipmentDetailV25)&&/clearEquipmentFlag\(id\)/.test(equipmentDetailV25)&&/canManage/.test(equipmentDetailV25));

const checklistAssocMigration=src('supabase/migrations/20261203090000_v026_equipment_default_checklists.sql');
ok('asset_checklist_templates is a manager-managed many-to-many join, readable by all org members',/create table public\.asset_checklist_templates\(/.test(checklistAssocMigration)&&/unique\(asset_id,checklist_template_id\)/.test(checklistAssocMigration)&&/create policy asset_checklist_templates_manage on public\.asset_checklist_templates for all to authenticated/.test(checklistAssocMigration)&&/create policy asset_checklist_templates_read on public\.asset_checklist_templates for select to authenticated/.test(checklistAssocMigration));
ok('set_asset_checklist_templates is manager-only, validates template org ownership, and writes an audit log entry',/create or replace function public\.set_asset_checklist_templates\(target_asset uuid,template_ids uuid\[\]\)/.test(checklistAssocMigration)&&/has_org_role\(a\.organization_id,array\['organization_admin','maintenance_manager','gym_manager'\]/.test(checklistAssocMigration)&&/'asset\.checklists_updated'/.test(checklistAssocMigration));
ok('apply_asset_default_checklists snapshots every default checklist item for an asset onto a work order, safely skipping duplicates',/create or replace function public\.apply_asset_default_checklists\(target_work_order uuid,target_asset uuid\)/.test(checklistAssocMigration)&&/on conflict\(work_order_id,source_item_id\) do nothing/.test(checklistAssocMigration));
ok('All three work-order creation paths (request, manual PM generation, scheduled PM generation) apply the asset default checklists',(checklistAssocMigration.match(/perform public\.apply_asset_default_checklists\(/g)||[]).length===3);
ok('transition_work_order still requires the v0.23 offline client_operation_id idempotency guard and no longer gates the required-checklist check behind a single template id',/create or replace function public\.transition_work_order\(target_work_order uuid,target_status public\.work_order_status,notes text default null,client_operation_id text default null\)/.test(checklistAssocMigration)&&/claim_sync_operation\(client_operation_id,'work_order_transition'\)/.test(checklistAssocMigration)&&!/if w\.checklist_template_id is not null then select count\(\*\) into missing_required/.test(checklistAssocMigration));

const checklistServiceV26=src('src/services/checklist-service.ts');
ok('checklist-service exposes get/set default checklist templates for an asset',/export async function getAssetChecklistTemplates/.test(checklistServiceV26)&&/export async function setAssetChecklistTemplates/.test(checklistServiceV26)&&/get_asset_checklist_templates/.test(checklistServiceV26)&&/set_asset_checklist_templates/.test(checklistServiceV26));

const equipmentDetailV26=src('app/(app)/equipment/[id].tsx');
ok('Equipment detail lets managers pick default checklists for the asset and save them',/getAssetChecklistTemplates\(id\)/.test(equipmentDetailV26)&&/setAssetChecklistTemplates\(id, assetTemplates\)/.test(equipmentDetailV26)&&/canManage \?[\s\S]*Default checklists/.test(equipmentDetailV26));

const equipmentDetailV261=src('app/(app)/equipment/[id].tsx');
ok('Equipment detail renders the QR card immediately after the Status card, before the flagged-for-review and Default checklists cards',/Estado' : 'Status'\}<\/Text>\s*<LocalizedBadge value=\{asset\.operational_status\} tone="info" \/>\s*<\/Card>\s*\{!asset\.archived_at && qrUrl \? \(/.test(equipmentDetailV261));

const riskHotfixMigration=src('supabase/migrations/20261203100000_v0261_equipment_risk_ambiguous_column_hotfix.sql');
ok('get_equipment_risk_assessment hotfix qualifies every final-select column with the scored. CTE alias to resolve the 42702 ambiguity against the RETURNS TABLE OUT parameters',/create or replace function public\.get_equipment_risk_assessment\(window_days integer default 30\)/.test(riskHotfixMigration)&&/select scored\.asset_id,scored\.asset_name,scored\.asset_code,scored\.gym_id,scored\.gym_name,scored\.risk_score/.test(riskHotfixMigration)&&/where scored\.risk_score>0/.test(riskHotfixMigration)&&/order by scored\.risk_score desc,scored\.asset_name/.test(riskHotfixMigration));

const checklistsScreenV261=src('app/(app)/checklists/index.tsx');
ok('Checklist template delete confirmation shows any error inline next to the Confirm/Cancel buttons, not only in the far-away top banner, so a blocked deletion is visible without scrolling',/variant="secondary" onPress=\{\(\)=>setConfirm\(''\)\}\/>\{error\?<Text selectable style=\{s\.error\}>\{error\}<\/Text>:null\}<\/>/.test(checklistsScreenV261)&&/onPress=\{\(\)=>\{setError\(''\);setConfirm\(t\.id\)\}\}/.test(checklistsScreenV261));

const costPanelV261=src('src/components/work-order-cost-panel.tsx');
ok('Materials and Use-part-from-inventory are merged into a single Parts & materials section covering both tracked-stock and free-text entry',/Parts & materials/.test(costPanelV261)&&!/Use part from inventory/.test(costPanelV261)&&/label=\{partId\?'Use part from stock':'Add material'\}/.test(costPanelV261));
// Superseded by v0.41 (see below): the v0.26.1 live-preview total silently added whatever was
// currently typed into the labor/material draft fields (e.g. a browsed-but-not-yet-added part) on
// top of the persisted total, which is exactly how a user could see "55" in the Costs & Work Report
// total when only a single "35" labor entry had actually been saved (the real total, matching the
// printed/emailed Work Report). The total now reflects only saved/persisted cost rows.

const v014ServiceV262=src('src/services/v014-service.ts');
ok('Notice type and listNotifications expose entity_type/entity_id so the inbox can deep-link to the related record',/entity_type:string\|null;entity_id:string\|null/.test(v014ServiceV262)&&/entity_type,entity_id/.test(v014ServiceV262));

const inboxV262=src('app/(app)/notifications/inbox.tsx');
ok('Notifications inbox taps navigate to the related work order/asset/preventive plan instead of only marking the notification read',/function entityHref\(/.test(inboxV262)&&/'work_order'/.test(inboxV262)&&/'asset'/.test(inboxV262)&&/'preventive_maintenance_plan'/.test(inboxV262)&&/function open\(n:Notice\)/.test(inboxV262)&&/router\.push\(href as never\)/.test(inboxV262));

const checklistItemSafeDeleteMigration=src('supabase/migrations/20261203120000_v027_checklist_item_safe_delete.sql');
ok('delete_checklist_item_safe guards against deleting a checkpoint with recorded historical answers, matching the existing template-level safe-delete pattern',/create or replace function public\.delete_checklist_item_safe\(target_item uuid\)/.test(checklistItemSafeDeleteMigration)&&/select count\(\*\) into answered_count from public\.checklist_results where checklist_item_id=target_item/.test(checklistItemSafeDeleteMigration)&&/if answered_count>0 then raise exception/.test(checklistItemSafeDeleteMigration)&&/has_org_role\(t\.organization_id,array\['organization_admin','maintenance_manager'\]/.test(checklistItemSafeDeleteMigration));

const v015ServiceV262=src('src/services/v015-service.ts');
ok('deleteTemplateItem calls the safe guarded RPC instead of a direct table delete (fixes 23503 FK violation when a checkpoint has historical answers)',/deleteTemplateItem\(id:string\)\{const\{error\}=await supabase\.rpc\('delete_checklist_item_safe',\{target_item:id\}\)/.test(v015ServiceV262)&&!/checklist_items'\)\.delete\(\)\.eq\('id',id\)/.test(v015ServiceV262));

const checklistsScreenV262=src('app/(app)/checklists/index.tsx');
ok('Checkpoint deletion error (e.g. blocked by historical answers) is rendered inline right under the checkpoint rows, not only in the far-away top banner',/deleteTemplateItem\(i\.id\),pt\?'Eliminado\.':'Deleted\.'\)\}>\u00d7<\/Text><\/View>\)\}\{error\?<Text selectable style=\{s\.error\}>\{error\}<\/Text>:null\}<View style=\{s\.add\}>/.test(checklistsScreenV262));

const equipmentDetailV262=src('app/(app)/equipment/[id].tsx');
ok('Default-checklists selector on Equipment detail uses a modern chip/checkbox control with a selected-count badge instead of plain unicode checkbox text rows',/import \{ Badge, Button, Card, EmptyState, Header, LoadingState, Page \} from '@\/components\/ui';/.test(equipmentDetailV262)&&/s\.chipWrap/.test(equipmentDetailV262)&&/style=\{\[s\.chip, checked && s\.chipOn\]\}/.test(equipmentDetailV262)&&/style=\{\[s\.checkbox, checked && s\.checkboxOn\]\}/.test(equipmentDetailV262)&&/<Badge text=\{pt \? `\$\{assetTemplates\.length\} selecionada\(s\)` : `\$\{assetTemplates\.length\} selected`\} tone="info" \/>/.test(equipmentDetailV262));

const acceptInviteV262=src('app/(auth)/accept-invite.tsx');
ok('Accept-invite screen is fully localized (header, labels, help text, button, and error fallbacks) instead of being hardcoded English regardless of the selected language',/useLanguage/.test(acceptInviteV262)&&/pt=language==='pt-PT'/.test(acceptInviteV262)&&/eyebrow=\{pt\?'BEM-VINDO AO GYMOPS':'WELCOME TO GYMOPS'\}/.test(acceptInviteV262)&&/title=\{pt\?'Defina a sua palavra-passe':'Set your password'\}/.test(acceptInviteV262)&&/label=\{busy\?pt\?'A guardar palavra-passe\u2026':'Saving password\u2026':pt\?'Aceitar convite':'Accept invitation'\}/.test(acceptInviteV262));

const checklistsIndexV262=src('app/(app)/checklists/index.tsx');
ok('Checklist item Required/Optional label and Saved/Deleted/Added success toasts are localized instead of hardcoded English',/\{i\.is_required\?pt\?'Obrigat\u00f3rio':'Required':pt\?'Opcional':'Optional'\}/.test(checklistsIndexV262)&&!/,'Saved'\)/.test(checklistsIndexV262)&&!/,'Deleted'\)/.test(checklistsIndexV262)&&!/,'Added'\)/.test(checklistsIndexV262));

const woDetailV262=src('app/(app)/work-orders/[id].tsx');
ok('Work order status-change Alert error fallback is localized instead of a hardcoded English "Error"',/Alert\.alert\(pt\?'Estado':'Status',e instanceof Error\?e\.message:pt\?'Erro':'Error'\)/.test(woDetailV262));

const v028Migration=src('supabase/migrations/20261203140000_v028_dashboard_smart_assignment_vendor.sql');
ok('v0.28 migration adds per-user dashboard tile preferences with owner-only RLS',/create table public\.user_dashboard_preferences/.test(v028Migration)&&/user_id=auth\.uid\(\)/.test(v028Migration));
ok('v0.28 migration adds technician self-reported availability',/create table public\.technician_availability/.test(v028Migration));
ok('v0.28 migration adds internal/external service-provider fields to assets with a shaped vendor email constraint',/add column service_provider text not null default 'internal'/.test(v028Migration)&&/assets_vendor_email_shape/.test(v028Migration));
ok('v0.28 migration adds a vendor request ledger keyed one-to-one per work order',/create table public\.work_order_vendor_requests/.test(v028Migration)&&/work_order_id uuid not null references public\.work_orders\(id\) on delete cascade/.test(v028Migration)&&/unique\(work_order_id\)/.test(v028Migration));
ok('v0.28 get_asset_detail is dropped and recreated to surface service_provider/external_vendor_email',/drop function if exists public\.get_asset_detail\(uuid\)/.test(v028Migration)&&/a\.service_provider, ?a\.external_vendor_email/.test(v028Migration.replace(/\s+/g,' ')));
ok('v0.28 adds a manager-only RPC to set an asset service provider, validating the vendor e-mail shape',/create or replace function public\.set_asset_service_provider/.test(v028Migration));
ok('v0.28 adds an auto-assignment RPC that routes external-vendor equipment to work_order_vendor_requests and internal equipment to the least-loaded available technician',/create or replace function public\.auto_assign_work_order/.test(v028Migration)&&/a\.service_provider='external'/.test(v028Migration)&&/technician_availability/.test(v028Migration));
ok('v0.28 adds a bulk auto-assign-all RPC isolating per-row failures',/create or replace function public\.auto_assign_all_unassigned_work_orders/.test(v028Migration)&&/exception when others then null/.test(v028Migration));
ok('v0.28 adds a manager-only RPC to mark a vendor request as sent/failed',/create or replace function public\.mark_vendor_request_sent/.test(v028Migration));

const vendorEmailFn=src('supabase/functions/send-vendor-request-email/index.ts');
ok('Vendor request e-mail Edge Function sends via Resend and records the outcome through mark_vendor_request_sent',/RESEND_API_KEY/.test(vendorEmailFn)&&/mark_vendor_request_sent/.test(vendorEmailFn));

const dashboardTilesDomain=src('src/domain/dashboard-tiles.ts');
ok('Dashboard tile domain module exposes a stable id registry, bilingual labels, and pure reorder/sort helpers',/export type DashboardTileId/.test(dashboardTilesDomain)&&/export const DASHBOARD_TILE_LABELS/.test(dashboardTilesDomain)&&/export function sortByTileOrder/.test(dashboardTilesDomain)&&/export function moveTile/.test(dashboardTilesDomain));

const dashboardPrefsService=src('src/services/dashboard-preferences-service.ts');
ok('Dashboard preferences service exposes get/save helpers backed by user_dashboard_preferences',/export async function getDashboardPreferences/.test(dashboardPrefsService)&&/export async function saveDashboardPreferences/.test(dashboardPrefsService)&&/user_dashboard_preferences/.test(dashboardPrefsService));

const techAvailabilityService=src('src/services/technician-availability-service.ts');
ok('Technician availability service exposes self-service get/set helpers',/export async function getMyAvailability/.test(techAvailabilityService)&&/export async function setMyAvailability/.test(techAvailabilityService));

const aiAssignmentService=src('src/services/ai-assignment-service.ts');
ok('AI assignment service exposes single/bulk auto-assign plus vendor request read and resend helpers',/export async function autoAssignWorkOrder/.test(aiAssignmentService)&&/export async function autoAssignAllUnassignedWorkOrders/.test(aiAssignmentService)&&/export async function getVendorRequest/.test(aiAssignmentService)&&/export async function sendVendorRequestEmail/.test(aiAssignmentService));

const assetServiceV028=src('src/services/asset-service.ts');
ok('Asset service exposes setAssetServiceProvider and forwards service provider fields on create',/export async function setAssetServiceProvider/.test(assetServiceV028)&&/serviceProvider\?:'internal'\|'external'/.test(assetServiceV028));

const equipmentNewV028=src('app/(app)/equipment/new.tsx');
ok('Equipment creation screen captures internal/external service type and a vendor e-mail when external',/serviceProvider/.test(equipmentNewV028)&&/vendorEmail/.test(equipmentNewV028)&&/External vendor/.test(equipmentNewV028));

const equipmentDetailV028=src('app/(app)/equipment/[id].tsx');
ok('Equipment detail lets managers change the service provider for existing equipment via setAssetServiceProvider',/setAssetServiceProvider/.test(equipmentDetailV028)&&/saveServiceProvider/.test(equipmentDetailV028));

const dashboardComponentV028=src('src/components/admin-dashboard.tsx');
ok('Admin dashboard metrics/links carry stable DashboardTileId ids and apply saved order/visibility preferences',/DashboardTileId/.test(dashboardComponentV028)&&/sortByTileOrder/.test(dashboardComponentV028)&&/hiddenTiles\.includes/.test(dashboardComponentV028));
ok('Admin dashboard offers a Customize mode with per-tile Up/Down reorder controls persisted via saveDashboardPreferences',/customizing/.test(dashboardComponentV028)&&/moveTile/.test(dashboardComponentV028)&&/saveDashboardPreferences/.test(dashboardComponentV028));

const profileIndexV028=src('app/(app)/profile/index.tsx');
ok('Profile screen exposes per-tile dashboard visibility toggles, role-gated consistent with the dashboard',/DASHBOARD_TILE_LABELS/.test(profileIndexV028)&&/toggleTile/.test(profileIndexV028)&&/<Switch/.test(profileIndexV028));

const workOrderDetailV028=src('app/(app)/work-orders/[id].tsx');
ok('Work order detail offers a manager-only AI auto-assign action plus vendor request status with a resend action',/autoAssignWorkOrder/.test(workOrderDetailV028)&&/getVendorRequest/.test(workOrderDetailV028)&&/sendVendorRequestEmail/.test(workOrderDetailV028));

const workOrdersIndexV028=src('app/(app)/work-orders/index.tsx');
ok('Work orders list offers a manager-only bulk Auto-assign all (AI) action',/autoAssignAllUnassignedWorkOrders/.test(workOrdersIndexV028)&&/bulkAutoAssign/.test(workOrdersIndexV028));

const technicianHomeV028=src('app/(app)/technician/index.tsx');
ok('Technician home exposes a self-service availability toggle for AI auto-assignment',/getMyAvailability/.test(technicianHomeV028)&&/setMyAvailability/.test(technicianHomeV028)&&/<Switch/.test(technicianHomeV028));

const v029Migration=src('supabase/migrations/20261204090000_v029_profile_rate_and_work_report.sql');
ok('v0.29 migration adds a technician hourly rate column to profiles',/alter table public\.profiles add column if not exists hourly_rate numeric/.test(v029Migration));
ok('v0.29 migration drops and recreates update_my_profile/get_my_profile to carry the new hourly rate parameter/column',/drop function if exists public\.update_my_profile\(text,text,text,text\)/.test(v029Migration)&&/new_hourly_rate numeric default null/.test(v029Migration)&&/drop function if exists public\.get_my_profile\(\)/.test(v029Migration)&&/hourly_rate numeric,org_plan_tier text\)/.test(v029Migration));
ok('v0.29 migration adds an organization plan_tier column (foundation for subscription-gated features) and surfaces it via get_my_profile',/alter table public\.organizations add column if not exists plan_tier text not null default 'gold' check\(plan_tier in \('free','premium','gold'\)\)/.test(v029Migration)&&/o\.plan_tier\s*\n\s*from public\.profiles/.test(v029Migration));

const profileServiceV029=src('src/services/profile-service.ts');
ok('Profile service type/update carry the technician hourly rate end to end',/hourly_rate:number\|null/.test(profileServiceV029)&&/hourlyRate\?:number\|null/.test(profileServiceV029)&&/new_hourly_rate:input\.hourlyRate/.test(profileServiceV029));

const profileIndexV029=src('app/(app)/profile/index.tsx');
ok('Profile screen hides the Dashboard personalization card from technicians and exposes an hourly rate field for them',/isTechnician\?null:<Card>/.test(profileIndexV029)&&/isTechnician\?<>/.test(profileIndexV029)&&/copy\.hourlyRate/.test(profileIndexV029));

const costPanelV029=src('src/components/work-order-cost-panel.tsx');
ok('Work order cost panel pre-fills the labor hourly rate from the technician profile and exposes an imperative handle to auto-send the work report',/setRate\(r=>r\|\|\(p\.hourly_rate/.test(costPanelV029)&&/WorkOrderCostPanelHandle/.test(costPanelV029)&&/useImperativeHandle\(ref,\(\)=>\(\{sendReportIfNeeded/.test(costPanelV029));
ok('Work order cost panel asks for confirmation before re-sending an already-sent work report',/reportSent/.test(costPanelV029)&&/confirmResend/.test(costPanelV029)&&/already been sent/.test(costPanelV029));

const workOrderDetailV029=src('app/(app)/work-orders/[id].tsx');
ok('Completing a work order auto-sends the work report if it was not already sent',/costPanelRef\.current\?\.sendReportIfNeeded\(\)/.test(workOrderDetailV029)&&/onPress={completeWork}/.test(workOrderDetailV029));

const marketingIndexV029=src('marketing/index.html');
ok('Marketing page includes an illustrative hero image',/class="hero-image"/.test(marketingIndexV029)&&/<svg/.test(marketingIndexV029));

const marketingIndexV030=src('marketing/index.html');
ok('Marketing hero image is an absolutely-positioned background layer behind the hero text, not a block below it',/\.hero\{position:relative/.test(marketingIndexV030)&&/\.hero-image\{position:absolute;inset:0;z-index:0/.test(marketingIndexV030)&&/\.hero \.wrap\{position:relative;z-index:1;\}/.test(marketingIndexV030));

const workReportServiceV030=src('src/services/work-report-service.ts');
ok('sendWorkReport unwraps the Edge Function error body instead of surfacing the generic non-2xx message',/if\(error\)\{let detail:any=null;try\{detail=await error\.context\?\.json\?\.\(\)\}catch\{\};throw new Error\(detail\?\.error\|\|error\.message\|\|'Unable to send work report'\)\}/.test(workReportServiceV030));
ok('printWorkReport uses the GymOps brand palette (not plain ink-only styling)',/--brand:#0E8F69;--brand-dark:#087A55;--brand-soft:#DDF7EC/.test(workReportServiceV030)&&/class="band"/.test(workReportServiceV030));

const sendWorkReportFnV030=src('supabase/functions/send-work-report/index.ts');
ok('send-work-report Edge Function brands the PDF title/total and the e-mail HTML with GymOps colors',/brand=rgb\(\.055,\.561,\.412\)/.test(sendWorkReportFnV030)&&/#087A55/.test(sendWorkReportFnV030)&&/GYMOPS/.test(sendWorkReportFnV030));

const dashboardTilesV030=src('src/domain/dashboard-tiles.ts');
ok('Dashboard tiles carry a minimum-plan map and a planAllowsTile helper for subscription gating',/export type PlanTier = 'free' \| 'premium' \| 'gold'/.test(dashboardTilesV030)&&/DASHBOARD_TILE_MIN_PLAN/.test(dashboardTilesV030)&&/export function planAllowsTile/.test(dashboardTilesV030));

const profileScreenV030=src('app/(app)/profile/index.tsx');
ok('Profile screen gates visible dashboard tiles by org plan and shows an admin-only read-only Subscription field',/planAllowsTile\(orgPlan,id\)/.test(profileScreenV030)&&/isOrgAdmin\?<><Text style=\{s\.label\}>\{copy\.subscription\}/.test(profileScreenV030));

const adminDashboardV030=src('src/components/admin-dashboard.tsx');
ok('Admin dashboard gates metrics/links by the org plan tier in addition to role',/planAllowsTile\(orgPlan,m\.id\)/.test(adminDashboardV030)&&/planAllowsTile\(orgPlan,l\.id\)/.test(adminDashboardV030));

const workOrderDetailV0301=src('app/(app)/work-orders/[id].tsx');
ok('Work order detail derives a locked flag once the WO is completed/cancelled and gates checklist, photos and cost-panel edits by it',/const locked=\['completed','cancelled'\]\.includes\(item\.status\)/.test(workOrderDetailV0301)&&/assignedTech&&!locked&&checklist\.map/.test(workOrderDetailV0301)&&/canEdit=\{assignedTech&&!locked\}/.test(workOrderDetailV0301)&&/assignedTech&&!locked\?<><Button label=\{photoBusy/.test(workOrderDetailV0301));
ok('Work order detail shows a locked-state notice to the technician and a manager-only Reopen control calling reopenWorkOrder',/reopenWorkOrder\}from '@\/services\/wo-correctness-service'/.test(workOrderDetailV0301)&&/assignedTech&&locked\?<Card>/.test(workOrderDetailV0301)&&/manager&&locked\?<Card>/.test(workOrderDetailV0301)&&/onPress=\{reopen\}/.test(workOrderDetailV0301));

const woLockMigration=src('supabase/migrations/20261207090000_v030_wo_lock_after_completion.sql');
ok('v0.30.1 migration blocks checklist answers once the work order is completed/cancelled',/complete_checklist_item\(target_work_order uuid,target_item uuid,value jsonb,client_operation_id text default null\)/.test(woLockMigration)&&/if w\.status in \('completed','cancelled'\) then raise exception 'This work order is locked\. Ask an admin to reopen it to make changes\.';end if;/.test(woLockMigration));
ok('v0.30.1 migration re-gates work_order_costs insert/update/delete RLS policies to require the WO not be completed/cancelled',/drop policy if exists costs_insert on public\.work_order_costs/.test(woLockMigration)&&/create policy costs_insert on public\.work_order_costs for insert to authenticated with check\(created_by=auth\.uid\(\) and public\.is_work_order_assignee\(work_order_id\) and exists\(select 1 from public\.work_orders w where w\.id=work_order_costs\.work_order_id and w\.status not in \('completed','cancelled'\)\)\)/.test(woLockMigration));
ok('v0.30.1 migration blocks new evidence photos once the work order is completed/cancelled',/create or replace function public\.add_work_order_photo/.test(woLockMigration)&&(woLockMigration.match(/if w\.status in \('completed','cancelled'\) then raise exception 'This work order is locked\. Ask an admin to reopen it to make changes\.';end if;/g)||[]).length>=3);
ok('v0.30.1 migration blocks part consumption once the work order is completed/cancelled',/create or replace function public\.consume_part_for_work_order/.test(woLockMigration));

const marketingIndexV0301=src('marketing/index.html');
ok('Marketing page header exposes a login entry point (user icon) for existing-account users, visible in both languages',/class="login-icon" href="http:\/\/localhost:8081\/sign-in"[^>]*data-pt/.test(marketingIndexV0301)&&/class="login-icon" href="http:\/\/localhost:8081\/sign-in"[^>]*data-en/.test(marketingIndexV0301));

const signInV0302=src('app/(auth)/sign-in.tsx');
ok('Sign-in screen offers a way back to the marketing site via browser history (falls back to the app home if there is no history)',/function backToSite\(\)\{if\(typeof window!=='undefined'&&window\.history\.length>1\)\{window\.history\.back\(\)\}else\{router\.replace\('\/'\)\}\}/.test(signInV0302)&&/onPress=\{backToSite\}/.test(signInV0302)&&/t\('backToSite'\)/.test(signInV0302));
const catalogV0302=src('src/i18n/catalog.ts');
ok('Translation catalog has a backToSite key in both languages',/backToSite:'/.test(catalogV0302)&&(catalogV0302.match(/backToSite:'/g)||[]).length>=2);

const ownerMigrationV031=src('supabase/migrations/20261215090000_v031_platform_owner_backoffice.sql');
ok('v0.31 migration adds a manually-set is_platform_owner flag to profiles plus a security-definer check function',/alter table public\.profiles add column if not exists is_platform_owner boolean not null default false/.test(ownerMigrationV031)&&/create or replace function public\.am_i_platform_owner\(\)/.test(ownerMigrationV031)&&/select coalesce\(\(select p\.is_platform_owner from public\.profiles p where p\.id=auth\.uid\(\)\),false\)/.test(ownerMigrationV031));
ok('v0.31 migration drops and recreates get_my_profile to also surface is_platform_owner',/drop function if exists public\.get_my_profile\(\)/.test(ownerMigrationV031)&&/returns table\(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public\.membership_role,organization_name text,status public\.record_status,fiscal_number text,hourly_rate numeric,org_plan_tier text,is_platform_owner boolean\)/.test(ownerMigrationV031));
ok('v0.31 migration adds an owner-only cross-org list RPC and a plan-tier update RPC, both gated by am_i_platform_owner',/create or replace function public\.list_organizations_for_owner\(\)/.test(ownerMigrationV031)&&/create or replace function public\.set_organization_plan_tier\(target_org uuid,new_plan_tier text\)/.test(ownerMigrationV031)&&(ownerMigrationV031.match(/if not public\.am_i_platform_owner\(\) then raise exception 'Not authorized'; end if;/g)||[]).length>=2);

const ownerServiceV031=src('src/services/owner-service.ts');
ok('Owner service wraps the list_organizations_for_owner and set_organization_plan_tier RPCs',/supabase\.rpc\('list_organizations_for_owner'\)/.test(ownerServiceV031)&&/supabase\.rpc\('set_organization_plan_tier',\{target_org:targetOrg,new_plan_tier:newPlanTier\}\)/.test(ownerServiceV031));

const ownerScreenV031=src('app/(app)/owner/index.tsx');
ok('Owner screen lists organizations with gym/member/work-order counts and lets the owner change plan tier',/listOrganizationsForOwner/.test(ownerScreenV031)&&/setOrganizationPlanTier\(org\.id,tier\)/.test(ownerScreenV031)&&/TIERS\.map\(tier=>/.test(ownerScreenV031));

const profileScreenV031=src('app/(app)/profile/index.tsx');
ok('Profile screen exposes an owner-only entry point into the Owner area, gated by profile.is_platform_owner',/profile\?\.is_platform_owner\?<Card>/.test(profileScreenV031)&&/router\.push\('\/\(app\)\/owner' as never\)/.test(profileScreenV031));

const profileServiceV031=src('src/services/profile-service.ts');
ok('MyProfile type carries is_platform_owner so the client can gate the Owner area entry point',/is_platform_owner:boolean/.test(profileServiceV031));

const appJsonV031=src('app.json');
ok('app.json configures a GitHub Pages subpath baseUrl and SPA (single) web output for static hosting',/"baseUrl": "\/gymops\/app"/.test(appJsonV031)&&/"output": "single"/.test(appJsonV031));

const packageJsonV031=src('package.json');
ok('package.json adds an export:web script to build the static web bundle for GitHub Pages',/"export:web": "expo export --platform web --output-dir dist\/app"/.test(packageJsonV031));

const deployPagesWorkflowV031=src('.github/workflows/deploy-pages.yml');
ok('A GitHub Actions workflow builds the quality gate + web export + marketing page and deploys them together to GitHub Pages',/npx expo export --platform web --output-dir dist\/app/.test(deployPagesWorkflowV031)&&/cp marketing\/index\.html dist\/index\.html/.test(deployPagesWorkflowV031)&&/actions\/deploy-pages@v4/.test(deployPagesWorkflowV031));
ok('The Pages deploy workflow copies index.html to 404.html under the app export so client-side deep links do not 404 on GitHub Pages',/cp dist\/app\/index\.html dist\/app\/404\.html/.test(deployPagesWorkflowV031));

const marketingIndexV031=src('marketing/index.html');
ok('Marketing page resolves the login link at runtime: localhost:8081 for local file:// dev, a relative app/sign-in path once hosted',/var href = location\.protocol === 'file:' \? 'http:\/\/localhost:8081\/sign-in' : 'app\/sign-in'/.test(marketingIndexV031)&&/id="login-link-pt"/.test(marketingIndexV031)&&/id="login-link-en"/.test(marketingIndexV031));
ok('Marketing page\'s Free plan "Start for free" buttons resolve to the sign-up page at runtime, same localhost-vs-hosted pattern as the header login link',/var signupHref = location\.protocol === 'file:' \? 'http:\/\/localhost:8081\/sign-up' : 'app\/sign-up'/.test(marketingIndexV031)&&/id="signup-link-pt"/.test(marketingIndexV031)&&/id="signup-link-en"/.test(marketingIndexV031));

const ownerMigrationV032=src('supabase/migrations/20261216090000_v032_owner_support_access.sql');
ok('v0.32 migration adds granted_by_owner on memberships and active_membership_id on profiles, so owner support sessions use real, taggable membership rows',/alter table public\.memberships add column if not exists granted_by_owner boolean not null default false/.test(ownerMigrationV032)&&/alter table public\.profiles add column if not exists active_membership_id uuid references public\.memberships\(id\) on delete set null/.test(ownerMigrationV032));
ok('get_my_active_membership prefers the explicitly-selected active_membership_id over the old arbitrary order-by-id pick',/select p\.active_membership_id into selected from public\.profiles p where p\.id=auth\.uid\(\)/.test(ownerMigrationV032)&&/if selected is not null and exists\(select 1 from public\.memberships m where m\.id=selected and m\.user_id=auth\.uid\(\) and m\.status='active'\) then/.test(ownerMigrationV032));
ok('get_my_profile delegates org/role resolution to get_my_active_membership and surfaces is_owner_support_session from granted_by_owner',/returns table\(id uuid,email text,full_name text,phone_country_code text,phone text,preferred_language text,role public\.membership_role,organization_name text,status public\.record_status,fiscal_number text,hourly_rate numeric,org_plan_tier text,is_platform_owner boolean,is_owner_support_session boolean\)/.test(ownerMigrationV032)&&/left join public\.get_my_active_membership\(\) am on true/.test(ownerMigrationV032)&&/coalesce\(m\.granted_by_owner,false\)/.test(ownerMigrationV032));
ok('list_organizations_for_owner excludes owner-granted support memberships from member_count',/and not m\.granted_by_owner\)/.test(ownerMigrationV032));
ok('owner_create_organization is owner-gated and creates an org+first gym without making the owner a member',/create or replace function public\.owner_create_organization\(organization_name text,gym_name text,organization_timezone text default 'Europe\/Lisbon',organization_language text default 'pt-PT'\)/.test(ownerMigrationV032)&&/if not public\.am_i_platform_owner\(\) then raise exception 'Not authorized'; end if;/.test(ownerMigrationV032)&&!/insert into public\.memberships\(organization_id,user_id,role,status\) values\(org_id,auth\.uid\(\)/.test(ownerMigrationV032));
ok('owner_enter_organization grants (idempotently) a tagged organization_admin membership, switches active context, and audit-logs entry',/create or replace function public\.owner_enter_organization\(target_org uuid\)/.test(ownerMigrationV032)&&/values\(target_org,auth\.uid\(\),'organization_admin','active',true\)/.test(ownerMigrationV032)&&/update public\.profiles set active_membership_id=mid where id=auth\.uid\(\)/.test(ownerMigrationV032)&&/'owner\.entered_organization'/.test(ownerMigrationV032));
ok('owner_exit_support_session clears active context and only deletes the membership (and audit-logs) if it was owner-granted',/create or replace function public\.owner_exit_support_session\(\)/.test(ownerMigrationV032)&&/update public\.profiles set active_membership_id=null where id=auth\.uid\(\)/.test(ownerMigrationV032)&&/delete from public\.memberships where id=mid and granted_by_owner=true/.test(ownerMigrationV032)&&/'owner\.exited_organization'/.test(ownerMigrationV032));
ok('complete_organization_invitation keeps blocking organization_admin invites for everyone except the platform owner, who can seed a new client\'s first admin',/if invited_role='organization_admin' and not public\.am_i_platform_owner\(\) then raise exception 'Organization Admin cannot be assigned through invitation';end if;/.test(ownerMigrationV032));

const ownerServiceV032=src('src/services/owner-service.ts');
ok('Owner service exposes create/enter/exit helpers for client support sessions',/export async function ownerCreateOrganization/.test(ownerServiceV032)&&/supabase\.rpc\('owner_create_organization'/.test(ownerServiceV032)&&/export async function ownerEnterOrganization/.test(ownerServiceV032)&&/supabase\.rpc\('owner_enter_organization',\{target_org:targetOrg\}\)/.test(ownerServiceV032)&&/export async function ownerExitSupportSession/.test(ownerServiceV032)&&/supabase\.rpc\('owner_exit_support_session'\)/.test(ownerServiceV032));

const ownerScreenV032=src('app/(app)/owner/index.tsx');
ok('Owner screen supports creating a new client organization inline',/ownerCreateOrganization\(\{organizationName:newOrgName,gymName:newGymName\}\)/.test(ownerScreenV032)&&/newOrgName\.trim\(\)\.length<2\|\|newGymName\.trim\(\)\.length<2/.test(ownerScreenV032));
ok('Owner screen lets the owner enter a client organization and navigates to its dashboard',/ownerEnterOrganization\(org\.id\)/.test(ownerScreenV032)&&/router\.replace\('\/\(app\)\/dashboard'\)/.test(ownerScreenV032));

const profileServiceV032=src('src/services/profile-service.ts');
ok('MyProfile type carries is_owner_support_session for the support-mode banner',/is_owner_support_session:boolean\}/.test(profileServiceV032));

const profileScreenV032=src('app/(app)/profile/index.tsx');
ok('Profile screen shows a support-mode banner with an exit action when acting inside a client org',/profile\?\.is_owner_support_session\?<Card>/.test(profileScreenV032)&&/ownerExitSupportSession\(\)/.test(profileScreenV032)&&/router\.replace\('\/\(app\)\/owner' as never\)/.test(profileScreenV032));

const profileAvatarV032=src('src/components/profile-avatar.tsx');
ok('Profile avatar renders a distinct color while an owner support session is active',/getMyProfile\(\)\.then\(p=>setSupportMode\(p\.is_owner_support_session\)\)/.test(profileAvatarV032)&&/supportMode&&s\.avatarSupport/.test(profileAvatarV032));

const freePlanMigrationV033=src('supabase/migrations/20261216100000_v033_new_org_defaults_to_free_plan.sql');
ok('v0.33 migration makes new organizations default to the free plan tier instead of gold, since no contract is agreed yet at self-registration',/alter table public\.organizations alter column plan_tier set default 'free'/.test(freePlanMigrationV033));

const onboardingScreenV033=src('app/onboarding.tsx');
ok('Onboarding screen tells the client their workspace starts on the Free plan pending a confirmed contract',/starts on the Free plan/.test(onboardingScreenV033));

const orgCleanupMigrationV034=src('supabase/migrations/20261216120000_v034_owner_org_cleanup_and_user_move.sql');
ok('v0.34 migration adds an FK-free platform_owner_audit_logs table so deleted organizations still leave an audit trail',/create table if not exists public\.platform_owner_audit_logs \(\s*id uuid primary key default gen_random_uuid\(\),\s*organization_id uuid not null,\s*organization_name text not null,/.test(orgCleanupMigrationV034)&&/using \(public\.am_i_platform_owner\(\)\)/.test(orgCleanupMigrationV034));
ok('owner_list_organization_members and owner_list_organization_gyms are owner-gated read helpers for the move-user UI',/create or replace function public\.owner_list_organization_members\(target_org uuid\)/.test(orgCleanupMigrationV034)&&/create or replace function public\.owner_list_organization_gyms\(target_org uuid\)/.test(orgCleanupMigrationV034)&&(orgCleanupMigrationV034.match(/if not public\.am_i_platform_owner\(\) then raise exception 'Not authorized'; end if;/g)||[]).length>=4);
ok('owner_move_user_to_organization deletes the source membership, inserts a new one in the destination org with the chosen role/gyms, and audit-logs the move',/create or replace function public\.owner_move_user_to_organization\(target_membership_id uuid,destination_org_id uuid,new_role public\.membership_role,destination_gym_ids uuid\[\] default null\)/.test(orgCleanupMigrationV034)&&/delete from public\.memberships where id=target_membership_id/.test(orgCleanupMigrationV034)&&/insert into public\.memberships\(organization_id,user_id,role,status\) values\(destination_org_id,src_user_id,new_role,'active'\) returning id into new_membership_id/.test(orgCleanupMigrationV034)&&/'user\.moved_to_organization_by_owner'/.test(orgCleanupMigrationV034));
ok('owner_move_user_to_organization validates that any destination_gym_ids actually belong to the destination organization',/where not exists\(select 1 from public\.gyms g where g\.id=gid and g\.organization_id=destination_org_id\)/.test(orgCleanupMigrationV034)&&/raise exception 'One or more gyms do not belong to the destination organization'/.test(orgCleanupMigrationV034));
ok('owner_delete_organization refuses to delete organizations that still have active members or any other business data (generic organization_id table scan), only deleting its skeleton (areas, gyms) and organization row once clear',/raise exception 'Organization still has active members\. Move them to another organization first\.'/.test(orgCleanupMigrationV034)&&/column_name='organization_id'/.test(orgCleanupMigrationV034)&&/table_name not in \('organizations','memberships','gyms','areas','audit_logs','platform_owner_audit_logs'\)/.test(orgCleanupMigrationV034)&&/delete from public\.areas where organization_id=target_org_id/.test(orgCleanupMigrationV034)&&/delete from public\.gyms where organization_id=target_org_id/.test(orgCleanupMigrationV034)&&/delete from public\.organizations where id=target_org_id/.test(orgCleanupMigrationV034));

const ownerServiceV034=src('src/services/owner-service.ts');
ok('Owner service exposes member listing, gym listing, move-user and delete-organization helpers',/export async function ownerListOrganizationMembers/.test(ownerServiceV034)&&/export async function ownerListOrganizationGyms/.test(ownerServiceV034)&&/export async function ownerMoveUserToOrganization/.test(ownerServiceV034)&&/supabase\.rpc\('owner_move_user_to_organization'/.test(ownerServiceV034)&&/export async function ownerDeleteOrganization/.test(ownerServiceV034));

const ownerScreenV034=src('app/(app)/owner/index.tsx');
ok('Owner screen lets the owner view an organization\'s members and move one to another organization with a role (and optional gym scoping)',/ownerListOrganizationMembers\(org\.id\)/.test(ownerScreenV034)&&/ownerMoveUserToOrganization\(\{membershipId:movingMembershipId,destinationOrgId:moveDestOrgId,newRole:moveRole,destinationGymIds:roleNeedsGyms\(moveRole\)\?moveGymIds:undefined\}\)/.test(ownerScreenV034));

const activeMembershipScopeV035=src('supabase/migrations/20261216130000_v035_scope_access_to_active_membership.sql');
ok('v0.35 migration scopes is_org_member/can_access_gym/has_org_role to the caller\'s single active membership (via get_my_active_membership) instead of any active membership row, preventing cross-tenant data leakage for accounts with more than one active membership (e.g. an owner support session on top of a real org membership)',/select exists\(select 1 from public\.get_my_active_membership\(\) am where am\.organization_id=org\)/.test(activeMembershipScopeV035)&&/select exists\(\s*select 1 from public\.get_my_active_membership\(\) am\s*where am\.organization_id=org\s*and \(am\.role in \('organization_admin','maintenance_manager'\)\s*or exists\(select 1 from public\.membership_gyms mg where mg\.membership_id=am\.membership_id and mg\.gym_id=gym\)\)\s*\)/.test(activeMembershipScopeV035)&&/select exists\(select 1 from public\.get_my_active_membership\(\) am where am\.organization_id=org and am\.role=any\(allowed_roles\)\)/.test(activeMembershipScopeV035));

const hideOwnerMembershipV036=src('supabase/migrations/20261216140000_v036_hide_owner_support_membership_from_user_lists.sql');
ok('v0.36 migration excludes owner support-session memberships (granted_by_owner) from the in-app Users list, so the owner never appears as a regular team member in a client org',/create or replace function public\.list_organization_members\(\)/.test(hideOwnerMembershipV036)&&/where public\.has_org_role\(m\.organization_id,array\['organization_admin'\]::public\.membership_role\[\]\)\s*and not m\.granted_by_owner/.test(hideOwnerMembershipV036));
ok('v0.36 migration excludes owner support-session memberships from the Owner area\'s member list too',/create or replace function public\.owner_list_organization_members\(target_org uuid\)/.test(hideOwnerMembershipV036)&&/where m\.organization_id=target_org and not m\.granted_by_owner/.test(hideOwnerMembershipV036));
ok('v0.36 migration refuses to move an owner support-session membership - it must be exited, not moved, since it is not a real user',/select m\.user_id,m\.organization_id,m\.granted_by_owner into src_user_id,src_org_id,src_granted_by_owner/.test(hideOwnerMembershipV036)&&/if src_granted_by_owner then raise exception 'This is a platform-owner support session, not a real user\. Exit the support session instead of moving it\.'; end if;/.test(hideOwnerMembershipV036));
ok('v0.36 migration ignores owner support-session memberships when deciding whether an organization still "has active members", and cleans them up automatically on deletion',/where organization_id=target_org_id and not granted_by_owner\) then\s*raise exception 'Organization still has active members\. Move them to another organization first\.'/.test(hideOwnerMembershipV036)&&/delete from public\.memberships where organization_id=target_org_id and granted_by_owner;/.test(hideOwnerMembershipV036));

const softDeleteOrgsV037=src('supabase/migrations/20261216150000_v037_soft_delete_and_restore_organizations.sql');
ok('v0.37 migration adds deleted_at/deleted_by columns to organizations instead of ever hard-deleting the row',/alter table public\.organizations add column if not exists deleted_at timestamptz;/.test(softDeleteOrgsV037)&&/alter table public\.organizations add column if not exists deleted_by uuid references auth\.users\(id\);/.test(softDeleteOrgsV037));
ok('v0.37 migration hides soft-deleted organizations from the main owner list and blocks entering a deleted organization',/create or replace function public\.list_organizations_for_owner\(\)/.test(softDeleteOrgsV037)&&/where o\.deleted_at is null/.test(softDeleteOrgsV037)&&/create or replace function public\.owner_enter_organization\(target_org uuid\)/.test(softDeleteOrgsV037)&&/where id=target_org and deleted_at is null/.test(softDeleteOrgsV037));
ok('v0.37 owner_delete_organization requires a confirm_name argument matching the organization name exactly, still refuses deletion while any member or business data exists, and only soft-deletes (no physical delete of organizations/gyms/areas rows)',/create or replace function public\.owner_delete_organization\(target_org_id uuid,confirm_name text\)/.test(softDeleteOrgsV037)&&/if trim\(coalesce\(confirm_name,''\)\)<>org_name then raise exception 'Confirmation name does not match the organization name'; end if;/.test(softDeleteOrgsV037)&&/raise exception 'Organization still has active members\. Move them to another organization first\.'/.test(softDeleteOrgsV037)&&/update public\.organizations set deleted_at=now\(\),deleted_by=auth\.uid\(\) where id=target_org_id;/.test(softDeleteOrgsV037)&&!/delete from public\.organizations where id=target_org_id/.test(softDeleteOrgsV037)&&!/delete from public\.gyms where organization_id=target_org_id/.test(softDeleteOrgsV037));
ok('v0.37 migration retires the old single-argument owner_delete_organization so the unguarded hard-delete signature cannot still be called',/drop function if exists public\.owner_delete_organization\(uuid\);/.test(softDeleteOrgsV037));
ok('v0.37 migration adds owner_list_deleted_organizations and owner_restore_organization so every soft-deleted organization can be reviewed and fully recovered',/create or replace function public\.owner_list_deleted_organizations\(\)/.test(softDeleteOrgsV037)&&/where o\.deleted_at is not null/.test(softDeleteOrgsV037)&&/create or replace function public\.owner_restore_organization\(target_org_id uuid\)/.test(softDeleteOrgsV037)&&/update public\.organizations set deleted_at=null,deleted_by=null where id=target_org_id;/.test(softDeleteOrgsV037));

const ownerServiceV037=src('src/services/owner-service.ts');
ok('Owner service sends the typed confirmation name with owner_delete_organization and exposes list/restore helpers for deleted organizations',/export async function ownerDeleteOrganization\(targetOrg:string,confirmName:string\)/.test(ownerServiceV037)&&/supabase\.rpc\('owner_delete_organization',\{target_org_id:targetOrg,confirm_name:confirmName\}\)/.test(ownerServiceV037)&&/export async function ownerListDeletedOrganizations/.test(ownerServiceV037)&&/export async function ownerRestoreOrganization/.test(ownerServiceV037));

const ownerScreenV037=src('app/(app)/owner/index.tsx');
ok('Owner screen no longer uses the Alert API (a no-op on web) for the destructive delete-organization confirmation, using an inline type-to-confirm panel instead',!/\bAlert\b/.test(ownerScreenV037));
ok('Owner screen requires typing the exact organization name before the destructive delete button is enabled',/deleteConfirmText\.trim\(\)!==org\.name/.test(ownerScreenV037)&&/ownerDeleteOrganization\(org\.id,deleteConfirmText\.trim\(\)\)/.test(ownerScreenV037));
ok('Owner screen has a Deleted organizations section listing soft-deleted orgs with a Restore action',/ownerListDeletedOrganizations/.test(ownerScreenV037)&&/restoreOrganization\(d\)/.test(ownerScreenV037)&&/Organiza(c|\u00e7)(a|\u00e3)o(e|\u00f5)?s eliminadas|Deleted organizations/.test(ownerScreenV037));

const checklistsScreenV037=src('app/(app)/checklists/index.tsx');
ok('Checklist required/optional toggle is a clearly interactive pill-style switch (not plain text), with a distinct on/off visual state',/accessibilityRole="switch"/.test(checklistsScreenV037)&&/requiredToggleOn/.test(checklistsScreenV037)&&/requiredToggleOff/.test(checklistsScreenV037));
ok('Checklist create-form adds spacing between its inputs and the create button',/createForm:\{gap:spacing\.md\}/.test(checklistsScreenV037)&&/<View style=\{s\.createForm\}>/.test(checklistsScreenV037));

const publicUrlLib=src('src/lib/public-url.ts');
ok('getPublicReportUrl builds QR/report links through the configured Expo Router baseUrl (e.g. GitHub Pages "/gymops/app" subpath) instead of raw window.location.origin, so scanning a printed QR code never 404s',/Constants\.expoConfig\?\.experiments\?\.baseUrl/.test(publicUrlLib)&&/export function getPublicReportUrl/.test(publicUrlLib));
const equipmentDetailV38=src('app/(app)/equipment/[id].tsx');
ok('Equipment detail QR uses getPublicReportUrl instead of a bare window.location.origin concatenation',/getPublicReportUrl\(q\.public_token\)/.test(equipmentDetailV38)&&!/\$\{window\.location\.origin\}\/report\//.test(equipmentDetailV38));
const printQrsV38=src('app/(app)/equipment/print-qrs.tsx');
ok('Bulk print-QRs screen uses getPublicReportUrl instead of a bare window.location.origin concatenation',/getPublicReportUrl\(x\.public_token\)/.test(printQrsV38)&&!/\$\{window\.location\.origin\}\/report\//.test(printQrsV38));

const partTxMigrationV38=src('supabase/migrations/20261216160000_v038_part_transaction_work_order_link.sql');
ok('v0.38 migration adds work_order_id to get_part_transactions so the UI can navigate to the referenced work order',/drop function if exists public\.get_part_transactions\(uuid\);/.test(partTxMigrationV38)&&/create or replace function public\.get_part_transactions\(target_part uuid\)/.test(partTxMigrationV38)&&/returns table\(id uuid,change_type text,quantity_delta numeric,stock_after numeric,unit_cost_at_time numeric,notes text,work_order_id uuid,work_order_number text,created_at timestamptz\)/.test(partTxMigrationV38));
const partsServiceV38=src('src/services/parts-service.ts');
ok('PartTransaction type carries work_order_id for navigation',/work_order_id:string\|null/.test(partsServiceV38));
const partsDetailV38=src('app/(app)/parts/[id].tsx');
ok('Part detail transaction history links the work order reference to its work order detail screen',/router\.push\(`\/\(app\)\/work-orders\/\$\{t\.work_order_id\}`/.test(partsDetailV38));
ok('Part detail Save button has breathing room below the active\\/inactive status toggle instead of touching it',/submit:\{marginTop:spacing\.lg\}/.test(partsDetailV38)&&/<View style=\{s\.submit\}><Button label=\{pt\?'Guardar':'Save'\}/.test(partsDetailV38));

const woDetailV38=src('app/(app)/work-orders/[id].tsx');
ok('Reopen work order no longer relies on Alert.alert (a no-op on web) for its confirmation, using an inline confirm panel instead',/setReopenConfirm\(true\)/.test(woDetailV38)&&/setReopenError/.test(woDetailV38)&&!/Alert\.alert\(pt\?'Reabrir ordem de trabalho\?':'Reopen work order\?'/.test(woDetailV38));

const costPanelV38=src('src/components/work-order-cost-panel.tsx');
ok('Work report resend confirmation no longer relies on Alert.alert (a no-op on web), using an inline confirm panel instead',/setConfirmResend\(true\)/.test(costPanelV38)&&!/Alert\.alert\('Send again\?'/.test(costPanelV38)&&!/\bAlert\b/.test(costPanelV38));

const deactivateMigrationV39=src('supabase/migrations/20261216170000_v039_deactivate_deleted_organization_members.sql');
ok('v0.39 migration scopes get_my_active_membership to non-deleted organizations only, so every RLS primitive (is_org_member/can_access_gym/has_org_role) immediately deactivates members of a soft-deleted organization',/create or replace function public\.get_my_active_membership\(\)/.test(deactivateMigrationV39)&&/join public\.organizations o on o\.id=m\.organization_id\s*where m\.id=selected and m\.user_id=auth\.uid\(\) and m\.status='active' and o\.deleted_at is null/.test(deactivateMigrationV39)&&/join public\.organizations o on o\.id=m\.organization_id\s*where m\.user_id=auth\.uid\(\) and m\.status='active' and o\.deleted_at is null/.test(deactivateMigrationV39));
ok('v0.39 owner_delete_organization drops the old "zero active members / zero business data anywhere" guards so a real client organization (which always has both) can actually be deleted/deactivated',/drop function if exists public\.owner_delete_organization\(uuid,text\);/.test(deactivateMigrationV39)&&/create or replace function public\.owner_delete_organization\(target_org_id uuid,confirm_name text\)/.test(deactivateMigrationV39)&&!/raise exception 'Organization still has active members/.test(deactivateMigrationV39)&&!/information_schema\.columns/.test(deactivateMigrationV39)&&/update public\.organizations set deleted_at=now\(\),deleted_by=auth\.uid\(\) where id=target_org_id;/.test(deactivateMigrationV39));
ok('v0.39 migration adds get_my_access_status to distinguish "no organization" from "organization deactivated" for the sign-in flow, bypassing RLS so a deactivated member can still learn why they are blocked',/create or replace function public\.get_my_access_status\(\)/.test(deactivateMigrationV39)&&/returns table\(has_active_membership boolean,organization_deactivated boolean\)/.test(deactivateMigrationV39)&&/grant execute on function public\.get_my_access_status\(\) to authenticated;/.test(deactivateMigrationV39));

const membershipServiceV39=src('src/services/membership-service.ts');
ok('membership-service exposes getMyAccessStatus wrapping the get_my_access_status RPC',/export async function getMyAccessStatus\(\)/.test(membershipServiceV39)&&/supabase\.rpc\('get_my_access_status'\)/.test(membershipServiceV39));

const authProviderV39=src('src/providers/auth-provider.tsx');
ok('AuthProvider resolves membership status through getMyAccessStatus instead of a raw memberships table read, and signs the user out immediately with organizationDeactivated=true when their organization was deactivated',/getMyAccessStatus/.test(authProviderV39)&&/organizationDeactivated/.test(authProviderV39)&&/if \(status\.organizationDeactivated\) \{/.test(authProviderV39)&&/await supabase\.auth\.signOut\(\);/.test(authProviderV39)&&!/from\('memberships'\)\.select\('id'\)/.test(authProviderV39));

const signInScreenV39=src('app/(auth)/sign-in.tsx');
ok('Sign-in screen checks access status right after authenticating and shows the subscription-deactivated message (instead of navigating into the app) when the organization was deactivated',/const status=await getMyAccessStatus\(\);/.test(signInScreenV39)&&/if\(status\.organizationDeactivated\)\{await signOut\(\);setError\(t\('subscriptionDeactivated'\)\);return\}/.test(signInScreenV39));
ok('Sign-in screen also shows the subscription-deactivated message when redirected here with ?deactivated=1 (e.g. an already-open session whose organization was deactivated)',/useLocalSearchParams<\{deactivated\?:string\}>\(\)/.test(signInScreenV39)&&/deactivated==='1'\?t\('subscriptionDeactivated'\):''/.test(signInScreenV39));

const indexScreenV39=src('app/index.tsx');
ok('Root index redirects to sign-in with ?deactivated=1 when the session was signed out due to organization deactivation',/organizationDeactivated\?\{pathname:'\/\(auth\)\/sign-in',params:\{deactivated:'1'\}\}:'\/\(auth\)\/sign-in'/.test(indexScreenV39));

const catalogV39=src('src/i18n/catalog.ts');
ok('Catalog has an EN/PT subscriptionDeactivated message telling the user to contact support',/subscriptionDeactivated:'Your subscription has been deactivated\. Please contact our support team\.'/.test(catalogV39)&&/subscriptionDeactivated:'A subscri(c|\u00e7)(a|\u00e3)o foi desativada\. Por favor, contacte a equipa de suporte\.'/.test(catalogV39));

const ownerScreenV39=src('app/(app)/owner/index.tsx');
ok('Owner screen delete-confirmation copy describes immediate member deactivation instead of the old "only possible with zero members/data" wording',/desativado de imediato|deactivates access for every member/.test(ownerScreenV39)&&!/S(o|\u00f3) (e|\u00e9) poss(i|\u00edv)el eliminar se n(a|\u00e3)o tiver membros/.test(ownerScreenV39));

const dashboardIconsV40=src('src/components/dashboard-icons.tsx');
ok('v0.40 adds a decorative icon for every dashboard tile id (KPI metric cards and quick-access menu links) so navigation is more intuitive',/export const DASHBOARD_TILE_ICONS: Record<DashboardTileId, ComponentType<IconProps>> = \{/.test(dashboardIconsV40)&&['m_active_equipment','m_out_of_service','m_open_requests','m_active_wo','m_overdue_wo','m_maintenance_cost','m_preventive_compliance','m_downtime','l_equipment','l_preventive','l_requests','l_work_orders','l_parts','l_tech_schedule','l_team','l_checklists','l_notifications_inbox','l_notification_rules','l_sla','l_reports','l_gym_comparison','l_maintenance_risk','l_automation'].every(id=>new RegExp(`${id}: [A-Za-z]+,`).test(dashboardIconsV40)));
ok('v0.40 TileIcon is marked decorative/hidden from screen readers (the tile label already conveys the meaning)',/accessible=\{false\} importantForAccessibility="no-hide-descendants"/.test(dashboardIconsV40));

const adminDashboardV40=src('src/components/admin-dashboard.tsx');
ok('v0.40 dashboard KPI metric cards render their matching TileIcon',/import\{TileIcon\}from '@\/components\/dashboard-icons';/.test(adminDashboardV40)&&/icon=\{<TileIcon id=\{m\.id\} size=\{20\} color=\{m\.warn\?colors\.warning:colors\.brand\}\/>\}/.test(adminDashboardV40));
ok('v0.40 quick-access menu links render an icon box next to the title',/<View style=\{s\.linkIconWrap\}><TileIcon id=\{l\.id\} size=\{22\} color=\{colors\.brandDark\}\/><\/View>/.test(adminDashboardV40)&&/linkIconWrap:\{width:44,height:44,borderRadius:radii\.sm,backgroundColor:colors\.brandSoft,alignItems:'center',justifyContent:'center'\}/.test(adminDashboardV40));

const uiV40=src('src/components/ui.tsx');
ok('v0.40 Metric component accepts an optional decorative icon, rendered in a tone-colored rounded badge above the value, without changing behavior for existing callers that omit it',/icon\?:ReactNode/.test(uiV40)&&/\{icon\?<View style=\{\[s\.metricIconWrap,\{backgroundColor:toneSoft\}\]\}>\{icon\}<\/View>:null\}/.test(uiV40));

const priorityStepperV41=src('src/components/priority-stepper.tsx');
ok('v0.41 PriorityStepper label is translatable instead of a hardcoded English "Priority" string',/label='Priority'/.test(priorityStepperV41)&&/label\?:string/.test(priorityStepperV41)&&/<Text style=\{s\.label\}>\{label\}<\/Text>/.test(priorityStepperV41));
const reportTokenV41=src('app/report/[token].tsx');
ok('v0.41 public QR report page passes a Portuguese/English PriorityStepper label matching the page language',/<PriorityStepper value=\{priority\} onChange=\{setPriority\} label=\{pt\?'Prioridade':'Priority'\}\/>/.test(reportTokenV41));

const languageServiceV41=src('src/services/language-service.ts');
ok('v0.41 anonymous visitors (no profile to read a saved preference from) get the catalog language matching their device/browser locale instead of being hardcoded to pt-PT',/export function detectDeviceLanguage\(\):Language/.test(languageServiceV41)&&/if\(!user\)return detectDeviceLanguage\(\);/.test(languageServiceV41)&&!/if\(!user\)return 'pt-PT' as Language;/.test(languageServiceV41));

const adminDashboardV41=src('src/components/admin-dashboard.tsx');
ok('v0.41 quick-access link title/arrow column uses a dedicated minWidth:0 flex style instead of reusing the metrics-grid minWidth:210 style, fixing text overflowing out of the link card after icons were added',/<View style=\{s\.linkText\}><Text style=\{s\.linkTitle\}>\{l\.title\}<\/Text>/.test(adminDashboardV41)&&/linkText:\{flex:1,minWidth:0\}/.test(adminDashboardV41));

const woDetailV41=src('app/(app)/work-orders/[id].tsx');
ok('v0.41 checklist Yes/No answers are saved as a plain boolean instead of a wrapped {value:v} object, so the Yes/No selected-highlight (and the Work Report tick/cross) actually reflect the saved answer',/await saveChecklistItem\(id,x\.item_id,v\)/.test(woDetailV41)&&/enqueueOperation\('checklist_item',\{workOrderId:id,itemId:x\.item_id,value:v\},id\)/.test(woDetailV41)&&!/saveChecklistItem\(id,x\.item_id,\{value:v\}\)/.test(woDetailV41));

const checklistBoolFixMigration=src('supabase/migrations/20261217090000_v041_fix_checklist_answer_bool_storage.sql');
ok('v0.41 migration repairs historical checklist_results rows that were stored wrapped as {"value":true/false} instead of a plain boolean',/update public\.checklist_results/.test(checklistBoolFixMigration)&&/set result_value=result_value->'value'/.test(checklistBoolFixMigration)&&/where jsonb_typeof\(result_value\)='object' and result_value \? 'value'/.test(checklistBoolFixMigration));

const costPanelV41=src('src/components/work-order-cost-panel.tsx');
ok('v0.41 Costs & Work Report total reflects only saved/persisted cost rows, matching the generated Work Report, instead of also adding whatever is currently (unsaved) typed into the labor/material input fields',/const total=rows\.reduce\(\(a,c\)=>a\+Number\(c\.amount\),0\);/.test(costPanelV41)&&!/laborDraftCost/.test(costPanelV41)&&!/materialDraftCost/.test(costPanelV41));

const workReportServiceV41=src('src/services/work-report-service.ts');
ok('v0.41 Work Report (print/PDF) includes the work order\'s compressed photos',/getWorkOrderPhotos,getPhotoSignedUrl \} from '@\/services\/photo-service';/.test(workReportServiceV41)&&/photoRows=await Promise\.all\(photoRows\.map/.test(workReportServiceV41)===false&&/const photos=\(await Promise\.all\(photoRows\.map\(async p=>\(\{id:p\.id,caption:p\.caption,url:await getPhotoSignedUrl\(p\.storage_path\)\.catch\(\(\)=>null\)\}\)\)\)\)\.filter\(p=>p\.url\)/.test(workReportServiceV41)&&/const photosHtml=r\.photos\.length\?`<h3>Photos<\/h3><div class="photos">/.test(workReportServiceV41));

const sendWorkReportFnV41=src('supabase/functions/send-work-report/index.ts');
ok('v0.41 emailed Work Report PDF embeds the work order\'s compressed photos (downloaded from the private work-order-photos bucket and drawn into the PDF)',/const\{data:photoRows\}=await db\.from\('work_order_photos'\)\.select\('storage_path,caption'\)\.eq\('work_order_id',workOrderId\);/.test(sendWorkReportFnV41)&&/await db\.storage\.from\('work-order-photos'\)\.download\(p\.storage_path\)/.test(sendWorkReportFnV41)&&/isPng\?await pdf\.embedPng\(bytes\):await pdf\.embedJpg\(bytes\)/.test(sendWorkReportFnV41));

const preventiveServiceV42=src('src/services/preventive-service.ts');
ok('v0.42 plans expose their embedded work orders so the UI can detect an already-open one',/work_orders\?:\{status:string\}\[\]/.test(preventiveServiceV42)&&/export function planHasOpenWorkOrder\(p:Plan\)\{return\(p\.work_orders\?\?\[\]\)\.some\(w=>w\.status!=='completed'&&w\.status!=='cancelled'\)\}/.test(preventiveServiceV42)&&/,work_orders\(status\)/.test(preventiveServiceV42));

const preventiveIndexV42=src('app/(app)/preventive/index.tsx');
ok('v0.42 "Generate work order now" refreshes the plan list and its work-order list instead of resetting the work-order list to empty, fixing the stale "no work orders generated yet" message',/await load\(\);const rows=await listWorkOrdersForPlan\(id\);setWoMap\(prev=>\(\{\.\.\.prev,\[id\]:rows\}\)\);setWoOpen\(id\);/.test(preventiveIndexV42)&&!/setWoMap\(prev=>\(\{\.\.\.prev,\[id\]:\[\]\}\)\)/.test(preventiveIndexV42));
ok('v0.42 the "open Work Order already exists" RPC error is translated to Portuguese on a pt-PT page instead of surfacing the raw English Postgres message',/\/open work order already exists\/i\.test\(msg\)/.test(preventiveIndexV42)&&/pt\?'Já existe uma ordem de trabalho aberta para este plano\. Conclua-a ou cancele-a antes de gerar outra\.':'An open work order already exists for this plan\. Complete or cancel it before generating another one\.'/.test(preventiveIndexV42));
ok('v0.42 "Generate work order now" is proactively disabled (with an inline hint) once a plan already has an open work order, instead of only failing server-side on a second press',/disabled=\{Boolean\(busy\)\|\|planHasOpenWorkOrder\(p\)\}/.test(preventiveIndexV42)&&/planHasOpenWorkOrder\(p\)\?<Text style=\{s\.meta\}>/.test(preventiveIndexV42));

const pmSchedulerMigration=src('supabase/migrations/20261217100000_v042_pm_auto_generation_scheduler.sql');
ok('v0.42 run_preventive_scheduler captures the generated work order id instead of discarding it',/returning id into wo;/.test(pmSchedulerMigration));
ok('v0.42 run_preventive_scheduler snapshots the plan\'s own checklist and applies the asset\'s default checklists, so scheduler-generated work orders actually have checklist items (parity with the manual "Generate work order now" path)',/insert into public\.work_order_checklist_snapshots\(organization_id,work_order_id,source_item_id,label_key,input_type,is_required,sort_order\)/.test(pmSchedulerMigration)&&/perform public\.apply_asset_default_checklists\(wo,p\.asset_id\);/.test(pmSchedulerMigration));
ok('v0.42 run_preventive_scheduler performs inline automatic assignment (vendor request for externally-serviced assets, otherwise least-loaded available technician) instead of leaving every auto-generated work order unassigned',/if p\.service_provider='external' then/.test(pmSchedulerMigration)&&/insert into public\.work_order_vendor_requests/.test(pmSchedulerMigration)&&/left join public\.technician_availability ta on ta\.user_id=m\.user_id/.test(pmSchedulerMigration)&&/insert into public\.work_order_assignments/.test(pmSchedulerMigration)&&/perform public\.fire_notification_rule\(rule\.id,wo\);/.test(pmSchedulerMigration));
ok('v0.42 run_preventive_scheduler remains service_role-only (still cannot be invoked directly by clients)',/revoke all on function public\.run_preventive_scheduler\(\) from public,anon,authenticated;/.test(pmSchedulerMigration)&&/grant execute on function public\.run_preventive_scheduler\(\) to service_role;/.test(pmSchedulerMigration));

const schedulerWorkflow=src('.github/workflows/scheduled-automation.yml');
ok('v0.42 a daily GitHub Actions cron workflow now actually invokes the preventive/automation/notification scheduler Edge Functions (previously fully implemented but never triggered by anything, per docs/V0.7.3_AUTOMATION_HOLD.md)',/cron: '0 2 \* \* \*'/.test(schedulerWorkflow)&&/run-preventive-scheduler/.test(schedulerWorkflow)&&/run-automation-scanner/.test(schedulerWorkflow)&&/run-notification-scheduler/.test(schedulerWorkflow)&&/x-cron-secret: \$\{CRON_SECRET\}/.test(schedulerWorkflow));

const teamHistoryMigration=src('supabase/migrations/20261217110000_v042b_team_member_work_history_and_experience.sql');
ok('v0.42b new RPCs expose a team member\'s work history and most-experienced equipment categories, authorized the same way as other admin-only membership RPCs',/create or replace function public\.get_member_work_history\(target_membership uuid\)/.test(teamHistoryMigration)&&/create or replace function public\.get_member_top_categories\(target_membership uuid\)/.test(teamHistoryMigration)&&/create or replace function public\.get_team_top_categories\(\)/.test(teamHistoryMigration)&&/public\.has_org_role\(mem\.organization_id,array\['organization_admin','maintenance_manager'\]::public\.membership_role\[\]\)/.test(teamHistoryMigration));

const userServiceV42b=src('src/services/user-service.ts');
ok('v0.42b client service exposes member work history and top-category lookups (per-member and team-wide)',/export async function getMemberWorkHistory\(membershipId:string\)/.test(userServiceV42b)&&/export async function getMemberTopCategories\(membershipId:string\)/.test(userServiceV42b)&&/export async function getTeamTopCategories\(\)/.test(userServiceV42b));

const usersIndexV42b=src('app/(app)/users/index.tsx');
ok('v0.42b team list shows each member\'s most-experienced category as a badge next to their role, per the user request to surface it "junto ao membro"',/getTeamTopCategories/.test(usersIndexV42b)&&/topCategory\[m\.user_id\]\?<Badge text=\{`\$\{pt\?'Mais experiente':'Most experienced'\}: \$\{topCategory\[m\.user_id\]\.category\} \(\$\{topCategory\[m\.user_id\]\.count\}\)`\}/.test(usersIndexV42b));

const userDetailV42b=src('app/(app)/users/[id].tsx');
ok('v0.42b opening a team member now shows their work history and most-experienced categories, not just an edit form',/getMemberWorkHistory\(id\)\.then\(setHistory\)/.test(userDetailV42b)&&/getMemberTopCategories\(id\)\.then\(setTopCategories\)/.test(userDetailV42b)&&/Most experienced category/.test(userDetailV42b)&&/Work history/.test(userDetailV42b));

const securityHardeningV43=src('supabase/migrations/20261217120000_v043_security_hardening_execute_grants.sql');
ok('v0.43 security audit: RPCs that were missing the "revoke all from public" step (leaving them callable by anon/unauthenticated clients at the grant level, even though each already rejects unauthorized callers internally) are hardened to authenticated-only, matching every other RPC in the codebase',/revoke all on function public\.archive_asset_safe\(uuid\) from public;/.test(securityHardeningV43)&&/revoke all on function public\.delete_pm_plan_safe\(uuid\) from public;/.test(securityHardeningV43)&&/revoke all on function public\.get_assignable_technicians\(uuid\) from public;/.test(securityHardeningV43)&&/revoke all on function public\.next_asset_code\(\) from public;/.test(securityHardeningV43));
ok('v0.43 security audit: two RLS policies created without "to authenticated" (which defaults a policy\'s role list to PUBLIC, including anon) are restricted to authenticated',/alter policy sync_operations_select on public\.sync_operations to authenticated;/.test(securityHardeningV43)&&/alter policy work_order_photos_select on public\.work_order_photos to authenticated;/.test(securityHardeningV43));

const vendorRequestEmail=src('supabase/functions/send-vendor-request-email/index.ts');
ok('v0.43 security audit: the vendor-request e-mail HTML body escapes work order/asset/gym fields before interpolation, preventing HTML/script injection into e-mails sent to external vendor addresses',/const esc=\(v:unknown\)=>String\(v\?\?''\)\.replace/.test(vendorRequestEmail)&&/esc\(wo\.work_order_number\)/.test(vendorRequestEmail)&&/esc\(wo\.title\)/.test(vendorRequestEmail)&&/esc\(wo\.description/.test(vendorRequestEmail));

const bucketLimitsV43=src('supabase/migrations/20261217130000_v043_storage_bucket_limits.sql');
ok('v0.43 security audit: the work-order-photos storage bucket now enforces a file size limit and an image-only allow-list, matching the content types the app actually uploads, instead of accepting any file type/size from an authorized uploader',/file_size_limit\s*=\s*15728640/.test(bucketLimitsV43)&&/allowed_mime_types\s*=\s*array\['image\/jpeg','image\/png'\]/.test(bucketLimitsV43)&&/where id = 'work-order-photos'/.test(bucketLimitsV43));

console.log(`\nQuality contracts: ${passes} passed, ${failures} failed.`);if(failures)process.exit(1);
