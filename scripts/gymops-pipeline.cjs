const {spawnSync}=require('node:child_process');
const mode=process.argv[2]||'check';
const run=(cmd,args)=>{console.log(`\n> ${cmd} ${args.join(' ')}`);const r=spawnSync(cmd,args,{stdio:'inherit',shell:true});if(r.status!==0)process.exit(r.status||1)};
run('npm',['run','typecheck']);run('npm',['run','test:unit']);
if(mode==='deploy'){run('npm',['run','db:push']);run('npm',['run','db:status']);console.log('\nDeployment checks passed. Start with: npm run dev:clean');}
