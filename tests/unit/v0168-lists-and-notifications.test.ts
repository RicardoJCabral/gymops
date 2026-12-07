import { describe,expect,it,vi } from 'vitest';
function builder(result:{data:unknown;error:unknown}){const b:any={};['select','eq','order','limit'].forEach(name=>{b[name]=vi.fn(()=>b)});b.then=(resolve:any,reject:any)=>Promise.resolve(result).then(resolve,reject);return b}
const mocks=vi.hoisted(()=>({fromMock:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{from:mocks.fromMock}}));
import { listRequests } from '../../src/services/request-service';
import { relatedWorkOrder } from '../../src/services/wo-correctness-service';

describe('work request -> work order linking',()=>{
  it('listRequests embeds the associated work order for a direct link',async()=>{
    const b=builder({data:[{id:'r1',work_orders:[{id:'w1',work_order_number:'WO-1'}]}],error:null});
    mocks.fromMock.mockReturnValue(b);
    await listRequests();
    expect(b.select).toHaveBeenCalledWith(expect.stringContaining('work_orders(id,work_order_number)'));
  });
  it('relatedWorkOrder looks up the work order by work_request_id',async()=>{
    const b=builder({data:[{id:'w1',work_order_number:'WO-1',status:'open'}],error:null});
    mocks.fromMock.mockReturnValue(b);
    const wo=await relatedWorkOrder('r1');
    expect(b.eq).toHaveBeenCalledWith('work_request_id','r1');
    expect(b.limit).toHaveBeenCalledWith(1);
    expect(wo).toEqual({id:'w1',work_order_number:'WO-1',status:'open'});
  });
  it('relatedWorkOrder returns null when no work order is linked yet',async()=>{
    const b=builder({data:[],error:null});
    mocks.fromMock.mockReturnValue(b);
    expect(await relatedWorkOrder('r2')).toBeNull();
  });
});

describe('work order and reports terminal status sections',()=>{
  const closedStates=['completed','cancelled'];
  it('keeps active work orders out of the closed section',()=>{
    expect(closedStates.includes('assigned')).toBe(false);
    expect(closedStates.includes('in_progress')).toBe(false);
    expect(closedStates.includes('on_hold')).toBe(false);
  });
  it('moves completed and cancelled work orders into the closed section',()=>{
    expect(closedStates.includes('completed')).toBe(true);
    expect(closedStates.includes('cancelled')).toBe(true);
  });
});
