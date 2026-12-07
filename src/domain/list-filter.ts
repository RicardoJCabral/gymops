export type SortDirection='asc'|'desc';
export function textMatch(values:(string|null|undefined)[],query:string){const q=query.trim().toLocaleLowerCase();return !q||values.some(v=>String(v??'').toLocaleLowerCase().includes(q))}
export function compareValues(a:unknown,b:unknown,direction:SortDirection='asc'){const x=String(a??'').toLocaleLowerCase(),y=String(b??'').toLocaleLowerCase();const n=x.localeCompare(y,undefined,{numeric:true});return direction==='asc'?n:-n}
