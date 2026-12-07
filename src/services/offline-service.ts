import * as SQLite from 'expo-sqlite';
import * as Network from 'expo-network';
import { supabase } from '@/lib/supabase';
import { uploadWorkOrderPhoto } from '@/services/photo-service';

export type OperationType = 'checklist_item' | 'work_order_transition' | 'part_consumption' | 'work_order_photo';
export type PendingOperation = { id: string; operation_type: OperationType; payload: Record<string, unknown>; work_order_id: string | null; created_at: string; status: 'pending' | 'failed'; last_error: string | null };

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('gymops_offline.db').then(async (db) => {
      await db.execAsync(
        `create table if not exists pending_operations(id text primary key, operation_type text not null, payload text not null, work_order_id text, created_at text not null, status text not null default 'pending', last_error text);
         create table if not exists cached_blobs(cache_key text primary key, data text not null, cached_at text not null);`,
      );
      return db;
    });
  }
  return dbPromise;
}

function newOperationId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export async function isOnline() {
  try {
    const state = await Network.getNetworkStateAsync();
    return !!state.isConnected && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

export async function enqueueOperation(operationType: OperationType, payload: Record<string, unknown>, workOrderId: string | null) {
  const db = await getDb();
  const id = newOperationId();
  await db.runAsync('insert into pending_operations(id,operation_type,payload,work_order_id,created_at,status) values(?,?,?,?,?,?)', [id, operationType, JSON.stringify(payload), workOrderId, new Date().toISOString(), 'pending']);
  return id;
}

export async function listPendingOperations(): Promise<PendingOperation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; operation_type: string; payload: string; work_order_id: string | null; created_at: string; status: string; last_error: string | null }>('select * from pending_operations order by created_at asc');
  return rows.map((r) => ({ id: r.id, operation_type: r.operation_type as OperationType, payload: JSON.parse(r.payload), work_order_id: r.work_order_id, created_at: r.created_at, status: r.status as 'pending' | 'failed', last_error: r.last_error }));
}

export async function countPendingOperations() {
  return (await listPendingOperations()).length;
}

async function applyOperation(op: PendingOperation) {
  switch (op.operation_type) {
    case 'checklist_item': {
      const p = op.payload as { workOrderId: string; itemId: string; value: unknown };
      const { error } = await supabase.rpc('complete_checklist_item', { target_work_order: p.workOrderId, target_item: p.itemId, value: p.value, client_operation_id: op.id });
      if (error) throw error;
      return;
    }
    case 'work_order_transition': {
      const p = op.payload as { workOrderId: string; status: string; notes?: string };
      const { error } = await supabase.rpc('transition_work_order', { target_work_order: p.workOrderId, target_status: p.status, notes: p.notes || null, client_operation_id: op.id });
      if (error) throw error;
      return;
    }
    case 'part_consumption': {
      const p = op.payload as { workOrderId: string; partId: string; quantity: number; notes?: string };
      const { error } = await supabase.rpc('consume_part_for_work_order', { target_work_order: p.workOrderId, target_part: p.partId, quantity: p.quantity, notes: p.notes || null, client_operation_id: op.id });
      if (error) throw error;
      return;
    }
    case 'work_order_photo': {
      // The photo itself was only captured (not uploaded) while offline, so the storage upload and the
      // add_work_order_photo RPC call both happen here, at sync time, from the locally-saved image URI.
      const p = op.payload as { organizationId: string; workOrderId: string; localUri: string; caption?: string };
      await uploadWorkOrderPhoto(p.organizationId, p.workOrderId, p.localUri, p.caption, op.id);
      return;
    }
  }
}

export type SyncResult = { synced: number; remaining: number; failedError: string | null };

// Applies queued offline operations in the order they were created (important: a work order must be
// started before it can be completed, so transitions are never reordered/parallelized). Stops at the
// first failure instead of skipping ahead, so later operations never apply out of order against one
// that's still stuck; the failed operation is marked so the UI can surface it for manual retry/discard.
export async function syncPendingOperations(): Promise<SyncResult> {
  if (!(await isOnline())) return { synced: 0, remaining: await countPendingOperations(), failedError: null };
  const db = await getDb();
  const ops = await listPendingOperations();
  let synced = 0;
  let failedError: string | null = null;
  for (const op of ops) {
    try {
      await applyOperation(op);
      await db.runAsync('delete from pending_operations where id=?', [op.id]);
      synced++;
    } catch (e) {
      failedError = e instanceof Error ? e.message : 'Sync failed';
      await db.runAsync('update pending_operations set status=?,last_error=? where id=?', ['failed', failedError, op.id]);
      break;
    }
  }
  return { synced, remaining: await countPendingOperations(), failedError };
}

export async function discardFailedOperation(id: string) {
  const db = await getDb();
  await db.runAsync('delete from pending_operations where id=?', [id]);
}

export async function cacheBlob(key: string, data: unknown) {
  const db = await getDb();
  await db.runAsync('insert or replace into cached_blobs(cache_key,data,cached_at) values(?,?,?)', [key, JSON.stringify(data), new Date().toISOString()]);
}

export async function getCachedBlob<T>(key: string): Promise<T | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string }>('select data from cached_blobs where cache_key=?', [key]);
  return row ? (JSON.parse(row.data) as T) : null;
}
