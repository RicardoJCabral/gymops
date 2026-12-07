import { supabase } from '@/lib/supabase';
export type WorkOrderPhoto = { id: string; storage_path: string; caption: string | null; created_at: string };

export async function getWorkOrderPhotos(workOrderId: string) {
  const { data, error } = await supabase.rpc('get_work_order_photos', { target_work_order: workOrderId });
  if (error) throw error;
  return (data ?? []) as WorkOrderPhoto[];
}

export async function getPhotoSignedUrl(storagePath: string) {
  const { data, error } = await supabase.storage.from('work-order-photos').createSignedUrl(storagePath, 3600);
  if (error) throw error;
  return data.signedUrl;
}

// Uploads the picked/captured image to the private work-order-photos bucket, then records the metadata
// row. client_operation_id is optional and only relevant when this upload is being replayed from the
// offline queue after reconnecting (see offline-service.ts); a direct online capture omits it.
export async function uploadWorkOrderPhoto(organizationId: string, workOrderId: string, localUri: string, caption?: string, clientOperationId?: string) {
  const extension = (localUri.split('.').pop() || 'jpg').split('?')[0].toLowerCase();
  const storagePath = `${organizationId}/${workOrderId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const response = await fetch(localUri);
  const arrayBuffer = await response.arrayBuffer();
  const contentType = extension === 'png' ? 'image/png' : 'image/jpeg';
  const { error: uploadError } = await supabase.storage.from('work-order-photos').upload(storagePath, arrayBuffer, { contentType });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase.rpc('add_work_order_photo', { target_work_order: workOrderId, storage_path: storagePath, caption: caption || null, client_operation_id: clientOperationId || null });
  if (error) throw error;
  return { photoId: data as string, storagePath };
}
