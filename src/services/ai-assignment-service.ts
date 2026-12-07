import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/error-message';

export type AutoAssignResult = { mode: 'internal' | 'external'; assignedUserId: string | null; assignedName: string | null; vendorEmail: string | null };
export type VendorRequest = { vendor_email: string; status: 'pending' | 'sent' | 'failed'; sent_at: string | null; error_message: string | null };

export async function autoAssignWorkOrder(workOrderId: string): Promise<AutoAssignResult> {
  const { data, error } = await supabase.rpc('auto_assign_work_order', { target_work_order: workOrderId });
  if (error) throw new Error(errorMessage(error));
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Auto-assignment failed');
  return { mode: row.mode, assignedUserId: row.assigned_user_id, assignedName: row.assigned_name, vendorEmail: row.vendor_email };
}

export async function autoAssignAllUnassignedWorkOrders(organizationId: string): Promise<number> {
  const { data, error } = await supabase.rpc('auto_assign_all_unassigned_work_orders', { target_organization: organizationId });
  if (error) throw new Error(errorMessage(error));
  return Number(data ?? 0);
}

export async function getVendorRequest(workOrderId: string): Promise<VendorRequest | null> {
  const { data, error } = await supabase.from('work_order_vendor_requests').select('vendor_email,status,sent_at,error_message').eq('work_order_id', workOrderId).maybeSingle();
  if (error) throw new Error(errorMessage(error));
  return (data as VendorRequest | null) ?? null;
}

export async function sendVendorRequestEmail(workOrderId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('send-vendor-request-email', { body: { workOrderId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}
