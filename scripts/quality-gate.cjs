const{spawnSync}=require('node:child_process');const fs=require('node:fs');
const run=(label,cmd,args,required=true)=>{console.log(`\n=== ${label} ===`);const r=spawnSync(cmd,args,{stdio:'inherit',shell:true});if(r.status!==0&&required){console.error(`${label} failed.`);process.exit(r.status||1)}return r.status===0};
run('TypeScript','npm',['run','typecheck']);run('Unit tests','npm',['run','test:unit']);run('Functional source contracts','node',['scripts/quality-contracts.cjs']);
if(process.argv.includes('--full')){run('Database/RLS tests','npm',['run','test:db']);if(process.env.GYMOPS_E2E==='1')run('Browser E2E','npm',['run','test:e2e']);else console.log('\nSKIP Browser E2E: set GYMOPS_E2E=1 and E2E_BASE_URL/E2E credentials.');}
console.log('\nQUALITY GATE PASSED');
